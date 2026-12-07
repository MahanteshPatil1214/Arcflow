"""Project CRUD: every route is scoped to the authenticated owner."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.project import Project, empty_scene
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectOut, ProjectPatch, ProjectSummary

router = APIRouter(prefix="/projects", tags=["projects"])


def get_owned_project(project_id: str, user: User, db: Session) -> Project:
    """The user's project, or 404 — including when someone else owns it,
    so project ids cannot be probed for existence."""
    project = db.get(Project, project_id)
    if project is None or project.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Create a project for the current user with an empty scene."""
    project = Project(name=payload.name, owner_id=user.id, scene=empty_scene())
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
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """One project (including its scene), owner only."""
    return get_owned_project(project_id, user, db)


@router.patch("/{project_id}", response_model=ProjectOut)
def patch_project(
    project_id: str,
    payload: ProjectPatch,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Update name and/or scene; owner only. (The autosave in Phase 4.6
    drives this endpoint with the scene.)"""
    project = get_owned_project(project_id, user, db)

    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is not None:
        project.name = changes["name"]
    if "scene" in changes and changes["scene"] is not None:
        project.scene = changes["scene"]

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
