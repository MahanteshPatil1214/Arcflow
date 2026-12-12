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

Binary frames are reserved for Yjs updates (Phase 7.2). Rejected
connections are accepted first and then closed with an application close
code (4401 auth, 4404 unknown-or-foreign project) so the client can tell
why, mirroring the REST rule that a foreign project looks like a missing
one.
"""

import asyncio
import contextlib
import json
from typing import Any

import jwt
from fastapi import APIRouter, Depends, Query, WebSocket
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_token
from app.models.project import Project
from app.models.user import User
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


async def _listen(socket: WebSocket) -> None:
    """Read frames until the peer goes away; control frames only for now."""
    while True:
        message = await socket.receive()
        if message["type"] == "websocket.disconnect":
            return
        text = message.get("text")
        if text is None:
            continue  # binary frames arrive with the Yjs sync (Phase 7.2)
        try:
            control = json.loads(text)
        except ValueError:
            continue  # a malformed control frame must not kill the socket
        if isinstance(control, dict) and control.get("type") == "ping":
            await _send(socket, {"type": "pong"})


@router.websocket("/ws/projects/{project_id}")
async def project_socket(
    websocket: WebSocket,
    project_id: str,
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> None:
    """Join the project's room after checking the token and ownership."""
    user = _resolve_user(token, db)
    if user is None:
        await websocket.accept()
        await websocket.close(code=CLOSE_UNAUTHORIZED)
        return

    project = db.get(Project, project_id)
    # Same rule as the REST routes: unknown and foreign are both 404.
    if project is None or project.owner_id != user.id:
        await websocket.accept()
        await websocket.close(code=CLOSE_NOT_FOUND)
        return

    await websocket.accept()
    hub.join(project_id, websocket)
    try:
        await _send(
            websocket,
            {"type": "welcome", "project_id": project_id, "user_id": user.id},
        )
        beat = asyncio.create_task(_heartbeat(websocket))
        try:
            await _listen(websocket)
        finally:
            beat.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await beat
    finally:
        hub.leave(project_id, websocket)
