"""Arcflow diagram DSL parser — grammar, AST and validation.

See ``docs/DIAGRAM_SPEC.md`` for the language definition and the stable
error codes raised as :class:`DslError`.
"""

from .ast import DiagramAst, EdgeDecl, GroupDecl, NodeDecl, StyleDecl
from .errors import DslError
from .parser import parse, strip_comment, unquote

__all__ = [
    "DiagramAst",
    "DslError",
    "EdgeDecl",
    "GroupDecl",
    "NodeDecl",
    "StyleDecl",
    "parse",
    "strip_comment",
    "unquote",
]
