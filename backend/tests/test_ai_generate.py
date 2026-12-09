"""`POST /diagrams/generate`: validated AI output, retries, limits, failures."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import anthropic
import pytest
from sqlalchemy import select

from app.api.diagrams import MAX_ATTEMPTS
from app.core.config import settings
from app.models.ai_usage import AiUsage
from app.schemas.diagram import PROMPT_MAX_LENGTH
from app.services import ai

PASSWORD = "correct-horse"
EMAIL = "generator@example.com"
PROMPT = "a client calls the api, which reads from postgres"


def auth_headers(client, email: str = EMAIL) -> dict[str, str]:
    response = client.post("/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201
    token = client.post("/auth/login", json={"email": email, "password": PASSWORD}).json()[
        "access_token"
    ]
    return {"Authorization": f"Bearer {token}"}


def generate(client, headers: dict[str, str], prompt: str = PROMPT):
    """One generate call with the standard payload."""
    return client.post("/diagrams/generate", json={"prompt": prompt}, headers=headers)


def current_user_id(client, headers: dict[str, str]) -> str:
    return client.get("/auth/me", headers=headers).json()["id"]


def usage_count(session, user_id: str) -> int:
    return len(session.scalars(select(AiUsage).where(AiUsage.user_id == user_id)).all())


def test_generate_returns_source_and_elements(client, monkeypatch: pytest.MonkeyPatch) -> None:
    headers = auth_headers(client)
    monkeypatch.setattr(ai, "generate_source", lambda prompt: "client > api > db")

    response = client.post(
        "/diagrams/generate", json={"prompt": PROMPT}, headers=headers
    )

    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "client > api > db"
    assert [element["kind"] for element in body["elements"]] == [
        "node",
        "node",
        "node",
        "edge",
        "edge",
    ]


def test_generate_requires_authentication(client) -> None:
    response = client.post("/diagrams/generate", json={"prompt": PROMPT})
    assert response.status_code == 401


def test_generate_retries_with_the_parse_error_as_feedback(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    headers = auth_headers(client)
    prompts: list[str] = []
    replies = iter(["node a\nedge a -> gone", "a > b"])

    def fake(prompt: str) -> str:
        prompts.append(prompt)
        return next(replies)

    monkeypatch.setattr(ai, "generate_source", fake)

    response = client.post("/diagrams/generate", json={"prompt": PROMPT}, headers=headers)

    assert response.status_code == 200
    assert response.json()["source"] == "a > b"
    assert len(prompts) == 2
    assert prompts[0] == PROMPT
    # The retry repeats the original ask plus the diagnostic to fix.
    assert prompts[1].startswith(PROMPT)
    assert "failed to parse" in prompts[1]
    assert "unknown node `gone`" in prompts[1]


def test_generate_fails_after_max_attempts(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    headers = auth_headers(client)
    calls: list[str] = []

    def fake(prompt: str) -> str:
        calls.append(prompt)
        return "node a\nedge a -> gone"

    monkeypatch.setattr(ai, "generate_source", fake)

    response = client.post("/diagrams/generate", json={"prompt": PROMPT}, headers=headers)

    assert response.status_code == 502
    body = response.json()
    assert "valid diagram source" in body["detail"]
    (error,) = body["errors"]
    assert error["code"] == "E_UNKNOWN"
    assert error["line"] == 2
    assert len(calls) == MAX_ATTEMPTS


def test_generate_unconfigured_answers_503(client, monkeypatch: pytest.MonkeyPatch) -> None:
    headers = auth_headers(client)

    def fake(prompt: str) -> str:
        raise ai.AiNotConfigured("ANTHROPIC_API_KEY is not set")

    monkeypatch.setattr(ai, "generate_source", fake)

    response = client.post("/diagrams/generate", json={"prompt": PROMPT}, headers=headers)

    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


def test_generate_provider_failure_answers_502(client, monkeypatch: pytest.MonkeyPatch) -> None:
    headers = auth_headers(client)

    def fake(prompt: str) -> str:
        raise anthropic.AnthropicError("provider down")

    monkeypatch.setattr(ai, "generate_source", fake)

    response = client.post("/diagrams/generate", json={"prompt": PROMPT}, headers=headers)

    assert response.status_code == 502
    assert response.json() == {"detail": "the AI provider request failed", "errors": []}


def test_generate_blank_prompt_is_rejected(client) -> None:
    headers = auth_headers(client)

    response = client.post("/diagrams/generate", json={"prompt": "   "}, headers=headers)

    assert response.status_code == 422


def test_generate_overlong_prompt_is_rejected(client) -> None:
    headers = auth_headers(client)

    response = client.post(
        "/diagrams/generate",
        json={"prompt": "x" * (PROMPT_MAX_LENGTH + 1)},
        headers=headers,
    )

    assert response.status_code == 422


def test_rate_limit_answers_429_after_the_burst(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "ai_rate_limit", 2)
    monkeypatch.setattr(ai, "generate_source", lambda prompt: "a > b")
    headers = auth_headers(client)

    assert generate(client, headers).status_code == 200
    assert generate(client, headers).status_code == 200

    limited = generate(client, headers)

    assert limited.status_code == 429
    assert "rate limit" in limited.json()["detail"]
    assert int(limited.headers["Retry-After"]) >= 1


def test_daily_quota_answers_429(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_daily_quota", 1)
    monkeypatch.setattr(ai, "generate_source", lambda prompt: "a > b")
    headers = auth_headers(client)

    assert generate(client, headers).status_code == 200

    limited = generate(client, headers)

    assert limited.status_code == 429
    assert "quota" in limited.json()["detail"]
    assert int(limited.headers["Retry-After"]) >= 1


def test_limits_are_counted_per_user(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_rate_limit", 1)
    monkeypatch.setattr(ai, "generate_source", lambda prompt: "a > b")
    alice = auth_headers(client, "alice@example.com")
    bob = auth_headers(client, "bob@example.com")

    assert generate(client, alice).status_code == 200
    assert generate(client, alice).status_code == 429  # Alice is over her burst
    assert generate(client, bob).status_code == 200  # Bob has his own budget


def test_rows_outside_the_window_do_not_count(
    client, session, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "ai_rate_limit", 1)
    monkeypatch.setattr(ai, "generate_source", lambda prompt: "a > b")
    headers = auth_headers(client)
    user_id = current_user_id(client, headers)

    # A request from two minutes ago is outside the sliding window.
    session.add(AiUsage(user_id=user_id, created_at=datetime.now(UTC) - timedelta(minutes=2)))
    session.commit()

    assert generate(client, headers).status_code == 200  # only the stale row exists
    assert generate(client, headers).status_code == 429  # now the fresh row counts


def test_usage_counts_success_and_failure_but_not_unconfigured(
    client, session, monkeypatch: pytest.MonkeyPatch
) -> None:
    headers = auth_headers(client)
    user_id = current_user_id(client, headers)

    monkeypatch.setattr(ai, "generate_source", lambda prompt: "a > b")
    assert generate(client, headers).status_code == 200
    assert usage_count(session, user_id) == 1

    # Invalid output that exhausts the retries still spent model calls.
    monkeypatch.setattr(ai, "generate_source", lambda prompt: "node a\nedge a -> gone")
    assert generate(client, headers).status_code == 502
    assert usage_count(session, user_id) == 2

    # An unconfigured deployment never reaches the model: nothing counts.
    def unconfigured(prompt: str) -> str:
        raise ai.AiNotConfigured("ANTHROPIC_API_KEY is not set")

    monkeypatch.setattr(ai, "generate_source", unconfigured)
    assert generate(client, headers).status_code == 503
    assert usage_count(session, user_id) == 2
