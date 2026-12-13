"""In-memory WebSocket rooms: one set of sockets per project (Phase 7.1).

Connections are tracked per project so a message can be sent to everyone
editing the same document. The hub is deliberately process-local: document
state is persisted separately (Phase 7.5), and cross-instance fan-out is
out of scope for v1.
"""

from __future__ import annotations

from collections import defaultdict

from fastapi import WebSocket


class RoomHub:
    """Which sockets are in which project room, with empty rooms dropped."""

    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)
        # Each socket's latest awareness frame, kept so a newcomer can be
        # shown the cursors already on the canvas (Phase 7.3).
        self._presence: dict[WebSocket, bytes] = {}

    def join(self, project_id: str, socket: WebSocket) -> None:
        """Put a socket into the project's room (idempotent)."""
        self._rooms[project_id].add(socket)

    def leave(self, project_id: str, socket: WebSocket) -> None:
        """Remove a socket; forget the room once its last member is gone."""
        self._presence.pop(socket, None)
        room = self._rooms.get(project_id)
        if room is None:
            return
        room.discard(socket)
        if not room:
            del self._rooms[project_id]

    def members(self, project_id: str) -> set[WebSocket]:
        """A copy of the room's current membership."""
        return set(self._rooms.get(project_id, ()))

    def others(self, project_id: str, socket: WebSocket) -> set[WebSocket]:
        """Everyone in the room except one socket (broadcast without echo)."""
        return self.members(project_id) - {socket}

    def remember_presence(self, socket: WebSocket, frame: bytes) -> None:
        """Record the newest awareness frame a socket has published."""
        self._presence[socket] = frame

    def presence(self, project_id: str, exclude: WebSocket | None = None) -> dict[WebSocket, bytes]:
        """The other members' latest awareness frames, keyed by socket."""
        members = self.members(project_id)
        return {
            peer: frame
            for peer, frame in self._presence.items()
            if peer is not exclude and peer in members
        }

    def room_count(self) -> int:
        """How many non-empty rooms exist (diagnostics and tests)."""
        return len(self._rooms)

    def clear(self) -> None:
        """Drop every room and cached presence (test isolation)."""
        self._rooms.clear()
        self._presence.clear()


# One hub per process: every request handler in this worker shares it.
hub = RoomHub()
