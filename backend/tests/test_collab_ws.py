"""`WS /ws/projects/{id}`: auth, ownership and per-project rooms (Phase 7.1)."""

from __future__ import annotations

import json
from collections.abc import Iterator

import pytest
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.services.rooms import hub

PASSWORD = "correct-horse"


@pytest.fixture(autouse=True)
def clean_rooms() -> Iterator[None]:
    """The hub is process-wide: start and end every test with it empty."""
    hub.clear()
    yield
    hub.clear()


def register(client, email: str) -> dict[str, str]:
    response = client.post("/auth/register", json={"email": email, "password": PASSWORD})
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


def socket_url(project_id: str, token: str | None) -> str:
    suffix = f"?token={token}" if token else ""
    return f"/ws/projects/{project_id}{suffix}"


def test_owner_connects_and_is_welcomed(client) -> None:
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)
    user_id = client.get("/auth/me", headers=headers).json()["id"]

    with client.websocket_connect(socket_url(project_id, bearer(headers))) as socket:
        welcome = json.loads(socket.receive_text())

    assert welcome == {"type": "welcome", "project_id": project_id, "user_id": user_id}


def test_two_clients_join_the_same_room(client) -> None:
    """The Phase 7.1 done-when: two clients connect to one project."""
    headers = register(client, "pair@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with client.websocket_connect(socket_url(project_id, token)) as first:
        assert json.loads(first.receive_text())["type"] == "welcome"
        with client.websocket_connect(socket_url(project_id, token)) as second:
            assert json.loads(second.receive_text())["type"] == "welcome"
            assert len(hub.members(project_id)) == 2

    # Both gone: the room is forgotten entirely, not left as an empty husk.
    assert hub.room_count() == 0


def test_missing_token_is_rejected_without_joining(client) -> None:
    headers = register(client, "anon@example.com")
    project_id = create_project(client, headers)

    with client.websocket_connect(socket_url(project_id, None)) as socket:
        with pytest.raises(WebSocketDisconnect) as caught:
            socket.receive_text()

    assert caught.value.code == 4401
    assert hub.room_count() == 0


def test_invalid_token_is_rejected(client) -> None:
    headers = register(client, "bad-token@example.com")
    project_id = create_project(client, headers)

    with client.websocket_connect(socket_url(project_id, "not-a-jwt")) as socket:
        with pytest.raises(WebSocketDisconnect) as caught:
            socket.receive_text()

    assert caught.value.code == 4401
    assert hub.room_count() == 0


def test_non_owner_is_rejected_like_a_missing_project(client) -> None:
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    project_id = create_project(client, alice)

    with client.websocket_connect(socket_url(project_id, bearer(bob))) as socket:
        with pytest.raises(WebSocketDisconnect) as caught:
            socket.receive_text()

    assert caught.value.code == 4404
    assert hub.room_count() == 0


def test_unknown_project_is_rejected(client) -> None:
    headers = register(client, "ghost@example.com")

    with client.websocket_connect(socket_url("no-such-project", bearer(headers))) as socket:
        with pytest.raises(WebSocketDisconnect) as caught:
            socket.receive_text()

    assert caught.value.code == 4404
    assert hub.room_count() == 0


def test_heartbeat_pings_and_odd_frames_do_not_kill_the_socket(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "ws_heartbeat_seconds", 0.05)
    headers = register(client, "beat@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with client.websocket_connect(socket_url(project_id, token)) as socket:
        assert json.loads(socket.receive_text())["type"] == "welcome"
        # Phase 7.2 opens the Yjs handshake with a binary sync step1 before
        # the first heartbeat; it must not disturb the text protocol.
        step1 = socket.receive()
        assert step1["bytes"] and step1["bytes"][0] == 0  # SYNC
        assert json.loads(socket.receive_text())["type"] == "ping"

        # Garbage, an unknown type and a client ping: none may drop the peer.
        socket.send_text("this is not json")
        socket.send_text(json.dumps({"type": "something-new"}))
        socket.send_text(json.dumps({"type": "ping"}))

        seen: set[str] = set()
        for _ in range(10):
            seen.add(json.loads(socket.receive_text())["type"])
            if {"pong", "ping"} <= seen:
                break
        assert {"pong", "ping"} <= seen

    assert hub.room_count() == 0
