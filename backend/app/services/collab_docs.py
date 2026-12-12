"""Shared Yjs documents per project (Phase 7.2).

Every socket editing a project reads and writes the same `pycrdt.Doc`,
which is what makes an edit made in one browser show up in every other
browser on that project. The registry is process-local and empty on
boot — Phase 7.5 persists the state to the database so it survives a
restart.
"""

from __future__ import annotations

from pycrdt import Doc

_docs: dict[str, Doc] = {}


def get_doc(project_id: str) -> Doc:
    """The shared document for a project, created empty on first use."""
    doc = _docs.get(project_id)
    if doc is None:
        doc = Doc()
        _docs[project_id] = doc
    return doc


def reset_docs() -> None:
    """Drop every document (test isolation)."""
    _docs.clear()
