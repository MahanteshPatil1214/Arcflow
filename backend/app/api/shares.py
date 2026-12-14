"""Project share links (Phase 7.4).

Only the project owner may create, list or revoke share links. A link
carries a view or edit role and is unguessable, so anyone holding it can
access the project without an account.
"""

import secrets

from fastapi import APIRouter, Depends, HTTPException, Path, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models.project import Project
from app.models.share import ProjectShare
from app.models.user import User
from app.schemas.share import ShareCreate, ShareList, ShareOut

router = APIRouter(prefix="/projects", tags=["shares"])

VIEW_ROLE = "view"
EDIT_ROLE = "edit"


def _get_project(project_id: str, user: User, db: Session) -> Project:
    """The user's project, or 404 (never leaks other projects' existence)."""
    project = db.get(Project, project_id)
    if project is None or project.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def _new_token() -> str:
    """An unguessable share token (43 url-safe characters)."""
    return secrets.token_urlsafe(32)


def _share_url(project_id: str, token: str) -> str:
    return f"{settings.frontend_url}/projects/{project_id}?share={token}"


def _share_out(share: ProjectShare, project_id: str) -> ShareOut:
    return ShareOut(
        id=share.id,
        project_id=share.project_id,
        token=share.token,
        role=share.role,
        created_at=share.created_at,
        url=_share_url(project_id, share.token),
    )


@router.post(
    "/{project_id}/shares",
    response_model=ShareOut,
    status_code=status.HTTP_201_CREATED,
)
def create_share(
    project_id: str = Path(...),
    payload: ShareCreate | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectShare:
    """Mint a share link for `project_id` with the given role (default view)."""
    role = (payload.role if payload else VIEW_ROLE)
    _get_project(project_id, user, db)

    share = ProjectShare(project_id=project_id, token=_new_token(), role=role)
    db.add(share)
    db.commit()
    db.refresh(share)
    return _share_out(share, project_id)


@router.get("/{project_id}/shares", response_model=ShareList)
def list_shares(
    project_id: str = Path(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShareList:
    """The project's live share links, owner only."""
    _get_project(project_id, user, db)
    shares = db.scalars(
        select(ProjectShare)
        .where(ProjectShare.project_id == project_id)
        .order_by(ProjectShare.created_at.desc())
    ).all()
    return ShareList(items=[_share_out(s, project_id) for s in shares])


@router.delete("/{project_id}/shares/{share_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_share(
    project_id: str = Path(...),
    share_id: str = Path(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Revoke a share link; access stops immediately."""
    _get_project(project_id, user, db)
    share = db.get(ProjectShare, share_id)
    if share is None or share.project_id != project_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Share not found")
    db.delete(share)
    db.commit()
