"""Shared Yjs documents per project with database persistence (Phases 7.2, 7.5).

Every socket editing a project reads and writes the same `pycrdt.Doc`,
which is what makes an edit made in one browser show up in every other
browser on that project. The document state is also persisted to the
database (`project_sc_state`) so it survives a server restart: on first
access a document is hydrated from the stored state, and every applied
edit is written back.

The registry is process-local; cross-instance fan-out is out of scope for
v1 (Phase 7.5 note).
"""

from __future__ import annotations

from pycrdt import Doc
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.project_sc_state import ProjectScState

# A fresh document's state vector — "I have nothing". `Doc.get_update`
# with this vector yields the full, applicable state we persist.
EMPTY_STATE = Doc().get_state()

_docs: dict[str, Doc] = {}


def get_doc(project_id: str, db: Session | None = None) -> Doc:
    """The shared document for a project, hydrated from the database on
    first use so the scene survives a restart.

    `db` is an optional, caller-supplied session; when omitted a short-
    lived one is created (useful outside a request, e.g. scripts).
    """
    doc = _docs.get(project_id)
    if doc is None:
        doc = Doc()
        close = False
        if db is None:
            db = SessionLocal()
            close = True
        try:
            row = db.get(ProjectScState, project_id)
            if row is not None and row.state:
                doc.apply_update(bytes(row.state))
        finally:
            if close:
                db.close()
        _docs[project_id] = doc
    return doc


def persist_doc(project_id: str, db: Session | None = None) -> None:
    """Persist the document's full state to the database."""
    doc = _docs.get(project_id)
    if doc is None:
        return
    state = doc.get_update(EMPTY_STATE)
    close = False
    if db is None:
        db = SessionLocal()
        close = True
    try:
        row = db.get(ProjectScState, project_id)
        if row is None:
            db.add(ProjectScState(project_id=project_id, state=state))
        else:
            row.state = state
        db.commit()
    finally:
        if close:
            db.close()


def reset_docs() -> None:
    """Drop every in-memory document (test isolation)."""
    _docs.clear()
