"""Real-time collaboration socket (Phase 7.1).

`WS /ws/projects/{project_id}?token=...` — a browser cannot set an
Authorization header on a WebSocket, so the same JWT the REST API uses
rides in the query string. Only the project owner may connect for now;
share links with roles arrive in Phase 7.4.

Protocol (JSON text frames):
  server -> client  {"type": "welcome", "project_id", "user_id"}
  server -> client  {"type": "ping"}                (heartbeat)
  client -> server  {"type": "pong"}                (heartbeat reply)
  client -> server  {"type": "ping"} -> {"type": "pong"}

Binary frames carry the Yjs sync and awareness protocols (Phase 7.2),
framed exactly like y-websocket: `[type][subtype][varint][payload]` where
type 0 is sync (subtypes 0..2 = step1, step2, update) and type 1 is
awareness. The server opens the handshake with a sync step1 right after
the welcome. Sync frames are applied to the project's shared document and
update-carrying frames are relayed to the rest of the room; awareness
frames are relayed verbatim, and the newest one from each socket is
replayed to anyone joining afterwards so live cursors show up at once
(Phase 7.3). A malformed frame is dropped without killing the socket.

Rejected connections are accepted first and then closed with an
application close code (4401 auth, 4404 unknown-or-foreign project) so
the client can tell why, mirroring the REST rule that a foreign project
looks like a missing one.
"""

import asyncio
import contextlib
import json
from typing import Any

import jwt
from fastapi import APIRouter, Depends, Query, WebSocket
from pycrdt import (
    YMessageType,
    YSyncMessageType,
    create_sync_message,
    handle_sync_message,
)
from sqlalchemy.orm import Session

from app.api.deps import resolve_project_access
from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_token
from app.models.user import User
from app.services.collab_docs import get_doc, persist_doc
from app.services.rooms import hub

router = APIRouter(tags=["collab"])

# Application close codes (RFC 6455 reserves 4000+ for applications).
CLOSE_UNAUTHORIZED = 4401
CLOSE_NOT_FOUND = 4404


def _resolve_user(token: str | None, db: Session) -> User | None:
    """The active user behind `token`, or None when it does not check out."""
    if not token:
        return None
    try:
        user_id = decode_token(token)
    except jwt.InvalidTokenError:
        return None
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        return None
    return user


async def _send(socket: WebSocket, payload: dict[str, Any]) -> None:
    await socket.send_text(json.dumps(payload))


async def _heartbeat(socket: WebSocket) -> None:
    """Ping the peer so idle proxies and dead sockets do not hold rooms open."""
    while True:
        await asyncio.sleep(settings.ws_heartbeat_seconds)
        try:
            await _send(socket, {"type": "ping"})
        except Exception:  # the peer is gone — the receive loop cleans up
            return


async def _listen(project_id: str, socket: WebSocket, db: Session) -> None:
    """Read frames until the peer goes away; control and sync frames only."""
    while True:
        message = await socket.receive()
        if message["type"] == "websocket.disconnect":
            return
        payload = message.get("bytes")
        if payload is not None:
            try:
                await _sync(project_id, socket, payload, db)
            except Exception:  # a malformed frame must not kill the socket
                continue
            continue
        text = message.get("text")
        if text is None:
            continue
        try:
            control = json.loads(text)
        except ValueError:
            continue  # a malformed control frame must not kill the socket
        if isinstance(control, dict) and control.get("type") == "ping":
            await _send(socket, {"type": "pong"})


# Sync subtypes whose payload is an update worth relaying to the room
# (step2 and update); step1 only asks for state and gets a direct reply.
_FORWARDABLE = {YSyncMessageType.SYNC_STEP2, YSyncMessageType.SYNC_UPDATE}


async def _relay(project_id: str, sender: WebSocket, frame: bytes) -> None:
    """Send a frame to every other socket in the room, skipping dead peers."""
    for peer in hub.others(project_id, sender):
        with contextlib.suppress(Exception):
            await peer.send_bytes(frame)


async def _sync(project_id: str, socket: WebSocket, frame: bytes, db: Session) -> None:
    """Apply one binary frame to the project's shared document and relay it."""
    if not frame:
        return
    kind = frame[0]
    if kind == YMessageType.AWARENESS:
        # Presence: keep the newest frame for latecomers, relay for the rest.
        hub.remember_presence(socket, frame)
        await _relay(project_id, socket, frame)
        return
    if kind != YMessageType.SYNC:
        return  # unknown message type: drop it
    reply = handle_sync_message(frame[1:], get_doc(project_id, db))
    if reply is not None:
        with contextlib.suppress(Exception):
            await socket.send_bytes(reply)
    if len(frame) > 1 and frame[1] in _FORWARDABLE:
        await _relay(project_id, socket, frame)
        # Every applied edit is durable: persist the document so it
        # survives a server restart (Phase 7.5).
        persist_doc(project_id, db)


async def _replay_presence(project_id: str, socket: WebSocket) -> None:
    """Show a newcomer the pointers already on the canvas (Phase 7.3)."""
    for frame in hub.presence(project_id, exclude=socket).values():
        with contextlib.suppress(Exception):
            await socket.send_bytes(frame)


@router.websocket("/ws/projects/{project_id}")
async def project_socket(
    websocket: WebSocket,
    project_id: str,
    token: str | None = Query(default=None),
    share: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> None:
    """Join the project's room: owner via bearer JWT, or anyone holding a
    valid share link (view or edit). Reject with 4401 when no credentials
    were offered at all, 4404 when the project is unknown or the caller
    has no access — mirroring the REST rule that a foreign project looks
    like a missing one."""
    user = _resolve_user(token, db)
    # No bearer token and no share link: nothing to authenticate with.
    if token is None and share is None:
        await websocket.accept()
        await websocket.close(code=CLOSE_UNAUTHORIZED)
        return
    # A bearer token was offered but it does not check out.
    if token is not None and user is None:
        await websocket.accept()
        await websocket.close(code=CLOSE_UNAUTHORIZED)
        return
    access = resolve_project_access(project_id, user, share, db)
    if access is None:
        await websocket.accept()
        await websocket.close(code=CLOSE_NOT_FOUND)
        return

    await websocket.accept()
    hub.join(project_id, websocket)
    try:
        await _send(
            websocket,
            {"type": "welcome", "project_id": project_id, "user_id": user.id if user else None},
        )
        # Open the Yjs handshake: this state vector makes the client reply
        # with everything the server is missing (Phase 7.2).
        with contextlib.suppress(Exception):
            await websocket.send_bytes(create_sync_message(get_doc(project_id, db)))
        # Then everyone else's last known pointer, so a newcomer sees the
        # cursors already on the canvas without waiting for a move (7.3).
        await _replay_presence(project_id, websocket)
        beat = asyncio.create_task(_heartbeat(websocket))
        try:
            await _listen(project_id, websocket, db)
        finally:
            beat.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await beat
    finally:
        hub.leave(project_id, websocket)

