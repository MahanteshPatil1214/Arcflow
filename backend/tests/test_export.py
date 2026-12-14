"""Server-side PDF export (Phase 8.3): the canvas scene is wrapped in a PDF."""

PASSWORD = "correct-horse"

# A valid 1x1 red PNG, as a data URL.
TINY_PNG = (
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ"
    "AAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)


def register(client, email: str) -> dict[str, str]:
    response = client.post(
        "/auth/register", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 201
    token = client.post(
        "/auth/login", json={"email": email, "password": PASSWORD}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def create_project(client, headers: dict[str, str]) -> str:
    response = client.post("/projects", json={"name": "Export me"}, headers=headers)
    assert response.status_code == 201
    return response.json()["id"]


def test_export_pdf_returns_a_pdf(client) -> None:
    headers = register(client, "export@example.com")
    project_id = create_project(client, headers)

    response = client.post(
        f"/projects/{project_id}/export/pdf",
        json={"png": TINY_PNG, "width": 100, "height": 100},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")
    assert 'attachment; filename="Export me.pdf"' in response.headers["content-disposition"]


def test_export_pdf_requires_access(client) -> None:
    headers = register(client, "owner@example.com")
    project_id = create_project(client, headers)

    # No credentials at all.
    response = client.post(
        f"/projects/{project_id}/export/pdf",
        json={"png": TINY_PNG, "width": 100, "height": 100},
    )
    assert response.status_code == 404

    # Unknown project.
    response = client.post(
        "/projects/no-such-project/export/pdf",
        json={"png": TINY_PNG, "width": 100, "height": 100},
        headers=headers,
    )
    assert response.status_code == 404


def test_export_pdf_rejects_bad_image(client) -> None:
    headers = register(client, "export@example.com")
    project_id = create_project(client, headers)

    response = client.post(
        f"/projects/{project_id}/export/pdf",
        json={"png": "data:image/png;base64,not-valid", "width": 100, "height": 100},
        headers=headers,
    )
    assert response.status_code == 400


def test_export_pdf_rejects_invalid_dimensions(client) -> None:
    headers = register(client, "export@example.com")
    project_id = create_project(client, headers)

    response = client.post(
        f"/projects/{project_id}/export/pdf",
        json={"png": TINY_PNG, "width": 0, "height": 100},
        headers=headers,
    )
    assert response.status_code == 422
