"""Diagnostics for the Arcflow diagram DSL (``docs/DIAGRAM_SPEC.md`` §10)."""

from __future__ import annotations


class DslError(Exception):
    """A parse or validation failure tied to a source line.

    Codes are stable and documented in the spec: ``E_SYNTAX`` (grammar or
    unknown key), ``E_DUP_ID``, ``E_UNKNOWN``, ``E_CYCLE``, ``E_TYPE``.
    """

    def __init__(self, code: str, line: int, message: str, column: int | None = None) -> None:
        super().__init__(f"line {line}: {code}: {message}")
        self.code = code
        self.line = line
        self.message = message
        self.column = column

    def to_dict(self) -> dict[str, object]:
        """JSON shape used by ``POST /diagrams/parse`` (spec §9)."""
        payload: dict[str, object] = {"line": self.line, "code": self.code, "message": self.message}
        if self.column is not None:
            payload["column"] = self.column
        return payload
