"""Schemas for `POST /diagrams/parse` (docs/DIAGRAM_SPEC.md §9)."""

from typing import Any

from pydantic import BaseModel, Field

# Bound the work one request can ask for: a diagram this large is already
# unusable in the editor, and the endpoint is authenticated but stateless.
SOURCE_MAX_LENGTH = 100_000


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
