"""CORS: the configured browser origins may call the API."""

from app.core.config import settings


def test_configured_origin_is_allowed(client) -> None:
    origin = settings.cors_origins[0]

    response = client.get("/health", headers={"Origin": origin})

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin


def test_preflight_for_a_bearer_request(client) -> None:
    origin = settings.cors_origins[0]

    response = client.options(
        "/auth/login",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    # The browser needs both confirmed before it sends the real request.
    allowed = response.headers["access-control-allow-headers"].lower()
    assert "authorization" in allowed
    assert "content-type" in allowed


def test_unknown_origin_is_not_allowed(client) -> None:
    response = client.get("/health", headers={"Origin": "https://evil.example"})

    assert "access-control-allow-origin" not in response.headers
