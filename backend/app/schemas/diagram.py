"""Schemas for the diagram endpoints (docs/DIAGRAM_SPEC.md §9, Phase 6)."""

from typing import Any

from pydantic import BaseModel, Field, field_validator

# Bound the work one request can ask for: a diagram this large is already
# unusable in the editor, and the endpoint is authenticated but stateless.
SOURCE_MAX_LENGTH = 100_000

# A prompt drives one diagram, not a document.
PROMPT_MAX_LENGTH = 2_000


class ParseIn(BaseModel):
    """The DSL source to parse."""

    source: str = Field(max_length=SOURCE_MAX_LENGTH)


class DslErrorOut(BaseModel):
    """One diagnostic: a line number, a stable code, and a message."""

    line: int
    code: str
    message: str
    column: int | None = None


class ParseErrors(BaseModel):
    """HTTP 422 body when the source does not parse (spec §9)."""

    errors: list[DslErrorOut]


class ParseOut(BaseModel):
    """The positioned diagram, in render order (groups, nodes, edges, labels)."""

    elements: list[dict[str, Any]]


class GenerateIn(BaseModel):
    """The natural-language description of the wanted diagram."""

    prompt: str = Field(min_length=1, max_length=PROMPT_MAX_LENGTH)

    @field_validator("prompt")
    @classmethod
    def _reject_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("prompt must not be blank")
        return stripped


class GenerateOut(BaseModel):
    """Validated DSL source plus the canvas elements it lays out."""

    source: str
    elements: list[dict[str, Any]]


class GenerateFailure(BaseModel):
    """HTTP 502/503 body when generation cannot produce valid source."""

    detail: str
    errors: list[DslErrorOut] = Field(default_factory=list)
