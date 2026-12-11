"""Unit tests for the AI service wrapper (Phase 6.1) — mocked client only."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.core.config import settings
from app.services import ai


class FakeMessages:
    """Stands in for ``client.messages`` and records the call."""

    def __init__(self, text: str) -> None:
        self.text = text
        self.calls: list[dict[str, object]] = []

    def create(self, **kwargs: object) -> SimpleNamespace:
        self.calls.append(kwargs)
        blocks = [SimpleNamespace(type="text", text=self.text)]
        return SimpleNamespace(content=blocks)


class FakeClient:
    """A client whose ``messages.create`` returns a canned response."""

    def __init__(self, text: str) -> None:
        self.messages = FakeMessages(text)


def test_returns_plain_dsl_source() -> None:
    client = FakeClient("client > api > db\n")
    source = ai.generate_source("a client calls the api", client=client)

    assert source == "client > api > db"
    call = client.messages.calls[0]
    assert call["model"] == settings.anthropic_model
    assert call["system"] == ai.SYSTEM_PROMPT
    assert call["messages"] == [{"role": "user", "content": "a client calls the api"}]
    assert call["max_tokens"] == ai.MAX_TOKENS


def test_strips_a_markdown_fence_if_the_model_emits_one() -> None:
    client = FakeClient("```dsl\nnode api  API Gateway\n```")
    assert ai.generate_source("an api", client=client) == "node api  API Gateway"


def test_empty_response_raises() -> None:
    client = FakeClient("   \n  ")
    with pytest.raises(ai.AiResponseError):
        ai.generate_source("anything", client=client)


def test_missing_key_raises_before_any_request(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "anthropic_api_key", None)
    with pytest.raises(ai.AiNotConfigured):
        ai.generate_source("anything")


def test_explicit_model_overrides_the_setting() -> None:
    client = FakeClient("node a")
    ai.generate_source("x", client=client, model="claude-haiku-5-5")
    assert client.messages.calls[0]["model"] == "claude-haiku-5-5"


def test_system_prompt_is_dsl_only() -> None:
    """The prompt demands source text and teaches the real grammar."""
    prompt = ai.SYSTEM_PROMPT
    assert "```" not in prompt, "the prompt must not teach markdown fences"
    # JSON is explicitly forbidden, never requested.
    assert "no json" in prompt.lower()
    for keyword in ("node", "edge", "group", "in ", "style", "chain"):
        assert keyword in prompt
    # Key names come straight from docs/DIAGRAM_SPEC.md (drift guard).
    for key in ("shape", "icon", "fill", "stroke", "pattern", "bidirectional", "padding"):
        assert key in prompt
    # Layout stays automatic: "coordinates" appears exactly once — banned.
    assert prompt.lower().count("coordinate") == 1
    assert "never emit coordinates" in prompt.lower()
