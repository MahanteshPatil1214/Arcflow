"""Auto-layout service: turn a parsed :class:`DiagramAst` into positioned
elements — ``docs/DIAGRAM_SPEC.md`` §9.

Layering uses networkx (longest-path over a DAG with cycles broken at the
lowest id), groups wrap their members plus padding, and edges are routed
between the endpoint boxes. The output is pure: the same AST always yields
the same elements, in render order (groups, nodes, edges, edge labels).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import networkx as nx

from app.parsers import DiagramAst, DslError, EdgeDecl

# Layout constants — all in scene units (spec §9).
NODE_GAP = 80.0
ROW_GAP = 40.0
GROUP_PADDING = 24.0
FONT_SIZE = 16.0
EDGE_LABEL_FONT_SIZE = 14.0
CHAR_WIDTH_FACTOR = 0.55
LINE_HEIGHT_FACTOR = 1.4
MIN_WIDTH = 120.0
MIN_HEIGHT = 48.0
LABEL_PAD_X = 40.0
LABEL_PAD_Y = 24.0
SELF_LOOP_REACH = 40.0

# Canvas element type per DSL shape. The canvas has no cylinder shape, so
# cylinders render as rectangles (spec §9).
SHAPE_TYPES = {
    "rect": "rectangle",
    "ellipse": "ellipse",
    "diamond": "diamond",
    "cylinder": "rectangle",
}

GROUP_FILL = "#f8fafc55"


def _default_style() -> dict[str, Any]:
    """A fresh canvas style — mirrors ``createDefaultStyle()`` on the frontend."""
    return {
        "stroke": "#1e293b",
        "fill": "none",
        "strokeWidth": 2,
        "opacity": 1,
        "fontFamily": "system-ui, sans-serif",
        "fontSize": FONT_SIZE,
        "textAlign": "center",
    }


def measure_text(text: str, font_size: float = FONT_SIZE) -> tuple[float, float]:
    """Estimate a label's box the way the frontend ``measureText()`` does."""
    lines = text.split("\n")
    longest = max(len(line) for line in lines)
    width = max(longest * font_size * CHAR_WIDTH_FACTOR, font_size)
    height = len(lines) * font_size * LINE_HEIGHT_FACTOR
    return width, height


def _node_size(text: str) -> tuple[float, float]:
    """Label-driven node size with the spec's minimums (§2, §9)."""
    text_width, text_height = measure_text(text)
    return max(MIN_WIDTH, text_width + LABEL_PAD_X), max(MIN_HEIGHT, text_height + LABEL_PAD_Y)


@lru_cache(maxsize=1)
def _symbol_catalog() -> dict[str, str]:
    """``symbolId -> svg`` from the backend's copy of the symbol catalog."""
    path = Path(__file__).resolve().parent.parent / "libraries" / "symbols.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    return {
        symbol["id"]: symbol["svg"]
        for catalog_set in data["sets"]
        for symbol in catalog_set["symbols"]
    }


@dataclass(frozen=True)
class _Box:
    x: float
    y: float
    w: float
    h: float

    @property
    def cx(self) -> float:
        return self.x + self.w / 2

    @property
    def cy(self) -> float:
        return self.y + self.h / 2


@dataclass(frozen=True)
class _NodeInfo:
    """A node with its style resolved and its size decided (spec §6, §9)."""

    id: str
    text: str
    w: float
    h: float
    shape: str
    icon: str | None
    style: dict[str, Any]
    group: str | None


def _effective(style_attrs: dict[str, Any] | None, own: dict[str, Any]) -> dict[str, Any]:
    """Merge a named style under the statement's own keys — explicit wins (§6)."""
    merged = dict(style_attrs or {})
    merged.update({key: value for key, value in own.items() if value is not None})
    return merged


def _node_infos(ast: DiagramAst) -> dict[str, _NodeInfo]:
    infos: dict[str, _NodeInfo] = {}
    for node in ast.nodes:
        style_attrs = ast.styles[node.style].attrs if node.style else None
        own = {
            "label": node.label,
            "shape": node.shape,
            "icon": node.icon,
            "fill": node.fill,
            "stroke": node.stroke,
            "width": node.width,
            "height": node.height,
        }
        effective = _effective(style_attrs, own)
        text = effective.get("label") or node.id
        auto_w, auto_h = _node_size(text)
        icon = effective.get("icon")
        if icon is not None and icon not in _symbol_catalog():
            raise DslError("E_UNKNOWN", node.line, f"unknown icon `{icon}`")
        style = _default_style()
        if "stroke" in effective:
            style["stroke"] = effective["stroke"]
        if "fill" in effective:
            style["fill"] = effective["fill"]
        infos[node.id] = _NodeInfo(
            id=node.id,
            text=text,
            w=float(effective["width"]) if "width" in effective else auto_w,
            h=float(effective["height"]) if "height" in effective else auto_h,
            shape=effective.get("shape") or "rect",
            icon=icon,
            style=style,
            group=node.group,
        )
    return infos


def _layer_graph(ast: DiagramAst, infos: dict[str, _NodeInfo]) -> dict[str, int]:
    """Longest-path layering with cycles broken at the lowest id (spec §9.2)."""
    graph: nx.DiGraph[str] = nx.DiGraph()
    graph.add_nodes_from(infos)
    for edge in ast.edges:
        if edge.from_id != edge.to_id:  # self-loops render but never layer
            graph.add_edge(edge.from_id, edge.to_id)

    for component in nx.strongly_connected_components(graph):
        if len(component) < 2:
            continue
        # Inside a cycle keep only ascending-id edges: the lowest id becomes
        # the root and the component is acyclic — deterministic, no matter
        # which order the components are discovered in.
        inside = [edge for edge in graph.edges if edge[0] in component and edge[1] in component]
        for source, target in inside:
            if source > target:
                graph.remove_edge(source, target)

    layers: dict[str, int] = {}
    for node_id in nx.topological_sort(graph):
        predecessors = list(graph.predecessors(node_id))
        layers[node_id] = max((layers[pred] for pred in predecessors), default=-1) + 1
    return layers


def _position_nodes(
    ast: DiagramAst, infos: dict[str, _NodeInfo]
) -> dict[str, _Box]:
    """Assign coordinates: layers left-to-right, rows top-down (spec §9.3–9.4)."""
    layers = _layer_graph(ast, infos)

    declaration = {node_id: index for index, node_id in enumerate(infos)}
    group_start: dict[str, int] = {}
    for node_id, info in infos.items():
        if info.group:
            start = declaration[node_id]
            group_start[info.group] = min(group_start.get(info.group, start), start)

    def sort_key(node_id: str) -> tuple[int, int]:
        info = infos[node_id]
        start = group_start[info.group] if info.group else declaration[node_id]
        return start, declaration[node_id]

    by_layer: dict[int, list[str]] = {}
    for node_id, layer in layers.items():
        by_layer.setdefault(layer, []).append(node_id)
    for members in by_layer.values():
        members.sort(key=sort_key)

    boxes: dict[str, _Box] = {}
    x = 0.0
    for layer in sorted(by_layer):
        members = by_layer[layer]
        column_width = max(infos[node_id].w for node_id in members)
        y = 0.0
        for node_id in members:
            info = infos[node_id]
            boxes[node_id] = _Box(x, y, info.w, info.h)
            y += info.h + ROW_GAP
        x += column_width + NODE_GAP
    return boxes


def _union(boxes: list[_Box], padding: float) -> _Box:
    min_x = min(box.x for box in boxes)
    min_y = min(box.y for box in boxes)
    max_x = max(box.x + box.w for box in boxes)
    max_y = max(box.y + box.h for box in boxes)
    return _Box(
        min_x - padding,
        min_y - padding,
        (max_x - min_x) + 2 * padding,
        (max_y - min_y) + 2 * padding,
    )


def _group_boxes(ast: DiagramAst, boxes: dict[str, _Box]) -> dict[str, _Box]:
    """Wrap each group's members, parents before children (spec §9.1)."""
    direct_nodes: dict[str, list[str]] = {}
    for node in ast.nodes:
        if node.group:
            direct_nodes.setdefault(node.group, []).append(node.id)
    direct_groups: dict[str, list[str]] = {}
    for group in ast.groups:
        if group.parent:
            direct_groups.setdefault(group.parent, []).append(group.id)

    parents = {group.id: group.parent for group in ast.groups}

    def depth_of(group_id: str) -> int:
        depth = 0
        current = parents.get(group_id)
        while current:
            depth += 1
            current = parents.get(current)
        return depth

    declaration = {group.id: index for index, group in enumerate(ast.groups)}
    ordered = sorted(ast.groups, key=lambda g: (depth_of(g.id), declaration[g.id]))

    # Deepest first: a child's box must exist before its parent wraps it.
    result: dict[str, _Box] = {}
    for group in reversed(ordered):
        padding = float(group.padding) if group.padding is not None else GROUP_PADDING
        members = [boxes[node_id] for node_id in direct_nodes.get(group.id, [])]
        members += [result[child] for child in direct_groups.get(group.id, [])]
        if members:
            result[group.id] = _union(members, padding)
        else:
            # An empty group is still a box: its default size plus padding.
            result[group.id] = _Box(0.0, 0.0, MIN_WIDTH + 2 * padding, MIN_HEIGHT + 2 * padding)
    # Emit shallowest first so parents paint behind their children.
    return {group.id: result[group.id] for group in ordered}


def _edge_points(source: _Box, target: _Box) -> tuple[tuple[float, float], tuple[float, float]]:
    """Route from `source`'s facing side to `target`'s facing side (spec §9)."""
    if target.x >= source.x + source.w:
        return (source.x + source.w, source.cy), (target.x, target.cy)
    if target.x + target.w <= source.x:
        return (source.x, source.cy), (target.x + target.w, target.cy)
    if target.y >= source.y:
        return (source.cx, source.y + source.h), (target.cx, target.y)
    return (source.cx, source.y), (target.cx, target.y + target.h)


def _self_loop_points(box: _Box) -> tuple[tuple[float, float], tuple[float, float]]:
    return (box.x + box.w, box.y + box.h / 3), (
        box.x + box.w + SELF_LOOP_REACH,
        box.y + (box.h * 2) / 3,
    )


def _round(value: float) -> float:
    return round(value, 2)


def _arrow(
    edge_id: str,
    edge: EdgeDecl,
    start: tuple[float, float],
    end: tuple[float, float],
    style: dict[str, Any],
    pattern: str,
) -> dict[str, Any]:
    (from_x, from_y), (to_x, to_y) = start, end
    return {
        "kind": "edge",
        "id": edge_id,
        "type": "arrow",
        "x": _round(min(from_x, to_x)),
        "y": _round(min(from_y, to_y)),
        "w": _round(abs(to_x - from_x)),
        "h": _round(abs(to_y - from_y)),
        "rotation": 0,
        "from": {"x": _round(from_x), "y": _round(from_y)},
        "to": {"x": _round(to_x), "y": _round(to_y)},
        "fromId": edge.from_id,
        "toId": edge.to_id,
        "pattern": pattern,
        "style": style,
    }


def layout(ast: DiagramAst) -> list[dict[str, Any]]:
    """Position ``ast`` and return canvas-ready elements (spec §9).

    Elements come back in render order: group backgrounds, nodes, edges,
    edge labels. Raises :class:`DslError` when an icon is not in the catalog.
    """
    infos = _node_infos(ast)
    boxes = _position_nodes(ast, infos)
    groups = _group_boxes(ast, boxes)

    elements: list[dict[str, Any]] = []

    # Group backgrounds first so members paint on top of them.
    group_lookup = {group.id: group for group in ast.groups}
    for group_id, box in groups.items():
        group = group_lookup[group_id]
        effective = _effective(
            ast.styles[group.style].attrs if group.style else None,
            {"fill": group.fill, "stroke": group.stroke},
        )
        style = _default_style()
        style["fill"] = effective.get("fill", GROUP_FILL)
        if "stroke" in effective:
            style["stroke"] = effective["stroke"]
        elements.append(
            {
                "kind": "group",
                "id": group.id,
                "type": "rectangle",
                "x": _round(box.x),
                "y": _round(box.y),
                "w": _round(box.w),
                "h": _round(box.h),
                "rotation": 0,
                "text": group.label or group.id,
                "style": style,
                "groupId": group.id,
            }
        )

    for node in ast.nodes:
        info = infos[node.id]
        box = boxes[node.id]
        element: dict[str, Any] = {
            "kind": "node",
            "id": node.id,
            "type": "symbol" if info.icon else SHAPE_TYPES[info.shape],
            "x": _round(box.x),
            "y": _round(box.y),
            "w": _round(box.w),
            "h": _round(box.h),
            "rotation": 0,
            "text": info.text,
            "style": info.style,
        }
        if info.group:
            element["groupId"] = info.group
        if info.icon:
            element["symbolId"] = info.icon
            element["svg"] = _symbol_catalog()[info.icon]
        elements.append(element)

    for index, edge in enumerate(ast.edges):
        style_attrs = ast.styles[edge.style].attrs if edge.style else None
        effective = _effective(
            style_attrs,
            {
                "label": edge.label,
                "pattern": edge.pattern,
                "stroke": edge.stroke,
                "bidirectional": edge.bidirectional,
            },
        )
        style = _default_style()
        if "stroke" in effective:
            style["stroke"] = effective["stroke"]
        pattern = effective.get("pattern") or "solid"
        source, target = boxes[edge.from_id], boxes[edge.to_id]
        if edge.from_id == edge.to_id:
            start, end = _self_loop_points(source)
        else:
            start, end = _edge_points(source, target)

        edge_id = f"edge-{index}"
        elements.append(_arrow(edge_id, edge, start, end, style, pattern))
        if effective.get("bidirectional") is True:
            elements.append(_arrow(f"{edge_id}-rev", edge, end, start, dict(style), pattern))

        if edge.label:
            (mid_x, mid_y) = ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)
            label_w, label_h = measure_text(edge.label, EDGE_LABEL_FONT_SIZE)
            label_style = _default_style()
            label_style["fontSize"] = EDGE_LABEL_FONT_SIZE
            elements.append(
                {
                    "kind": "edge-label",
                    "id": f"{edge_id}-label",
                    "type": "text",
                    "x": _round(mid_x - label_w / 2),
                    "y": _round(mid_y - label_h / 2),
                    "w": _round(label_w),
                    "h": _round(label_h),
                    "rotation": 0,
                    "text": edge.label,
                    "style": label_style,
                }
            )

    return elements
