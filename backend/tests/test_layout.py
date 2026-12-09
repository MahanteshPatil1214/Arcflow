"""Tests for the auto-layout service (docs/DIAGRAM_SPEC.md §9 — Phase 5.3).

Layout must be deterministic: the same program yields byte-identical output,
in-process and across processes with different hash seeds.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest

from app.parsers import DslError, parse
from app.services.layout import layout

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def elements(source: str) -> list[dict]:
    return layout(parse(source))


def element_of(elements_list: list[dict], kind: str, element_id: str) -> dict:
    return next(e for e in elements_list if e["kind"] == kind and e["id"] == element_id)


# -- placement --------------------------------------------------------------


def test_chain_lays_out_left_to_right() -> None:
    placed = elements("client > api > db")
    boxes = {e["id"]: e for e in placed if e["kind"] == "node"}
    assert (boxes["client"]["x"], boxes["client"]["y"]) == (0.0, 0.0)
    assert (boxes["api"]["x"], boxes["api"]["y"]) == (200.0, 0.0)  # 120 wide + 80 gap
    assert (boxes["db"]["x"], boxes["db"]["y"]) == (400.0, 0.0)
    assert boxes["client"]["w"] == 120.0
    assert boxes["client"]["h"] == 48.0


def test_same_layer_nodes_stack_vertically() -> None:
    placed = elements("node a\nnode b")
    boxes = {e["id"]: e for e in placed if e["kind"] == "node"}
    assert boxes["a"]["y"] == 0.0
    assert boxes["b"]["y"] == 88.0  # 48 tall + 40 gap
    assert boxes["a"]["x"] == boxes["b"]["x"] == 0.0


def test_sizes_follow_the_label() -> None:
    placed = elements("node a AAAAAAAAAAAAAAAAAAAA\nnode b")
    boxes = {e["id"]: e for e in placed if e["kind"] == "node"}
    # 20 glyphs * 16px * 0.55 + 40 padding, rounded
    assert boxes["a"]["w"] == 216.0
    assert boxes["b"]["w"] == 120.0  # minimum


def test_edge_routes_between_facing_sides() -> None:
    placed = elements("client > api")
    arrow = element_of(placed, "edge", "edge-0")
    assert arrow["from"] == {"x": 120.0, "y": 24.0}
    assert arrow["to"] == {"x": 200.0, "y": 24.0}
    assert (arrow["fromId"], arrow["toId"]) == ("client", "api")


def test_edge_label_is_a_text_element_at_the_midpoint() -> None:
    placed = elements("node client\nnode api\nedge client -> api moves data")
    label = element_of(placed, "edge-label", "edge-0-label")
    assert label["type"] == "text"
    assert label["text"] == "moves data"
    assert label["x"] + label["w"] / 2 == pytest.approx(160.0)
    assert label["y"] + label["h"] / 2 == pytest.approx(24.0)


def test_self_loop_keeps_its_endpoints_on_the_node() -> None:
    placed = elements("node a\nedge a -> a")
    arrow = element_of(placed, "edge", "edge-0")
    assert arrow["from"] == {"x": 120.0, "y": 16.0}
    assert arrow["to"] == {"x": 160.0, "y": 32.0}
    assert (arrow["fromId"], arrow["toId"]) == ("a", "a")


def test_bidirectional_edge_emits_two_opposed_arrows() -> None:
    placed = elements("node a\nnode b\nedge a -> b bidirectional: true")
    forward = element_of(placed, "edge", "edge-0")
    backward = element_of(placed, "edge", "edge-0-rev")
    assert backward["from"] == forward["to"]
    assert backward["to"] == forward["from"]


def test_cycle_is_broken_at_the_lowest_id() -> None:
    placed = elements("a > b > c > a")
    boxes = {e["id"]: e for e in placed if e["kind"] == "node"}
    xs = [boxes[node_id]["x"] for node_id in ("a", "b", "c")]
    assert xs == [0.0, 200.0, 400.0]


# -- groups -----------------------------------------------------------------


def test_group_wraps_its_members_with_padding() -> None:
    placed = elements("group g\nn1 > n2\nin n1 g\nin n2 g")
    group = element_of(placed, "group", "g")
    assert (group["x"], group["y"]) == (-24.0, -24.0)
    assert (group["w"], group["h"]) == (368.0, 96.0)  # members 320x48 + 24 each side
    assert placed[0]["kind"] == "group"  # backgrounds paint first


def test_empty_group_still_renders_a_box() -> None:
    (group,) = [e for e in elements("group alone") if e["kind"] == "group"]
    assert (group["w"], group["h"]) == (168.0, 96.0)  # 120x48 default + 24 padding


def test_nested_groups_contain_their_children() -> None:
    placed = elements(
        "\n".join(
            [
                "group outer",
                "group inner",
                "in inner outer",
                "a > b",
                "in a inner",
                "in b inner",
            ]
        )
    )
    outer = element_of(placed, "group", "outer")
    inner = element_of(placed, "group", "inner")
    assert outer["x"] <= inner["x"]
    assert outer["y"] <= inner["y"]
    assert outer["x"] + outer["w"] >= inner["x"] + inner["w"]
    assert outer["y"] + outer["h"] >= inner["y"] + inner["h"]


def test_members_carry_their_group_id() -> None:
    placed = elements('group g\nnode a group: g\nnode b')
    group = element_of(placed, "group", "g")
    node_a = element_of(placed, "node", "a")
    node_b = element_of(placed, "node", "b")
    assert group["groupId"] == "g"
    assert node_a["groupId"] == "g"
    assert "groupId" not in node_b


# -- styles, shapes and icons -----------------------------------------------


def test_styles_merge_into_elements_and_explicit_keys_win() -> None:
    placed = elements(
        "\n".join(
            [
                'style s fill: "#ff0000" width: 200 shape: ellipse',
                "node a style: s",
                'node b style: s fill: "#00ff00"',
            ]
        )
    )
    node_a = element_of(placed, "node", "a")
    node_b = element_of(placed, "node", "b")
    assert node_a["style"]["fill"] == "#ff0000"
    assert node_a["w"] == 200.0
    assert node_a["type"] == "ellipse"
    assert node_b["style"]["fill"] == "#00ff00"  # explicit key overrides the style
    assert node_b["type"] == "ellipse"


def test_cylinder_renders_as_a_rectangle() -> None:
    (node,) = [e for e in elements("node c shape: cylinder") if e["kind"] == "node"]
    assert node["type"] == "rectangle"


def test_icon_node_carries_the_catalog_svg() -> None:
    (node,) = [e for e in elements("node db icon: flowchart/database") if e["kind"] == "node"]
    assert node["type"] == "symbol"
    assert node["symbolId"] == "flowchart/database"
    assert node["svg"].startswith("<svg")


def test_unknown_icon_is_reported_with_its_line() -> None:
    with pytest.raises(DslError) as exc:
        elements("node ok\nnode bad icon: nope/missing")
    assert (exc.value.code, exc.value.line) == ("E_UNKNOWN", 2)


def test_edge_pattern_travels_as_metadata() -> None:
    placed = elements("node a\nnode b\nedge a -> b pattern: dashed")
    arrow = element_of(placed, "edge", "edge-0")
    assert arrow["pattern"] == "dashed"
    assert arrow["style"]["stroke"] == "#1e293b"


# -- determinism ------------------------------------------------------------


def test_layout_is_pure_within_a_process() -> None:
    source = "\n".join(
        [
            'style s fill: "#dbeafe"',
            "group backend",
            "client > api > db",
            "node api style: s",
            "in client backend",
            "edge db -> api rows",
        ]
    )
    first = layout(parse(source))
    second = layout(parse(source))
    assert first == second
    assert len(first) > 0


_DETERMINISM_PROGRAM = "\n".join(
    [
        'style s fill: "#dbeafe" width: 160',
        'group backend label: "Backend"',
        "group frontend",
        "client > api > db",
        "node api style: s",
        "node db icon: flowchart/database group: backend",
        "in client backend",
        "node ui group: frontend",
        "ui > api",
        "edge db -> api rows pattern: dashed",
        "edge api -> api loop",
    ]
)


def test_layout_is_deterministic_across_processes() -> None:
    """Same source, different interpreter hash seeds, identical JSON output."""
    script = (
        "import json\n"
        "from app.parsers import parse\n"
        "from app.services.layout import layout\n"
        f"source = {_DETERMINISM_PROGRAM!r}\n"
        "print(json.dumps(layout(parse(source)), sort_keys=True))\n"
    )
    outputs = []
    for seed in ("1", "99991"):
        env = dict(os.environ, PYTHONHASHSEED=seed)
        result = subprocess.run(
            [sys.executable, "-c", script],
            capture_output=True,
            text=True,
            cwd=BACKEND_ROOT,
            env=env,
            check=True,
        )
        outputs.append(result.stdout)
    assert outputs[0] == outputs[1]
    assert outputs[0].strip().startswith("[")
