"""`POST /diagrams/parse`: canvas-ready elements or line-accurate errors."""

PASSWORD = "correct-horse"
EMAIL = "parser@example.com"


def auth_headers(client) -> dict[str, str]:
    response = client.post("/auth/register", json={"email": EMAIL, "password": PASSWORD})
    assert response.status_code == 201
    token = client.post(
        "/auth/login", json={"email": EMAIL, "password": PASSWORD}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_parse_returns_positioned_elements(client) -> None:
    headers = auth_headers(client)

    response = client.post("/diagrams/parse", json={"source": "a > b"}, headers=headers)

    assert response.status_code == 200
    elements = response.json()["elements"]
    assert [element["kind"] for element in elements] == ["node", "node", "edge"]
    nodes = {element["id"]: element for element in elements if element["kind"] == "node"}
    assert (nodes["a"]["x"], nodes["a"]["y"]) == (0.0, 0.0)
    assert (nodes["b"]["x"], nodes["b"]["y"]) == (200.0, 0.0)
    arrow = next(element for element in elements if element["kind"] == "edge")
    assert (arrow["fromId"], arrow["toId"]) == ("a", "b")
    assert arrow["from"] == {"x": 120.0, "y": 24.0}


def test_parse_requires_authentication(client) -> None:
    response = client.post("/diagrams/parse", json={"source": "a > b"})
    assert response.status_code == 401


def test_parse_reports_line_accurate_errors(client) -> None:
    headers = auth_headers(client)

    response = client.post(
        "/diagrams/parse",
        json={"source": "node a API Gateway\nedge a -> gone"},
        headers=headers,
    )

    assert response.status_code == 422
    (error,) = response.json()["errors"]
    assert error["line"] == 2
    assert error["code"] == "E_UNKNOWN"
    assert error["message"] == "unknown node `gone`"


def test_parse_reports_syntax_errors_with_a_column(client) -> None:
    headers = auth_headers(client)

    response = client.post("/diagrams/parse", json={"source": "node a @bad"}, headers=headers)

    assert response.status_code == 422
    (error,) = response.json()["errors"]
    assert error["code"] == "E_SYNTAX"
    assert error["line"] == 1
    assert error["column"] == 8


def test_parse_accepts_an_empty_source(client) -> None:
    headers = auth_headers(client)

    response = client.post("/diagrams/parse", json={"source": ""}, headers=headers)

    assert response.status_code == 200
    assert response.json() == {"elements": []}


def test_parse_validates_its_payload(client) -> None:
    headers = auth_headers(client)

    assert client.post("/diagrams/parse", json={}, headers=headers).status_code == 422
    assert (
        client.post("/diagrams/parse", json={"source": 42}, headers=headers).status_code == 422
    )
    too_long = "a" * 100_001
    assert (
        client.post("/diagrams/parse", json={"source": too_long}, headers=headers).status_code
        == 422
    )


def test_parse_runs_parser_and_layout_end_to_end(client) -> None:
    headers = auth_headers(client)
    source = "\n".join(
        [
            'style s fill: "#dbeafe" width: 160',
            'group backend label: "Backend"',
            "node api API Gateway style: s",
            "node db icon: flowchart/database group: backend",
            "edge api -> db queries",
        ]
    )

    response = client.post("/diagrams/parse", json={"source": source}, headers=headers)

    assert response.status_code == 200
    elements = response.json()["elements"]
    group = next(element for element in elements if element["kind"] == "group")
    assert group["id"] == "backend"
    nodes = {element["id"]: element for element in elements if element["kind"] == "node"}
    assert nodes["api"]["type"] == "rectangle"
    assert nodes["api"]["style"]["fill"] == "#dbeafe"  # named style applied
    assert nodes["api"]["w"] == 160.0
    assert nodes["db"]["type"] == "symbol"
    assert nodes["db"]["groupId"] == "backend"
    assert nodes["db"]["svg"].startswith("<svg")
    label = next(element for element in elements if element["kind"] == "edge-label")
    assert label["text"] == "queries"
