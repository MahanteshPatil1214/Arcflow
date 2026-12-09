"""`POST /diagrams/generate`: validated AI output, retries and failure modes."""

from __future__ import annotations

import anthropic
import pytest

from app.api.diagrams import MAX_ATTEMPTS
from app.schemas.diagram import PROMPT_MAX_LENGTH
from app.services import ai

PASSWORD = "correct-horse"
EMAIL = "generator@example.com"
PROMPT = "a client calls the api, which reads from postgres"


def auth_headers(client) -> dict[str, str]:
    response = client.post("/auth/register", json={"email": EMAIL, "password": PASSWORD})
    assert response.status_code == 201
    token = client.post("/auth/login", json={"email": EMAIL, "password": PASSWORD}).json()[
        "access_token"
    ]
    return {"Authorization": f"Bearer {token}"}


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
