"""Project CRUD: owner-only access and scene persistence."""

import time

import pytest
from sqlalchemy import text

EMAIL = "owner@example.com"
OTHER_EMAIL = "other@example.com"
PASSWORD = "correct-horse"
EMPTY_SCENE = {"elements": []}


def register(client, email: str) -> dict:
    response = client.post("/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201
    return response.json()


def auth_headers(client, email: str) -> dict[str, str]:
    """Register (if needed) and return the bearer header for `email`."""
    response = client.post("/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201
    token = client.post(
        "/auth/login", json={"email": email, "password": PASSWORD}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def create_project(client, headers: dict[str, str], name: str = "Diagram") -> dict:
    response = client.post("/projects", json={"name": name}, headers=headers)
    assert response.status_code == 201
    return response.json()


def test_create_project_starts_with_an_empty_scene(client) -> None:
    headers = auth_headers(client, EMAIL)
    owner = client.get("/auth/me", headers=headers).json()

    project = create_project(client, headers, name="My diagram")

    assert project["name"] == "My diagram"
    assert project["scene"] == EMPTY_SCENE
    assert project["owner_id"] == owner["id"]
    assert project["id"]
    assert project["created_at"]
    assert project["updated_at"]


def test_create_project_from_a_template_scene(client) -> None:
    headers = auth_headers(client, EMAIL)
    scene = {
        "elements": [
            {
                "id": "e1",
                "type": "rectangle",
                "x": 10,
                "y": 20,
                "w": 100,
                "h": 50,
                "rotation": 0,
                "text": "Template node",
                "style": {
                    "stroke": "#1e293b",
                    "fill": "none",
                    "strokeWidth": 2,
                    "opacity": 1,
                    "fontFamily": "system-ui, sans-serif",
                    "fontSize": 16,
                    "textAlign": "center",
                },
            }
        ]
    }

    response = client.post(
        "/projects",
        json={"name": "From template", "scene": scene},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    project = response.json()

    assert project["name"] == "From template"
    assert project["scene"] == scene
    assert project["id"]


def test_create_requires_authentication(client) -> None:
    assert client.post("/projects", json={"name": "Diagram"}).status_code == 401


def test_create_validates_its_input(client) -> None:
    headers = auth_headers(client, EMAIL)

    assert client.post("/projects", json={"name": ""}, headers=headers).status_code == 422
    assert client.post("/projects", json={}, headers=headers).status_code == 422


def test_list_returns_only_my_projects(client) -> None:
    owner = auth_headers(client, EMAIL)
    other = auth_headers(client, OTHER_EMAIL)
    create_project(client, owner, name="Owner's")
    create_project(client, other, name="Other's")

    mine = client.get("/projects", headers=owner).json()
    theirs = client.get("/projects", headers=other).json()

    assert [project["name"] for project in mine] == ["Owner's"]
    assert [project["name"] for project in theirs] == ["Other's"]


def test_list_hides_the_scene_and_orders_by_recent_update(client) -> None:
    headers = auth_headers(client, EMAIL)
    first = create_project(client, headers, name="First")
    second = create_project(client, headers, name="Second")

    time.sleep(1.1)  # updated_at has second resolution on SQLite
    assert client.patch(
        f"/projects/{first['id']}", json={"name": "First (edited)"}, headers=headers
    ).status_code == 200

    listed = client.get("/projects", headers=headers).json()

    assert [project["name"] for project in listed] == ["First (edited)", "Second"]
    assert "scene" not in listed[0]
    assert {project["id"] for project in listed} == {first["id"], second["id"]}


def test_patch_updates_name_and_scene(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)
    scene = {"elements": [{"id": "e1", "type": "rect", "x": 10, "y": 20}]}

    response = client.patch(
        f"/projects/{project['id']}", json={"name": "Renamed", "scene": scene}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Renamed"
    assert response.json()["scene"] == scene

    # The scene really persists (read back through the API).
    reread = client.get(f"/projects/{project['id']}", headers=headers).json()
    assert reread["scene"] == scene


def test_patch_scene_alone_keeps_the_name(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers, name="Keeper")

    response = client.patch(
        f"/projects/{project['id']}",
        json={"scene": {"elements": []}},
        headers=headers,
    )

    assert response.json()["name"] == "Keeper"
    assert response.json()["scene"] == {"elements": []}


def test_patch_validates_its_payload(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    assert (
        client.patch(f"/projects/{project['id']}", json={"name": ""}, headers=headers).status_code
        == 422
    )
    assert (
        client.patch(
            f"/projects/{project['id']}", json={"scene": [1, 2, 3]}, headers=headers
        ).status_code
        == 422
    )


def test_other_users_get_404_and_the_project_stays_intact(client) -> None:
    owner = auth_headers(client, EMAIL)
    intruder = auth_headers(client, OTHER_EMAIL)
    project = create_project(client, owner, name="Private")

    for method, path, payload in (
        ("get", f"/projects/{project['id']}", None),
        ("patch", f"/projects/{project['id']}", {"name": "Hijacked"}),
        ("delete", f"/projects/{project['id']}", None),
    ):
        kwargs = {"headers": intruder}
        if payload is not None:
            kwargs["json"] = payload
        response = getattr(client, method)(path, **kwargs)
        assert response.status_code == 404, f"{method} should be 404 for a stranger"

    # The owner still sees the untouched project.
    reread = client.get(f"/projects/{project['id']}", headers=owner).json()
    assert reread["name"] == "Private"
    assert reread["scene"] == EMPTY_SCENE


def test_missing_project_is_404_for_owners_too(client) -> None:
    headers = auth_headers(client, EMAIL)

    assert client.get("/projects/no-such-id", headers=headers).status_code == 404


def test_delete_removes_the_project(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    response = client.delete(f"/projects/{project['id']}", headers=headers)

    assert response.status_code == 204
    assert client.get(f"/projects/{project['id']}", headers=headers).status_code == 404
    assert client.get("/projects", headers=headers).json() == []


def test_scene_is_jsonb_on_postgres(client, engine) -> None:
    """The plan requires JSONB storage; SQLite falls back to JSON."""
    if engine.dialect.name != "postgresql":
        pytest.skip("JSONB is a PostgreSQL type")

    headers = auth_headers(client, EMAIL)
    create_project(client, headers)

    with engine.connect() as connection:
        udt_name = connection.execute(
            text(
                "SELECT udt_name FROM information_schema.columns "
                "WHERE table_name = 'projects' AND column_name = 'scene'"
            )
        ).scalar()
    assert udt_name == "jsonb"
