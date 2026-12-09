"""Diagram DSL endpoints: source text in, positioned canvas elements out.

`POST /diagrams/parse` runs the Lark parser and the auto-layout service
(`docs/DIAGRAM_SPEC.md` §9). Invalid source answers 422 with a
line-accurate `errors` array; the route needs a session because the editor
is authenticated and parsing is real work per request.

`POST /diagrams/generate` (Phase 6) asks the LLM for DSL source, then
validates it through the same parser and layout service — output that does
not parse is fed back to the model and retried before giving up with 502.
"""

from __future__ import annotations

from typing import Any

import anthropic
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.parsers import DslError, parse
from app.schemas.diagram import (
    DslErrorOut,
    GenerateFailure,
    GenerateIn,
    GenerateOut,
    ParseErrors,
    ParseIn,
    ParseOut,
)
from app.services import ai, ai_usage, layout

router = APIRouter(prefix="/diagrams", tags=["diagrams"])

# One diagram per request: try the model, and when its source does not
# parse, hand the diagnostic back and ask again — a bounded number of times.
MAX_ATTEMPTS = 3


class InvalidAiOutput(RuntimeError):
    """The model never produced source that parses (after every retry)."""

    def __init__(self, errors: list[DslErrorOut]) -> None:
        super().__init__("the model did not produce valid diagram source")
        self.errors = errors


def _generate(prompt: str) -> tuple[str, list[dict[str, Any]]]:
    """Ask the model for DSL source and validate it via parser + layout.

    Returns ``(source, elements)``; raises :class:`InvalidAiOutput` when
    every attempt fails to parse.
    """
    request = prompt
    errors: list[DslErrorOut] = []
    for _ in range(MAX_ATTEMPTS):
        source = ai.generate_source(request)
        try:
            return source, layout(parse(source))
        except DslError as error:
            errors = [DslErrorOut(**error.to_dict())]
            request = (
                f"{prompt}\n\nYour previous answer failed to parse:\n"
                f"- line {error.line}: {error.message}\n"
                "Return corrected Arcflow DSL source only."
            )
    raise InvalidAiOutput(errors)


@router.post(
    "/parse",
    response_model=ParseOut,
    responses={status.HTTP_422_UNPROCESSABLE_CONTENT: {"model": ParseErrors}},
)
def parse_diagram(
    payload: ParseIn,
    user: User = Depends(get_current_user),
) -> ParseOut | JSONResponse:
    """Parse DSL source into positioned elements, or report the first error."""
    try:
        return ParseOut(elements=layout(parse(payload.source)))
    except DslError as error:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={"errors": [error.to_dict()]},
        )


@router.post(
    "/generate",
    response_model=GenerateOut,
    responses={
        status.HTTP_429_TOO_MANY_REQUESTS: {
            "description": "Per-user rate limit or daily quota reached"
        },
        status.HTTP_502_BAD_GATEWAY: {"model": GenerateFailure},
        status.HTTP_503_SERVICE_UNAVAILABLE: {"model": GenerateFailure},
    },
)
def generate_diagram(
    payload: GenerateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> GenerateOut | JSONResponse:
    """Generate DSL source from a prompt, validated by parser and layout."""
    try:
        ai_usage.ensure_allowed(db, user.id)
    except ai_usage.AiLimitReached as limit:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": str(limit)},
            headers={"Retry-After": str(limit.retry_after)},
        )

    try:
        source, elements = _generate(payload.prompt)
    except ai.AiNotConfigured:
        # Nothing reached the model, so nothing is counted against the user.
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": "AI generation is not configured", "errors": []},
        )
    except (InvalidAiOutput, ai.AiResponseError, anthropic.AnthropicError) as error:
        # Every other outcome spent model calls — it counts against the quota.
        ai_usage.record(db, user.id)
        if isinstance(error, InvalidAiOutput):
            detail = str(error)
            errors = [item.model_dump() for item in error.errors]
        elif isinstance(error, ai.AiResponseError):
            detail, errors = str(error), []
        else:
            # Provider-side failure (rate limit, auth, network): never leak
            # the upstream message, but say plainly where it came from.
            detail, errors = "the AI provider request failed", []
        return JSONResponse(
            status_code=status.HTTP_502_BAD_GATEWAY,
            content={"detail": detail, "errors": errors},
        )

    ai_usage.record(db, user.id)
    return GenerateOut(source=source, elements=elements)
