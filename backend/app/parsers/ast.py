"""AST for the Arcflow diagram DSL — see ``docs/DIAGRAM_SPEC.md``.

The AST is the parser's output: declarations exactly as written (with source
line numbers for diagnostics) plus resolved group membership. It carries no
coordinates — positioning is the layout service's job (spec §9).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class NodeDecl:
    """A ``node`` statement (or a node auto-declared by a chain, §3)."""

    id: str
    line: int
    label: str | None = None
    shape: str | None = None
    icon: str | None = None
    fill: str | None = None
    stroke: str | None = None
    width: float | None = None
    height: float | None = None
    group: str | None = None
    style: str | None = None


@dataclass(frozen=True)
class EdgeDecl:
    """An ``edge`` statement or one link of a chain (§3, §4)."""

    from_id: str
    to_id: str
    line: int
    label: str | None = None
    pattern: str | None = None
    stroke: str | None = None
    bidirectional: bool | None = None
    style: str | None = None


@dataclass(frozen=True)
class GroupDecl:
    """A ``group`` statement; ``parent`` comes from an ``in`` statement (§5)."""

    id: str
    line: int
    label: str | None = None
    fill: str | None = None
    stroke: str | None = None
    padding: float | None = None
    style: str | None = None
    parent: str | None = None


@dataclass(frozen=True)
class StyleDecl:
    """A ``style`` statement: named attributes applied before layout (§6)."""

    name: str
    line: int
    attrs: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class DiagramAst:
    """A fully parsed and validated document.

    ``nodes`` and ``groups`` are in declaration order (explicit statements
    first, then chain auto-declarations), with ``group``/``parent`` resolved
    from ``in`` statements; ``edges`` keep source order.
    """

    nodes: list[NodeDecl]
    edges: list[EdgeDecl]
    groups: list[GroupDecl]
    styles: dict[str, StyleDecl]
