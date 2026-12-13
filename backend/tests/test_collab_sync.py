"""`WS /ws/projects/{id}`: Yjs scene sync and awareness relay (Phases 7.2, 7.3).

The frames are built exactly the way a browser client (yjs + y-websocket
framing) would build them, so these tests pin the wire format the
frontend relies on: `[type][subtype][varint][payload]`.
"""

from __future__ import annotations

import json
from collections.abc import Iterator
from contextlib import contextmanager

import pytest
from pycrdt import (
    Doc,
    Map,
    YMessageType,
    YSyncMessageType,
    read_message,
    write_message,
)

from app.services.collab_docs import get_doc, reset_docs
from app.services.rooms import hub

PASSWORD = "correct-horse"
# A fresh document's state vector — "I have nothing".
EMPTY_STATE = Doc().get_state()


@pytest.fixture(autouse=True)
def clean_state() -> Iterator[None]:
    """The hub and the document registry are process-wide."""
    hub.clear()
    reset_docs()
    yield
    hub.clear()
    reset_docs()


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


def socket_url(project_id: str, token: str) -> str:
    return f"/ws/projects/{project_id}?token={token}"


@contextmanager
def connect(client, project_id: str, token: str) -> Iterator:
    """A socket that has consumed the welcome and the server's step1."""
    with client.websocket_connect(socket_url(project_id, token)) as socket:
        assert json.loads(socket.receive_text())["type"] == "welcome"
        step1 = socket.receive_bytes()
        assert step1[0] == YMessageType.SYNC and step1[1] == YSyncMessageType.SYNC_STEP1
        yield socket


def sync_frame(subtype: int, payload: bytes) -> bytes:
    """A y-websocket sync frame: `[0][subtype][varint][payload]`."""
    return bytes([YMessageType.SYNC, subtype]) + write_message(payload)


def write_frame(elements: dict[str, dict]) -> bytes:
    """A step2 frame carrying a full update that creates `elements`."""
    doc = Doc()
    root = doc.get("elements", type=Map)
    for element_id, element in elements.items():
        root[element_id] = element
    return sync_frame(YSyncMessageType.SYNC_STEP2, doc.get_update(EMPTY_STATE))


def shared_elements(project_id: str) -> dict:
    return dict(get_doc(project_id).get("elements", type=Map))


def test_connecting_hands_out_a_sync_step1(client) -> None:
    headers = register(client, "step1@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token):
        pass  # the fixture already asserted welcome + step1


def test_edits_from_one_client_reach_the_document_and_the_room(client) -> None:
    """The Phase 7.2 done-when: an edit syncs to the other browser."""
    headers = register(client, "pair@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token) as first:
        with connect(client, project_id, token) as second:
            frame = write_frame({"e1": {"id": "e1", "type": "rectangle", "x": 1}})
            first.send_bytes(frame)

            # The other browser receives the very frame that was sent ...
            assert second.receive_bytes() == frame
            # ... and the shared document now holds the element.
            assert shared_elements(project_id) == {"e1": {"id": "e1", "type": "rectangle", "x": 1}}


def test_a_second_client_can_edit_back(client) -> None:
    headers = register(client, "both@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token) as first:
        with connect(client, project_id, token) as second:
            first.send_bytes(write_frame({"e1": {"id": "e1"}}))
            assert second.receive_bytes()  # the relay from first

            # An incremental update (subtype 2) flows the same way.
            extra = Doc()
            extra.get("elements", type=Map)["e2"] = {"id": "e2"}
            update = sync_frame(
                YSyncMessageType.SYNC_UPDATE, extra.get_update(EMPTY_STATE)
            )
            second.send_bytes(update)

            assert first.receive_bytes() == update
            assert sorted(shared_elements(project_id)) == ["e1", "e2"]


def test_a_late_client_pulls_the_shared_state_in_its_step2_reply(client) -> None:
    headers = register(client, "late@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token) as first:
        first.send_bytes(write_frame({"e1": {"id": "e1"}}))

    # A brand-new connection answers the server's step1 with everything
    # the server is missing — for a fresh client that is nothing, so the
    # server's step2 (sent in reply to the client's step1) carries the
    # document instead. Ask for it explicitly:
    fresh = Doc()
    with connect(client, project_id, token) as late:
        late.send_bytes(sync_frame(YSyncMessageType.SYNC_STEP1, fresh.get_state()))
        reply = late.receive_bytes()

    assert reply[0] == YMessageType.SYNC and reply[1] == YSyncMessageType.SYNC_STEP2
    pulled = Doc()
    pulled.apply_update(read_message(reply[2:]))
    assert dict(pulled.get("elements", type=Map)) == {"e1": {"id": "e1"}}


def test_awareness_frames_relay_without_touching_the_document(client) -> None:
    headers = register(client, "presence@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token) as first:
        with connect(client, project_id, token) as second:
            frame = bytes([YMessageType.AWARENESS]) + write_message(
                json.dumps({"cursor": {"x": 4, "y": 2}}).encode()
            )
            first.send_bytes(frame)

            assert second.receive_bytes() == frame
            # Awareness is presence data: the scene document is untouched.
            assert get_doc(project_id).get_state() == EMPTY_STATE


def test_malformed_binary_frames_do_not_kill_the_socket(client) -> None:
    headers = register(client, "garbage@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token) as socket:
        socket.send_bytes(b"")  # empty frame
        socket.send_bytes(bytes([7, 1, 2, 3]))  # unknown message type
        # A sync update whose payload does not decode.
        socket.send_bytes(bytes([YMessageType.SYNC, YSyncMessageType.SYNC_UPDATE, 0xFF]))

        socket.send_text(json.dumps({"type": "ping"}))
        assert json.loads(socket.receive_text())["type"] == "pong"


def test_awareness_is_replayed_to_a_late_joiner(client) -> None:
    """A newcomer sees the cursors already on the canvas (Phase 7.3)."""
    headers = register(client, "replay@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    # One browser publishes its pointer, then a second joins while it is
    # still there.
    with connect(client, project_id, token) as first:
        frame = bytes([YMessageType.AWARENESS]) + write_message(
            json.dumps({"cursor": {"x": 4, "y": 2}}).encode(),
        )
        first.send_bytes(frame)
        with connect(client, project_id, token) as late:
            # welcome then step1 are consumed by `connect`; the replayed
            # awareness frame is next.
            reply = late.receive_bytes()
            assert reply[0] == YMessageType.AWARENESS
            decoded = read_message(reply[1:])
            assert json.loads(decoded.decode())["cursor"] == {"x": 4, "y": 2}


def test_scene_survives_a_server_restart(client) -> None:
    """An edit persisted to the database is back after the in-memory
    documents are dropped (Phase 7.5)."""
    headers = register(client, "restart@example.com")
    token = bearer(headers)
    project_id = create_project(client, headers)

    with connect(client, project_id, token) as first:
        first.send_bytes(write_frame({"e1": {"id": "e1", "type": "rectangle", "x": 1}}))

    # Simulate a server restart: drop the in-memory documents.
    reset_docs()

    # A brand-new connection hydrates the document from the database.
    fresh = Doc()
    with connect(client, project_id, token) as late:
        late.send_bytes(sync_frame(YSyncMessageType.SYNC_STEP1, fresh.get_state()))
        reply = late.receive_bytes()

    assert reply[0] == YMessageType.SYNC and reply[1] == YSyncMessageType.SYNC_STEP2
    pulled = Doc()
    pulled.apply_update(read_message(reply[2:]))
    assert dict(pulled.get("elements", type=Map)) == {
        "e1": {"id": "e1", "type": "rectangle", "x": 1.0}
    }


