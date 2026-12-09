"""Parse Arcflow diagram DSL source into a :class:`~app.parsers.ast.DiagramAst`.

Source is processed line by line (spec §1): each non-empty, non-comment line
is fed to the Lark grammar on its own, so every diagnostic carries the exact
line number that caused it. Validation runs in passes — per-statement key and
type checks while collecting, then cross-references (spec §8) — which keeps
error reporting deterministic regardless of statement order.
"""

from __future__ import annotations

import re
from dataclasses import replace

from lark import Token, Tree
from lark.exceptions import UnexpectedCharacters, UnexpectedInput, UnexpectedToken

from .ast import DiagramAst, EdgeDecl, GroupDecl, NodeDecl, StyleDecl
from .errors import DslError
from .grammar import get_parser

COLOR_RE = re.compile(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\Z")

SHAPES = ("rect", "ellipse", "diamond", "cylinder")
PATTERNS = ("solid", "dashed", "dotted")

# Keys allowed per statement kind (spec §2–§6); anything else is E_SYNTAX.
# Each key set matches the fields of the dataclass the statement builds.
NODE_KEYS = frozenset(
    {"label", "shape", "icon", "fill", "stroke", "width", "height", "group", "style"}
)
EDGE_KEYS = frozenset({"label", "pattern", "stroke", "bidirectional", "style"})
GROUP_KEYS = frozenset({"label", "fill", "stroke", "padding", "style"})
STYLE_KEYS = frozenset({"shape", "icon", "fill", "stroke", "width", "height", "pattern"})
KEYS = {"node": NODE_KEYS, "edge": EDGE_KEYS, "group": GROUP_KEYS, "style": STYLE_KEYS}

ENUM_KEYS = {"shape": SHAPES, "pattern": PATTERNS}
NUMBER_KEYS = frozenset({"width", "height", "padding"})
COLOR_KEYS = frozenset({"fill", "stroke"})
BOOL_KEYS = frozenset({"bidirectional"})


def parse(source: str) -> DiagramAst:
    """Parse ``source`` into a :class:`DiagramAst`.

    Raises :class:`DslError` for the first problem found, carrying the line
    number and a stable error code (spec §10).
    """
    return _Parser().run(source)


def strip_comment(line: str) -> str:
    """Drop a ``//`` comment, ignoring ``//`` inside a quoted string (§1)."""
    out: list[str] = []
    in_string = False
    index = 0
    while index < len(line):
        char = line[index]
        if in_string:
            if char == "\\" and index + 1 < len(line):
                out.append(line[index : index + 2])
                index += 2
                continue
            if char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char == "/" and line[index : index + 2] == "//":
            break
        out.append(char)
        index += 1
    return "".join(out)


def unquote(raw: str) -> str:
    """Unescape a ``STRING`` token: only ``\\\"`` and ``\\\\`` are defined (§1)."""
    body = raw[1:-1]
    out: list[str] = []
    index = 0
    while index < len(body):
        char = body[index]
        if char == "\\" and index + 1 < len(body):
            escaped = body[index + 1]
            out.append(escaped if escaped in '"\\' else f"\\{escaped}")
            index += 2
            continue
        out.append(char)
        index += 1
    return "".join(out)


def _child_tokens(tree: Tree, kind: str) -> list[Token]:
    return [child for child in tree.children if isinstance(child, Token) and child.type == kind]


def _child_trees(tree: Tree, kind: str) -> list[Tree]:
    return [child for child in tree.children if isinstance(child, Tree) and child.data == kind]


def _label_of(tree: Tree) -> str:
    quoted = _child_tokens(tree, "STRING")
    if quoted:
        return unquote(quoted[0].value)
    return " ".join(token.value for token in _child_tokens(tree, "NAME"))


def _value_of(tree: Tree) -> str | float:
    token = tree.children[0] if tree.children else None
    if not isinstance(token, Token):  # pragma: no cover - grammar guarantees one token
        raise DslError("E_SYNTAX", 1, "malformed value")
    if token.type == "SIGNED_NUMBER":
        return float(token.value)
    if token.type == "STRING":
        return unquote(token.value)
    return token.value  # NAME or COLOR


def _check_value(key: str, value: str | float, line: int) -> str | float | bool:
    """Coerce and validate one ``key: value`` pair (spec §10 ``E_TYPE``)."""
    if key in NUMBER_KEYS:
        if not isinstance(value, float):
            raise DslError("E_TYPE", line, f"`{key}` must be a number")
        return value
    if key in COLOR_KEYS:
        if not isinstance(value, str) or not COLOR_RE.match(value):
            raise DslError("E_TYPE", line, f"`{key}` must be a color like #RRGGBB")
        return value
    if key in ENUM_KEYS:
        allowed = ENUM_KEYS[key]
        if not isinstance(value, str) or value not in allowed:
            raise DslError("E_TYPE", line, f"`{key}` must be one of {', '.join(allowed)}")
        return value
    if key in BOOL_KEYS:
        if value not in ("true", "false"):
            raise DslError("E_TYPE", line, f"`{key}` must be true or false")
        return value == "true"
    if not isinstance(value, str):
        raise DslError("E_TYPE", line, f"`{key}` must be a string")
    return value


def _parse_line(text: str, line: int) -> Tree:
    try:
        tree = get_parser().parse(text)
    except UnexpectedInput as exc:
        raise DslError("E_SYNTAX", line, _syntax_message(exc), column=_column_of(exc)) from exc
    # Unwrap the start symbol: `statement` always has exactly one child.
    child = tree.children[0] if tree.children else None
    return child if isinstance(child, Tree) else tree


def _column_of(exc: UnexpectedInput) -> int | None:
    column = getattr(exc, "column", None)
    return int(column) if isinstance(column, int) else None


def _syntax_message(exc: UnexpectedInput) -> str:
    if isinstance(exc, UnexpectedCharacters):
        return f"unexpected character at column {_column_of(exc) or 1}"
    token = getattr(exc, "token", None)
    if isinstance(exc, UnexpectedToken) and token is not None:
        return f"unexpected {token.value or token.type!r}"
    return "invalid statement"


class _Parser:
    """Mutable parse state for one document."""

    def __init__(self) -> None:
        self.nodes: dict[str, NodeDecl] = {}
        self.groups: dict[str, GroupDecl] = {}
        self.styles: dict[str, StyleDecl] = {}
        self.edges: list[EdgeDecl] = []
        self.chains: list[tuple[list[str], list[str], int]] = []
        self.ins: list[tuple[str, str, int]] = []
        self.node_groups: dict[str, str] = {}
        self.group_parents: dict[str, str] = {}

    def run(self, source: str) -> DiagramAst:
        for line_no, raw in enumerate(source.splitlines(), start=1):
            text = strip_comment(raw).strip()
            if not text:
                continue
            self._statement(_parse_line(text, line_no), line_no)
        self._expand_chains()
        self._validate_references()
        return self._ast()

    # -- collection (line order, per-statement checks) ----------------------

    def _statement(self, tree: Tree, line: int) -> None:
        kind = tree.data
        if kind == "node_stmt":
            self._node(tree, line)
        elif kind == "edge_stmt":
            self._edge(tree, line)
        elif kind == "group_stmt":
            self._group(tree, line)
        elif kind == "in_stmt":
            self._in(tree, line)
        elif kind == "style_stmt":
            self._style(tree, line)
        elif kind == "chain_stmt":
            self.chains.append(_chain_of(tree, line))
        else:  # pragma: no cover - the grammar produces only the kinds above
            raise DslError("E_SYNTAX", line, "unknown statement")

    def _attrs(self, tree: Tree, kind: str, line: int) -> dict[str, str | float | bool]:
        allowed = KEYS[kind]
        attrs: dict[str, str | float | bool] = {}
        for kv in _child_trees(tree, "kv"):
            key = _child_tokens(kv, "NAME")[0].value
            if key in attrs:
                raise DslError("E_DUP_ID", line, f"key `{key}` repeated")
            if key not in allowed:
                raise DslError("E_SYNTAX", line, f"unknown key `{key}` for {kind}")
            value = _child_trees(kv, "value")[0]
            attrs[key] = _check_value(key, _value_of(value), line)
        return attrs

    @staticmethod
    def _apply_label(tree: Tree, attrs: dict[str, str | float | bool], line: int) -> None:
        """Fold the shorthand label into ``attrs``; the key wins only if alone."""
        labels = _child_trees(tree, "label")
        if not labels:
            return
        if "label" in attrs:
            raise DslError("E_DUP_ID", line, "label given twice")
        attrs["label"] = _label_of(labels[0])

    def _node(self, tree: Tree, line: int) -> None:
        node_id = _child_tokens(tree, "NAME")[0].value
        if node_id in self.nodes:
            raise DslError("E_DUP_ID", line, f"node `{node_id}` already declared")
        if node_id in self.groups:
            raise DslError("E_DUP_ID", line, f"id `{node_id}` already used by a group")
        attrs = self._attrs(tree, "node", line)
        self._apply_label(tree, attrs, line)
        self.nodes[node_id] = NodeDecl(id=node_id, line=line, **attrs)  # type: ignore[arg-type]

    def _edge(self, tree: Tree, line: int) -> None:
        # Bare label words live inside the label tree, so the only direct NAME
        # tokens are the two endpoints.
        endpoints = _child_tokens(tree, "NAME")
        from_id, to_id = endpoints[0].value, endpoints[1].value
        arrow = _child_trees(tree, "arrow")[0].children[0]
        if isinstance(arrow, Token) and arrow.type == "ARROW_LEFT":
            from_id, to_id = to_id, from_id
        attrs = self._attrs(tree, "edge", line)
        self._apply_label(tree, attrs, line)
        self.edges.append(EdgeDecl(from_id=from_id, to_id=to_id, line=line, **attrs))  # type: ignore[arg-type]

    def _group(self, tree: Tree, line: int) -> None:
        group_id = _child_tokens(tree, "NAME")[0].value
        if group_id in self.groups:
            raise DslError("E_DUP_ID", line, f"group `{group_id}` already declared")
        if group_id in self.nodes:
            raise DslError("E_DUP_ID", line, f"id `{group_id}` already used by a node")
        attrs = self._attrs(tree, "group", line)
        self._apply_label(tree, attrs, line)
        self.groups[group_id] = GroupDecl(id=group_id, line=line, **attrs)  # type: ignore[arg-type]

    def _in(self, tree: Tree, line: int) -> None:
        names = _child_tokens(tree, "NAME")
        self.ins.append((names[0].value, names[1].value, line))

    def _style(self, tree: Tree, line: int) -> None:
        name = _child_tokens(tree, "NAME")[0].value
        if name in self.styles:
            raise DslError("E_DUP_ID", line, f"style `{name}` already declared")
        attrs = self._attrs(tree, "style", line)
        self.styles[name] = StyleDecl(name=name, line=line, attrs=dict(attrs))

    # -- cross-references (spec §8) ----------------------------------------

    def _expand_chains(self) -> None:
        """Auto-declare chain nodes and turn links into edges (spec §3).

        Runs after every explicit statement so an explicit ``node`` always
        wins over a chain's auto-declaration, wherever the two appear.
        """
        for items, ops, line in self.chains:
            for node_id in items:
                if node_id in self.groups:
                    raise DslError("E_DUP_ID", line, f"id `{node_id}` already used by a group")
                if node_id not in self.nodes:
                    self.nodes[node_id] = NodeDecl(id=node_id, line=line, label=node_id)
            for index, op in enumerate(ops):
                left, right = items[index], items[index + 1]
                if op == "<":
                    left, right = right, left
                self.edges.append(EdgeDecl(from_id=left, to_id=right, line=line))

    def _validate_references(self) -> None:
        # Node membership: `group:` keys first, then `in` overrides them (§5).
        for node in self.nodes.values():
            if node.group is None:
                continue
            if node.group not in self.groups:
                raise DslError("E_UNKNOWN", node.line, f"`{node.group}` is not a group")
            self.node_groups[node.id] = node.group

        parents: dict[str, tuple[str, int]] = {}
        assigned: dict[str, int] = {}
        for subject, target, line in self.ins:
            if subject in self.groups:
                if subject in parents:
                    raise DslError("E_DUP_ID", line, f"group `{subject}` already has a parent")
                if target not in self.groups:
                    raise DslError("E_UNKNOWN", line, f"`{target}` is not a group")
                parents[subject] = (target, line)
            elif subject in self.nodes:
                if target not in self.groups:
                    raise DslError("E_UNKNOWN", line, f"`{target}` is not a group")
                if subject in assigned:
                    raise DslError("E_DUP_ID", line, f"node `{subject}` already assigned with `in`")
                assigned[subject] = line
                self.node_groups[subject] = target
            else:
                raise DslError("E_UNKNOWN", line, f"unknown node or group `{subject}`")
        self.group_parents = {group: parent for group, (parent, _line) in parents.items()}

        for start in parents:
            path: list[str] = []
            current = start
            while current in parents:
                parent, line = parents[current]
                if parent == current or parent in path:
                    raise DslError("E_CYCLE", line, f"group `{parent}` cannot contain itself")
                path.append(current)
                current = parent

        for edge in self.edges:
            for endpoint in (edge.from_id, edge.to_id):
                if endpoint in self.groups:
                    raise DslError("E_UNKNOWN", edge.line, f"`{endpoint}` is a group, not a node")
                if endpoint not in self.nodes:
                    raise DslError("E_UNKNOWN", edge.line, f"unknown node `{endpoint}`")

        for node in self.nodes.values():
            if node.style is not None and node.style not in self.styles:
                raise DslError("E_UNKNOWN", node.line, f"unknown style `{node.style}`")
        for edge in self.edges:
            if edge.style is not None and edge.style not in self.styles:
                raise DslError("E_UNKNOWN", edge.line, f"unknown style `{edge.style}`")
        for group in self.groups.values():
            if group.style is not None and group.style not in self.styles:
                raise DslError("E_UNKNOWN", group.line, f"unknown style `{group.style}`")

    def _ast(self) -> DiagramAst:
        nodes = [
            replace(node, group=self.node_groups.get(node.id, node.group))
            for node in self.nodes.values()
        ]
        groups = [
            replace(group, parent=self.group_parents.get(group.id, group.parent))
            for group in self.groups.values()
        ]
        return DiagramAst(
            nodes=nodes,
            edges=list(self.edges),
            groups=groups,
            styles=dict(self.styles),
        )


def _chain_of(tree: Tree, line: int) -> tuple[list[str], list[str], int]:
    items: list[str] = []
    ops: list[str] = []
    for child in tree.children:
        if not isinstance(child, Tree):
            continue
        if child.data == "chain_link":
            items.append(_child_tokens(child, "NAME")[0].value)
        elif child.data == "chain_op" and isinstance(child.children[0], Token):
            ops.append(child.children[0].value)
    return items, ops, line
