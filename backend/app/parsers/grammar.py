"""Lark grammar for the Arcflow diagram DSL ??? see ``docs/DIAGRAM_SPEC.md``.

The language is line-oriented, so the parser in :mod:`app.parsers.parser`
feeds one statement at a time to this grammar; that keeps every diagnostic
tied to an exact source line.

Keyword terminals are defined with a boundary lookahead so a longer word
still lexes as a single ``NAME``: ``nodes`` is not ``node`` + ``s`` (it then
fails as an unknown statement), and ``index`` is not ``in`` + ``dex``. In
value and label positions only ``NAME`` is expected, so keywords remain legal
there ??? `node in` is a node id'd ``in``. ``NAME`` never ends with ``-`` so
``edge a->b`` lexes as ``edge``, ``a``, ``->``, ``b``.
"""

from functools import lru_cache

from lark import Lark

GRAMMAR = r"""
statement   : node_stmt | chain_stmt | edge_stmt | group_stmt | in_stmt | style_stmt

node_stmt   : NODE NAME label? kv*
edge_stmt   : EDGE NAME arrow NAME label? kv*
group_stmt  : GROUP NAME label? kv*
in_stmt     : IN NAME NAME
style_stmt  : STYLE NAME kv+
chain_stmt  : chain_link (chain_op chain_link)+
chain_link  : NAME
chain_op    : GT | LT

label       : STRING | NAME+
kv          : NAME ":" value
value       : STRING | COLOR | SIGNED_NUMBER | NAME
arrow       : ARROW_RIGHT | ARROW_LEFT

NODE: /node(?![A-Za-z0-9_\/-])/
EDGE: /edge(?![A-Za-z0-9_\/-])/
GROUP: /group(?![A-Za-z0-9_\/-])/
IN: /in(?![A-Za-z0-9_\/-])/
STYLE: /style(?![A-Za-z0-9_\/-])/

ARROW_RIGHT: "->"
ARROW_LEFT: "<-"
GT: ">"
LT: "<"

NAME: /[A-Za-z_](?:[A-Za-z0-9_\/-]*[A-Za-z0-9_])?/
STRING: /"(?:[^"\\]|\\.)*"/
COLOR: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/
SIGNED_NUMBER: /-?\d+(?:\.\d+)?/

%import common.WS
%ignore WS
"""


@lru_cache(maxsize=1)
def get_parser() -> Lark:
    """Compiled grammar ??? building a Lark parser is expensive, so cache it."""
    return Lark(GRAMMAR, parser="earley", start="statement")
