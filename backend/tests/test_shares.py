"""Share links with view and edit roles (Phase 7.4): CRUD and permission
enforcement on the project routes and the collaboration socket."""

from __future__ import annotations

import json

import pytest
from starlette.websockets import WebSocketDisconnect

PASSWORD = "correct-horse"


def register(client, email: str) -> dict[str, str]:
    response = client.post(
        "/auth/register", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 201
    token = client.post(
        "/auth/login", json={"email": email, "password": PASSWORD}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def bearer(headers: dict[str, str]) -> str:
    return headers["Authorization"].removeprefix("Bearer ")


def create_project(client, headers: dict[str, str]) -> str:
    response = client.post("/projects", json={"name": "Shared doc"}, headers=headers)
    assert response.status_code == 201
    return response.json()["id"]


def share_url(project_id: str, token: str | None, share: str | None) -> str:
    parts = []
    if token is not None:
        parts.append(f"token={token}")
    if share is not None:
        parts.append(f"share={share}")
    suffix = "?" + "&".join(parts) if parts else ""
    return f"/ws/projects/{project_id}{suffix}"


def test_owner_can_create_list_and_revoke_share_links(client) -> None:
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)

    # Create a view link and an edit link.
    created = client.post(
        f"/projects/{project_id}/shares",
        json={"role": "view"},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    view_token = created.json()["token"]
    assert created.json()["role"] == "view"
    assert created.json()["url"].endswith(f"?share={view_token}")

    created = client.post(
        f"/projects/{project_id}/shares",
        json={"role": "edit"},
        headers=headers,
    )
    assert created.status_code == 201
    edit_token = created.json()["token"]
    assert created.json()["role"] == "edit"

    # List shows both links.
    listed = client.get(f"/projects/{project_id}/shares", headers=headers)
    assert listed.status_code == 200
    tokens = [item["token"] for item in listed.json()["items"]]
    assert view_token in tokens and edit_token in tokens

    # Revoke the view link.
    view_item = next(item for item in listed.json()["items"] if item["token"] == view_token)
    revoked = client.delete(f"/projects/{project_id}/shares/{view_item['id']}", headers=headers)
    assert revoked.status_code == 204

    listed = client.get(f"/projects/{project_id}/shares", headers=headers)
    assert view_token not in [item["token"] for item in listed.json()["items"]]
    assert edit_token in [item["token"] for item in listed.json()["items"]]


def test_non_owner_cannot_manage_shares(client) -> None:
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    project_id = create_project(client, alice)

    response = client.post(
        f"/projects/{project_id}/shares", json={"role": "view"}, headers=bob
    )
    assert response.status_code == 404

    response = client.get(f"/projects/{project_id}/shares", headers=bob)
    assert response.status_code == 404

    response = client.delete(f"/projects/{project_id}/shares/not-a-share", headers=bob)
    assert response.status_code == 404


def test_invalid_role_is_rejected(client) -> None:
    headers = register(client, "role@example.com")
    project_id = create_project(client, headers)

    response = client.post(
        f"/projects/{project_id}/shares", json={"role": "admin"}, headers=headers
    )
    assert response.status_code == 422


def test_view_share_can_read_but_not_write(client) -> None:
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)

    share = client.post(
        f"/projects/{project_id}/shares", json={"role": "view"}, headers=headers
    ).json()
    share_token = share["token"]

    # No session at all: the share link alone grants read access.
    project = client.get(f"/projects/{project_id}?share={share_token}")
    assert project.status_code == 200, project.text
    assert project.json()["id"] == project_id

    # But the same link cannot write.
    patch = client.patch(
        f"/projects/{project_id}?share={share_token}",
        json={"name": "Renamed"},
    )
    assert patch.status_code == 403, patch.text


def test_edit_share_can_read_and_write(client) -> None:
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)

    share = client.post(
        f"/projects/{project_id}/shares", json={"role": "edit"}, headers=headers
    ).json()
    share_token = share["token"]

    patch = client.patch(
        f"/projects/{project_id}?share={share_token}",
        json={"name": "Renamed via share"},
    )
    assert patch.status_code == 200, patch.text
    assert patch.json()["name"] == "Renamed via share"

    # And read still works without any session.
    project = client.get(f"/projects/{project_id}?share={share_token}")
    assert project.status_code == 200


def test_revoked_share_loses_access(client) -> None:
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)

    share = client.post(
        f"/projects/{project_id}/shares", json={"role": "edit"}, headers=headers
    ).json()
    share_token = share["token"]
    share_id = share["id"]

    # Revoke it.
    client.delete(f"/projects/{project_id}/shares/{share_id}", headers=headers)

    # Gone: read and write are both rejected.
    assert client.get(f"/projects/{project_id}?share={share_token}").status_code == 404
    assert (
        client.patch(f"/projects/{project_id}?share={share_token}", json={"name": "x"})
        .status_code
        == 404
    )


def test_unknown_project_shares_are_404(client) -> None:
    headers = register(client, "ghost@example.com")
    assert client.post(
        "/projects/no-such-project/shares", json={"role": "view"}, headers=headers
    ).status_code == 404
    assert client.get("/projects/no-such-project/shares", headers=headers).status_code == 404
    assert client.delete("/projects/no-such-project/shares/x", headers=headers).status_code == 404


def test_share_link_connects_to_the_collab_socket(client) -> None:
    """A share-link holder joins the room just like the owner (Phase 7.4)."""
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)

    share = client.post(
        f"/projects/{project_id}/shares", json={"role": "view"}, headers=headers
    ).json()

    with client.websocket_connect(share_url(project_id, None, share["token"])) as socket:
        welcome = json.loads(socket.receive_text())
        assert welcome["type"] == "welcome"
        assert welcome["project_id"] == project_id

    with client.websocket_connect(share_url(project_id, None, "not-a-token")) as socket:
        with pytest.raises(WebSocketDisconnect) as caught:
            socket.receive_text()
        assert caught.value.code == 4404
