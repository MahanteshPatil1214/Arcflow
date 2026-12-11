"""LLM wrapper for AI diagram generation (Phase 6).

A thin, testable layer over the Anthropic SDK: the key comes from the
environment (``ANTHROPIC_API_KEY``), the system prompt is the DSL-only
contract derived from ``docs/DIAGRAM_SPEC.md``, and the response is
normalised to bare DSL source. The client is injectable, so unit tests
run against a mock with no network access.
"""

from __future__ import annotations

from typing import Any

import anthropic

from app.core.config import settings

# One diagram per request never needs more than this.
MAX_TOKENS = 2048

# The DSL-only system prompt: what the model may output (source text, never
# prose or fences) and the language it must speak. Kept in sync with
# docs/DIAGRAM_SPEC.md — spec.test-style guards live in the unit tests.
SYSTEM_PROMPT = """\
You convert a description into Arcflow Diagram DSL source for a whiteboard app.

Output rules (strict):
- Output ONLY DSL source text: no markdown fences, no JSON, no prose, no
  explanation before or after, no preamble.
- One statement per line; blank lines and `//` comments are allowed.
- Never emit coordinates, pixel sizes or layout instructions: positions are
  computed by a deterministic auto-layout pass.

Statements:
  node    <id>  [label]  [key: value ...]
  edge    <from>  ->  <to>  [label]  [key: value ...]
  <a> > <b> > <c>                 // chain shorthand; `<` reads it reversed
  group   <id>  [label]  [key: value ...]
  in      <node-id>  <group-id>
  style   <name>  [key: value ...]

Rules:
- ids match [A-Za-z_][A-Za-z0-9_/-]* and are unique document-wide; nodes and
  groups share one namespace. Use short lower_snake_case ids.
- A bare label runs until the first `key:` token; quote labels that contain
  punctuation (double quotes, `\\"` escapes a quote).
- node keys: label, shape (rect|ellipse|diamond|cylinder), icon, fill, stroke,
  width, height, group, style.
- edge keys: label, pattern (solid|dashed|dotted), stroke, bidirectional
  (true|false), style.
- group keys: label, fill, stroke, padding, style.
- style keys: shape, icon, fill, stroke, width, height, pattern.
- Colors are #RGB, #RRGGBB or #RRGGBBAA; booleans are lower-case true/false.
- Every edge endpoint must be a declared node; chains auto-declare as they
  go. Nest nodes with the `group:` key (preferred) or an `in` statement
  whose two ids already exist.
- `icon` takes a catalog id only: flowchart/*, uml/*, er/*, aws/*, azure/*,
  gcp/*, k8s/*, docker/*, basics/*. Otherwise use `shape` and skip `icon`.
- Declare a `style` before referencing it. Label edges when the
  relationship needs wording; keep diagrams small and readable.

Example
  user: a client calls the api, which reads from postgres
  answer:
    client > api > db
    node db  label: "PostgreSQL"  shape: cylinder
"""


class AiNotConfigured(RuntimeError):
    """``ANTHROPIC_API_KEY`` is unset — AI generation is disabled."""


class AiResponseError(RuntimeError):
    """The model returned no usable text."""


def _default_client() -> anthropic.Anthropic:
    """Build the SDK client from settings, or refuse when no key exists."""
    api_key = settings.anthropic_api_key
    if not api_key:
        raise AiNotConfigured("ANTHROPIC_API_KEY is not set")
    return anthropic.Anthropic(api_key=api_key)


def _extract_text(response: Any) -> str:
    """Join the text blocks of a Messages API response."""
    parts = [
        block.text
        for block in getattr(response, "content", [])
        if getattr(block, "type", None) == "text" and getattr(block, "text", None)
    ]
    return "".join(parts).strip()


def _strip_fences(text: str) -> str:
    """Drop a wrapping ``` fence if the model emitted one anyway."""
    lines = text.strip().splitlines()
    if lines and lines[0].strip().startswith("```"):
        lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
    return "\n".join(lines).strip()


def generate_source(
    prompt: str,
    *,
    client: Any | None = None,
    model: str | None = None,
) -> str:
    """Return Arcflow DSL source for ``prompt`` from the Anthropic API.

    ``client`` and ``model`` exist for tests; production uses the SDK
    client built from ``ANTHROPIC_API_KEY`` and ``ANTHROPIC_MODEL``.
    Raises :class:`AiNotConfigured` when no key is set and
    :class:`AiResponseError` when the model produces nothing usable.
    """
    active_client = client if client is not None else _default_client()
    active_model = model or settings.anthropic_model
    response = active_client.messages.create(
        model=active_model,
        max_tokens=MAX_TOKENS,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": prompt}],
    )
    source = _strip_fences(_extract_text(response))
    if not source:
        raise AiResponseError("the model returned no text")
    return source
