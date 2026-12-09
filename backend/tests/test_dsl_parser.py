"""Tests for the diagram DSL parser (docs/DIAGRAM_SPEC.md — Phase 5.2).

Valid programs must produce the expected AST; invalid programs must fail with
the documented code (§10) on the exact line that caused it.
"""

import pytest

from app.parsers import DslError, parse, strip_comment, unquote


def dsl_error(source: str) -> DslError:
    with pytest.raises(DslError) as exc:
        parse(source)
    return exc.value


# -- valid programs ---------------------------------------------------------


def test_empty_source_is_an_empty_document() -> None:
    ast = parse("\n  \n// only a comment\n")
    assert ast.nodes == []
    assert ast.edges == []
    assert ast.groups == []
    assert ast.styles == {}


def test_parses_nodes_edges_and_labels() -> None:
    ast = parse(
        "\n".join(
            [
                "// services",
                'node api API Gateway fill: "#fef3c7"',
                'node db label: "PostgreSQL" shape: cylinder',
                "edge api -> db queries",
                "",
            ]
        )
    )
    assert [node.id for node in ast.nodes] == ["api", "db"]
    api = ast.nodes[0]
    assert api.label == "API Gateway"
    assert api.fill == "#fef3c7"
    assert ast.nodes[1].shape == "cylinder"
    assert ast.nodes[1].label == "PostgreSQL"

    (edge,) = ast.edges
    assert (edge.from_id, edge.to_id) == ("api", "db")
    assert edge.label == "queries"


def test_quoted_label_keeps_slashes_that_look_like_comments() -> None:
    ast = parse('node a label: "fetch // then render" // real comment')
    assert ast.nodes[0].label == "fetch // then render"


def test_chain_declares_nodes_and_edges() -> None:
    ast = parse("client > api > db")
    assert [node.id for node in ast.nodes] == ["client", "api", "db"]
    # Auto-declared nodes are labelled with their id (spec §3).
    assert [node.label for node in ast.nodes] == ["client", "api", "db"]
    assert [(edge.from_id, edge.to_id) for edge in ast.edges] == [
        ("client", "api"),
        ("api", "db"),
    ]


def test_chain_reads_backwards_with_left_chevron() -> None:
    ast = parse("db < api < client")
    assert {(edge.from_id, edge.to_id) for edge in ast.edges} == {
        ("client", "api"),
        ("api", "db"),
    }


def test_explicit_node_wins_over_chain_declaration() -> None:
    ast = parse('a > b\nnode b label: "Explicit" shape: diamond')
    b = next(node for node in ast.nodes if node.id == "b")
    assert b.label == "Explicit"
    assert b.shape == "diamond"
    # The chain edge still exists and keeps its direction.
    assert [(edge.from_id, edge.to_id) for edge in ast.edges] == [("a", "b")]


def test_comments_and_blank_lines_keep_line_numbers() -> None:
    source = "\n".join(
        [
            "// header",
            "",
            "node a",
            "   // indented comment",
            "node b",
        ]
    )
    ast = parse(source)
    assert [node.line for node in ast.nodes] == [3, 5]


def test_edge_reversed_arrow_matches_forward_arrow() -> None:
    forward = parse("node a\nnode b\nedge a -> b")
    backward = parse("node a\nnode b\nedge b <- a")
    assert [(e.from_id, e.to_id) for e in forward.edges] == [
        (e.from_id, e.to_id) for e in backward.edges
    ]


def test_membership_from_group_key_and_in_statement() -> None:
    ast = parse(
        "\n".join(
            [
                "group backend",
                "group frontend",
                "node api group: backend",
                "node ui",
                "in ui backend",
                "node web group: frontend",
            ]
        )
    )
    membership = {node.id: node.group for node in ast.nodes}
    assert membership == {"api": "backend", "ui": "backend", "web": "frontend"}


def test_in_wins_over_group_key_regardless_of_order() -> None:
    first = parse("node n group: one\ngroup one\ngroup two\nin n two")
    second = parse("in n two\nnode n group: one\ngroup one\ngroup two")
    assert first.nodes[0].group == second.nodes[0].group == "two"


def test_group_parenting_and_nesting() -> None:
    ast = parse("group child\ngroup parent\nin child parent\nnode n group: child")
    child = next(group for group in ast.groups if group.id == "child")
    assert child.parent == "parent"
    assert ast.nodes[0].group == "child"


def test_styles_are_collected_and_referenced() -> None:
    ast = parse(
        "\n".join(
            [
                'style service fill: "#dbeafe" stroke: "#2563eb" shape: rect',
                "node legacy style: service",
                "node risky style: service stroke: #dc2626",
                "edge a -> b style: service",
                "node a",
                "node b",
            ]
        )
    )
    assert set(ast.styles) == {"service"}
    assert ast.styles["service"].attrs == {
        "fill": "#dbeafe",
        "stroke": "#2563eb",
        "shape": "rect",
    }
    legacy = next(node for node in ast.nodes if node.id == "legacy")
    assert legacy.style == "service"
    assert legacy.stroke is None  # explicit key not given — style applies later
    risky = next(node for node in ast.nodes if node.id == "risky")
    assert risky.stroke == "#dc2626"
    assert ast.edges[0].style == "service"


def test_statements_may_appear_in_any_order() -> None:
    ast = parse(
        "\n".join(
            [
                "edge a -> b",
                "node b",
                "style s fill: #fff",
                "node a style: s",
            ]
        )
    )
    assert [node.id for node in ast.nodes] == ["b", "a"]
    assert [(e.from_id, e.to_id) for e in ast.edges] == [("a", "b")]


def test_numbers_colors_icons_and_flags() -> None:
    ast = parse(
        "\n".join(
            [
                'node n icon: aws-dynamodb width: 160 height: 0.5',
                'node m fill: #3b82f699 stroke: #f00',
                "node a\nnode b",
                "edge a -> b bidirectional: true pattern: dashed",
            ]
        )
    )
    n, m = ast.nodes[0], ast.nodes[1]
    assert n.icon == "aws-dynamodb"
    assert n.width == 160.0
    assert n.height == 0.5
    assert m.fill == "#3b82f699"
    assert m.stroke == "#f00"
    edge = ast.edges[0]
    assert edge.bidirectional is True
    assert edge.pattern == "dashed"


def test_errors_are_reported_as_json_dicts() -> None:
    err = dsl_error("node a\nedge a -> gone")
    assert err.to_dict() == {
        "line": 2,
        "code": "E_UNKNOWN",
        "message": "unknown node `gone`",
    }


# -- lexical helpers --------------------------------------------------------


def test_strip_comment_respects_strings() -> None:
    assert strip_comment('node a label: "x // y" // gone') == 'node a label: "x // y" '
    assert strip_comment("node a // gone") == "node a "
    assert strip_comment('node a label: "unterminated') == 'node a label: "unterminated'


def test_unquote_handles_escapes() -> None:
    assert unquote('"He said \\"hi\\""') == 'He said "hi"'
    assert unquote('"back\\\\slash"') == "back\\slash"
    assert unquote('"raw"') == "raw"


# -- invalid programs -------------------------------------------------------


@pytest.mark.parametrize(
    "source",
    [
        "nodes x",  # keyword prefix is one NAME, then no chain operator
        "node",  # missing id
        "node a @bad",  # character outside the grammar
        "node a label: 'single quotes'",  # strings are double-quoted only
        "fill: #f00",  # not a statement
        "node a widdth: 3",  # unknown key
        "node a fill: #1234",  # color must be 3, 6 or 8 digits
    ],
)
def test_syntax_errors(source: str) -> None:
    assert dsl_error(source).code == "E_SYNTAX"


def test_syntax_error_carries_line_and_column() -> None:
    err = dsl_error("node a\nnode b\nnode c @oops")
    assert err.line == 3
    assert err.column == 8


@pytest.mark.parametrize(
    "source",
    [
        'node a width: "tall"',
        "node a fill: red",
        "node a shape: hexagon",
        'node a label: 3',
        "node a\nnode b\nedge a -> b pattern: wavy",
        "node a\nnode b\nedge a -> b bidirectional: yes",
        'style s width: "wide"',
    ],
)
def test_type_errors(source: str) -> None:
    assert dsl_error(source).code == "E_TYPE"


def test_duplicate_node_is_reported_on_the_second_declaration() -> None:
    err = dsl_error("node a\nnode b\nnode a")
    assert (err.code, err.line) == ("E_DUP_ID", 3)


def test_node_and_group_share_one_id_namespace() -> None:
    assert dsl_error("node shared\ngroup shared").code == "E_DUP_ID"
    assert dsl_error("group shared\nnode shared").code == "E_DUP_ID"


def test_duplicate_style_and_repeated_key() -> None:
    assert dsl_error("style s fill: #fff\nstyle s fill: #000").code == "E_DUP_ID"
    assert dsl_error("node a fill: #f00 fill: #0f0").code == "E_DUP_ID"


def test_duplicate_in_statements_are_rejected() -> None:
    node_source = "group x\ngroup y\nnode n\nin n x\nin n y"
    assert (dsl_error(node_source).code, dsl_error(node_source).line) == ("E_DUP_ID", 5)
    group_source = "group a\ngroup b\ngroup c\nin a b\nin a c"
    assert dsl_error(group_source).code == "E_DUP_ID"


def test_unknown_references() -> None:
    edge = dsl_error("node api API Gateway\nedge api -> db")
    assert (edge.code, edge.line) == ("E_UNKNOWN", 2)

    style = dsl_error("node a style: nope")
    assert (style.code, style.line) == ("E_UNKNOWN", 1)

    target = dsl_error("group g\nin ghost g")
    assert (target.code, target.line) == ("E_UNKNOWN", 2)

    not_a_group = dsl_error("node n\ngroup g\nin n n")
    assert not_a_group.code == "E_UNKNOWN"


def test_edge_endpoint_that_is_a_group_is_reported() -> None:
    err = dsl_error("node a\ngroup g\nedge a -> g")
    assert (err.code, err.line) == ("E_UNKNOWN", 3)
    assert "group" in err.message


def test_chain_cannot_shadow_a_group_id() -> None:
    err = dsl_error("group g\na > g")
    assert (err.code, err.line) == ("E_DUP_ID", 2)


def test_group_containment_cycles() -> None:
    err = dsl_error("group a\ngroup b\nin a b\nin b a")
    assert (err.code, err.line) == ("E_CYCLE", 4)
    assert dsl_error("group a\nin a a").code == "E_CYCLE"


def test_collection_errors_precede_reference_errors() -> None:
    """Per-statement errors are found while collecting, cross-references only
    after the whole document is read — syntax before semantics, like a
    compiler. The type error on line 4 therefore wins over the unknown
    reference on line 3, which is never reached."""
    source = "\n".join(
        [
            "// a comment on line 1",
            "node a",
            "edge a -> missing",  # line 3: found in the reference pass
            'node b width: "tall"',  # line 4: found while collecting
        ]
    )
    err = dsl_error(source)
    assert (err.code, err.line) == ("E_TYPE", 4)
