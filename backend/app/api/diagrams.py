"""Diagram DSL endpoint: source text in, positioned canvas elements out.

`POST /diagrams/parse` runs the Lark parser and the auto-layout service
(`docs/DIAGRAM_SPEC.md` §9). Invalid source answers 422 with a
line-accurate `errors` array; the route needs a session because the editor
is authenticated and parsing is real work per request.
"""

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse

from app.api.deps import get_current_user
from app.models.user import User
from app.parsers import DslError, parse
from app.schemas.diagram import ParseErrors, ParseIn, ParseOut
from app.services import layout

router = APIRouter(prefix="/diagrams", tags=["diagrams"])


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
