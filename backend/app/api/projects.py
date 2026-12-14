"""Project CRUD: every route is scoped to the authenticated owner.

Version history: automatic checkpoints preserve the scene that a PATCH is
about to overwrite, but at most once per `VERSION_INTERVAL_MINUTES` so
autosave cannot flood the history; users can also snapshot explicitly and
restore any snapshot.
"""

from copy import deepcopy
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, project_access, require_access
from app.core.database import get_db
from app.models.project import Project, ProjectVersion, empty_scene
from app.models.user import User
from app.schemas.project import (
    ProjectCreate,
    ProjectDuplicate,
    ProjectOut,
    ProjectPatch,
    ProjectSummary,
    ProjectVersionOut,
)

router = APIRouter(prefix="/projects", tags=["projects"])

# Automatic checkpoints are throttled to one per this interval.
VERSION_INTERVAL_MINUTES = 5


def get_owned_project(project_id: str, user: User, db: Session) -> Project:
    """The user's project, or 404 — including when someone else owns it,
    so project ids cannot be probed for existence."""
    project = db.get(Project, project_id)
    if project is None or project.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def get_owned_version(project_id: str, version_id: str, db: Session) -> ProjectVersion:
    """A version of this project, or 404 (never leaking other projects')."""
    version = db.get(ProjectVersion, version_id)
    if version is None or version.project_id != project_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Version not found")
    return version


def _as_utc(value: datetime) -> datetime:
    """SQLite hands back naive UTC timestamps; PostgreSQL has timezone info."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def checkpoint_due(db: Session, project_id: str) -> bool:
    """True when the scene deserves a new automatic snapshot: there is none
    yet, or the newest one is older than the throttling interval."""
    latest = db.scalar(
        select(ProjectVersion.created_at)
        .where(ProjectVersion.project_id == project_id)
        .order_by(ProjectVersion.created_at.desc(), ProjectVersion.id.desc())
        .limit(1)
    )
    if latest is None:
        return True
    return _as_utc(latest) <= datetime.now(UTC) - timedelta(minutes=VERSION_INTERVAL_MINUTES)


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Create a project for the current user, optionally starting from a
    template scene (Phase 8.1)."""
    project = Project(
        name=payload.name,
        owner_id=user.id,
        scene=payload.scene if payload.scene is not None else empty_scene(),
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.get("", response_model=list[ProjectSummary])
def list_projects(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Project]:
    """The current user's projects, most recently updated first."""
    return list(
        db.scalars(
            select(Project)
            .where(Project.owner_id == user.id)
            .order_by(Project.updated_at.desc(), Project.id)
        )
    )


@router.get("/{project_id}", response_model=ProjectOut)
def read_project(
    project_id: str,
    access: str | None = Depends(project_access),
    db: Session = Depends(get_db),
) -> Project:
    """One project (including its scene): owner, or any share-link holder."""
    require_access(access)
    project = db.get(Project, project_id)
    if project is None:  # access was granted, so this cannot happen
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


@router.patch("/{project_id}", response_model=ProjectOut)
def patch_project(
    project_id: str,
    payload: ProjectPatch,
    access: str | None = Depends(project_access),
    db: Session = Depends(get_db),
) -> Project:
    """Update name, scene and/or thumbnail: owner, or an edit share link.
    View-only shares are refused (403). (The autosave in Phase 4.6 drives
    this endpoint with the scene and a thumbnail.)"""
    require_access(access, write=True)
    project = db.get(Project, project_id)
    if project is None:  # access was granted, so this cannot happen
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is not None:
        project.name = changes["name"]
    if "thumbnail" in changes:
        # An explicit null clears the thumbnail (e.g. the canvas is gone).
        project.thumbnail = changes["thumbnail"]
    if "scene" in changes and changes["scene"] is not None:
        if checkpoint_due(db, project.id):
            # Keep the state this patch is about to overwrite.
            db.add(ProjectVersion(project_id=project.id, scene=project.scene))
        project.scene = changes["scene"]

    db.commit()
    db.refresh(project)
    return project


@router.post(
    "/{project_id}/duplicate",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
)
def duplicate_project(
    project_id: str,
    payload: ProjectDuplicate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Copy a project (scene + thumbnail) for the current user."""
    source = get_owned_project(project_id, user, db)
    duplicate = Project(
        name=payload.name or f"{source.name} (copy)",
        owner_id=user.id,
        # A deep copy: the two rows must never share one mutable dict.
        scene=deepcopy(source.scene),
        thumbnail=source.thumbnail,
    )
    db.add(duplicate)
    db.commit()
    db.refresh(duplicate)
    return duplicate


@router.get("/{project_id}/versions", response_model=list[ProjectVersionOut])
def list_versions(
    project_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProjectVersion]:
    """The project's version history, newest first, owner only."""
    get_owned_project(project_id, user, db)
    return list(
        db.scalars(
            select(ProjectVersion)
            .where(ProjectVersion.project_id == project_id)
            .order_by(ProjectVersion.created_at.desc(), ProjectVersion.id.desc())
        )
    )


@router.post(
    "/{project_id}/versions",
    response_model=ProjectVersionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_version(
    project_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectVersion:
    """Snapshot the current scene as an explicit checkpoint."""
    project = get_owned_project(project_id, user, db)
    version = ProjectVersion(project_id=project.id, scene=project.scene)
    db.add(version)
    db.commit()
    db.refresh(version)
    return version


@router.post("/{project_id}/versions/{version_id}/restore", response_model=ProjectOut)
def restore_version(
    project_id: str,
    version_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Load an old snapshot into the project; the state it replaces is
    snapshotted first, so a restore is itself undoable."""
    project = get_owned_project(project_id, user, db)
    version = get_owned_version(project.id, version_id, db)

    db.add(ProjectVersion(project_id=project.id, scene=project.scene))
    project.scene = version.scene
    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete a project, owner only."""
    project = get_owned_project(project_id, user, db)
    db.delete(project)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
