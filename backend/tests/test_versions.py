"""Thumbnails, duplication and version history (Phase 4.7)."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import update

import app.api.projects as projects_api
from app.models.project import ProjectVersion

EMAIL = "owner@example.com"
OTHER_EMAIL = "other@example.com"
PASSWORD = "correct-horse"
EMPTY_SCENE = {"elements": []}
LONG_THUMBNAIL = "data:image/png;base64," + "A" * 1_000_001


def auth_headers(client, email: str) -> dict[str, str]:
    """Register (if needed) and return the bearer header for `email`."""
    response = client.post("/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201
    token = client.post("/auth/login", json={"email": email, "password": PASSWORD}).json()[
        "access_token"
    ]
    return {"Authorization": f"Bearer {token}"}


def create_project(client, headers: dict[str, str], name: str = "Diagram") -> dict:
    response = client.post("/projects", json={"name": name}, headers=headers)
    assert response.status_code == 201
    return response.json()


def set_scene(client, headers, project_id: str, elements: list[dict]) -> dict:
    response = client.patch(
        f"/projects/{project_id}",
        json={"scene": {"elements": elements}},
        headers=headers,
    )
    assert response.status_code == 200
    return response.json()


def test_thumbnail_round_trips(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)
    thumbnail = "data:image/png;base64,SGVsbG8="

    response = client.patch(
        f"/projects/{project['id']}", json={"thumbnail": thumbnail}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["thumbnail"] == thumbnail

    # New projects start without one, and it shows up on the summary list.
    fresh = create_project(client, headers, name="Fresh")
    assert fresh["thumbnail"] is None
    listed = client.get("/projects", headers=headers).json()
    by_id = {item["id"]: item for item in listed}
    assert by_id[project["id"]]["thumbnail"] == thumbnail
    assert by_id[fresh["id"]]["thumbnail"] is None


def test_patch_can_clear_the_thumbnail_with_null(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)
    client.patch(
        f"/projects/{project['id']}",
        json={"thumbnail": "data:image/png;base64,AA=="},
        headers=headers,
    )

    response = client.patch(f"/projects/{project['id']}", json={"thumbnail": None}, headers=headers)

    assert response.json()["thumbnail"] is None


def test_thumbnail_length_is_bounded(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    response = client.patch(
        f"/projects/{project['id']}", json={"thumbnail": LONG_THUMBNAIL}, headers=headers
    )

    assert response.status_code == 422


def test_duplicate_copies_scene_and_thumbnail(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers, name="Original")
    scene = {"elements": [{"id": "e1", "type": "rectangle", "x": 1, "y": 2}]}
    set_scene(client, headers, project["id"], scene["elements"])
    client.patch(
        f"/projects/{project['id']}",
        json={"thumbnail": "data:image/png;base64,AA=="},
        headers=headers,
    )

    response = client.post(f"/projects/{project['id']}/duplicate", json={}, headers=headers)

    assert response.status_code == 201
    copy = response.json()
    assert copy["id"] != project["id"]
    assert copy["name"] == "Original (copy)"
    assert copy["scene"] == scene
    assert copy["thumbnail"] == "data:image/png;base64,AA=="

    # Both projects are listed for the owner.
    names = {item["name"] for item in client.get("/projects", headers=headers).json()}
    assert {"Original", "Original (copy)"} <= names


def test_duplicate_accepts_a_name_override(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    response = client.post(
        f"/projects/{project['id']}/duplicate", json={"name": "Variant B"}, headers=headers
    )

    assert response.status_code == 201
    assert response.json()["name"] == "Variant B"


def test_duplicate_is_denied_for_non_owners(client) -> None:
    owner = auth_headers(client, EMAIL)
    intruder = auth_headers(client, OTHER_EMAIL)
    project = create_project(client, owner)

    response = client.post(f"/projects/{project['id']}/duplicate", json={}, headers=intruder)

    assert response.status_code == 404


def test_explicit_version_is_snapshotted_and_listed(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers, name="Versioned")
    scene = {"elements": [{"id": "e1", "type": "rectangle", "x": 0, "y": 0}]}

    created = client.post(f"/projects/{project['id']}/versions", json={}, headers=headers)

    assert created.status_code == 201
    version = created.json()
    assert version["project_id"] == project["id"]
    assert version["created_at"]

    # A scene patch right after it does not add an auto checkpoint
    # (throttling), so the listing is exactly the explicit snapshot.
    set_scene(client, headers, project["id"], scene["elements"])
    listed = client.get(f"/projects/{project['id']}/versions", headers=headers)
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()] == [version["id"]]
    # The listing never ships whole scenes — only headers.
    assert "scene" not in listed.json()[0]


def test_restore_loads_an_old_scene_and_snapshots_the_replaced_state(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    # v1: one element -> explicit snapshot; v2: two elements.
    set_scene(client, headers, project["id"], [{"id": "e1", "type": "rectangle"}])
    old = client.post(f"/projects/{project['id']}/versions", json={}, headers=headers).json()
    set_scene(client, headers, project["id"], [{"id": "e1"}, {"id": "e2"}])
    before_ids = {
        item["id"]
        for item in client.get(f"/projects/{project['id']}/versions", headers=headers).json()
    }

    response = client.post(
        f"/projects/{project['id']}/versions/{old['id']}/restore", json={}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["scene"] == {"elements": [{"id": "e1", "type": "rectangle"}]}

    # The replaced (two-element) state was snapshotted first, so the restore
    # is itself undoable: the history grew by exactly one entry.
    listing = client.get(f"/projects/{project['id']}/versions", headers=headers).json()
    after_ids = {item["id"] for item in listing}
    assert len(after_ids) == 3
    assert old["id"] in after_ids
    pre_restore_id = (after_ids - before_ids).pop()

    # Restoring that new snapshot brings the replaced scene back — an undo.
    undone = client.post(
        f"/projects/{project['id']}/versions/{pre_restore_id}/restore",
        json={},
        headers=headers,
    )
    assert undone.status_code == 200
    assert undone.json()["scene"] == {"elements": [{"id": "e1"}, {"id": "e2"}]}


def test_versions_are_owner_only_and_404_for_unknown_ids(client) -> None:
    owner = auth_headers(client, EMAIL)
    intruder = auth_headers(client, OTHER_EMAIL)
    project = create_project(client, owner)
    version = client.post(f"/projects/{project['id']}/versions", json={}, headers=owner).json()

    assert client.get(f"/projects/{project['id']}/versions", headers=intruder).status_code == 404
    assert (
        client.post(
            f"/projects/{project['id']}/versions/{version['id']}/restore",
            json={},
            headers=intruder,
        ).status_code
        == 404
    )
    # Unknown ids are 404 for the owner too.
    assert (
        client.post(
            f"/projects/{project['id']}/versions/nope/restore", json={}, headers=owner
        ).status_code
        == 404
    )
    # A version from another project can never be restored into this one.
    other = create_project(client, owner, name="Other")
    assert (
        client.post(
            f"/projects/{other['id']}/versions/{version['id']}/restore",
            json={},
            headers=owner,
        ).status_code
        == 404
    )


def test_scene_patch_auto_checkpoints_but_not_more_than_once_per_interval(
    client, monkeypatch
) -> None:
    """The scene a PATCH overwrites gets a checkpoint — but throttled, so
    autosave cannot flood the history."""
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    # First scene patch: no versions yet -> the empty scene is checkpointed.
    set_scene(client, headers, project["id"], [{"id": "e1"}])
    assert len(client.get(f"/projects/{project['id']}/versions", headers=headers).json()) == 1

    # Second patch inside the interval: no new checkpoint.
    set_scene(client, headers, project["id"], [{"id": "e2"}])
    assert len(client.get(f"/projects/{project['id']}/versions", headers=headers).json()) == 1

    # Widen the clock: now the previous scene deserves a checkpoint again.
    monkeypatch.setattr(projects_api, "VERSION_INTERVAL_MINUTES", 0)
    set_scene(client, headers, project["id"], [{"id": "e3"}])
    versions = client.get(f"/projects/{project['id']}/versions", headers=headers).json()
    assert len(versions) == 2

    # A name-only patch never checkpoints the scene.
    client.patch(f"/projects/{project['id']}", json={"name": "Renamed"}, headers=headers)
    assert len(client.get(f"/projects/{project['id']}/versions", headers=headers).json()) == 2


def test_an_old_checkpoint_allows_the_next_auto_checkpoint(client, engine) -> None:
    """Once the newest checkpoint is older than the interval, the next
    scene patch checkpoints again."""
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)
    set_scene(client, headers, project["id"], [{"id": "e1"}])  # checkpoints once
    assert len(client.get(f"/projects/{project['id']}/versions", headers=headers).json()) == 1

    # Age the existing checkpoint beyond the interval.
    stale = datetime.now(UTC) - timedelta(minutes=30)
    with engine.begin() as connection:
        connection.execute(
            update(ProjectVersion.__table__)
            .where(ProjectVersion.__table__.c.project_id == project["id"])
            .values(created_at=stale)
        )

    set_scene(client, headers, project["id"], [{"id": "e2"}])

    assert len(client.get(f"/projects/{project['id']}/versions", headers=headers).json()) == 2


def test_thumbnail_is_not_required_for_scene_patches(client) -> None:
    headers = auth_headers(client, EMAIL)
    project = create_project(client, headers)

    response = client.patch(
        f"/projects/{project['id']}", json={"scene": {"elements": []}}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["thumbnail"] is None
