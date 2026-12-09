"""Link-assist for reflections.

Given a draft reflection body, ask the model to suggest which NQS
Quality Areas, NQS Elements, EYLF outcomes, MTOP outcomes and VEYLDF
outcomes are touched, with a one-line reason each. The user picks what
to keep; nothing is auto-applied.

Design notes
------------
We do NOT generate the reflection text. Critical reflection is the
Exceeding NQS theme for Standard 7.1, and assessors are trained to
spot AI-generated reflections. This service only reads what the
educator wrote and suggests tags.

Deepen-assist and polish-assist live in later milestones and are
deliberately kept out of this service to keep the ethics of each
boundary clear.

The prompt is biased toward precision over recall: only tag items
the reflection actually touches. One strong tag beats five vague ones.
"""
from __future__ import annotations

import json
import logging
from typing import Literal

from pydantic import BaseModel, ValidationError

from app.services.frameworks import (
    EYLF_OUTCOMES,
    MTOP_OUTCOMES,
    NQS_ELEMENTS,
    NQS_QUALITY_AREAS,
    REFLECTION_KINDS,
    VEYLDF_OUTCOMES,
)
from app.services.llm import _call_model

logger = logging.getLogger("nqs.reflection_assist")


SYSTEM = """You are helping an Australian early childhood educator tag their own reflection.

Your job is to read the reflection and identify which frameworks it touches, so the educator can accept or reject your suggestions. You do NOT write, expand, rephrase or improve the reflection.

Rules:
- Only suggest tags the reflection ACTUALLY touches. A vague suggestion is worse than no suggestion.
- Prefer one strong, specific tag over several loose ones.
- Keep each `reason` to a single short sentence (under 20 words), quoting or paraphrasing the trigger from the reflection.
- If the reflection is too short or thin to tag, return empty arrays. Never guess.
- Return ONLY valid JSON matching the schema the user describes. No prose, no code fences, no preamble.
"""


class _Suggestion(BaseModel):
    id: str
    label: str
    reason: str


class AssistResult(BaseModel):
    suggested_kind: Literal["individual", "team", "critical"] | None = None
    nqs_quality_areas: list[_Suggestion] = []
    nqs_elements: list[_Suggestion] = []
    eylf_outcomes: list[_Suggestion] = []
    mtop_outcomes: list[_Suggestion] = []
    veyldf_outcomes: list[_Suggestion] = []


def _options(items: list[dict], cap: int | None = None) -> str:
    """Render a framework's items as a compact numbered list for the prompt."""
    chosen = items[:cap] if cap else items
    return "\n".join(f"- {item['id']}: {item['label']}" for item in chosen)


def _build_prompt(body: str, title: str | None) -> str:
    return (
        "Reflection title: " + (title or "(no title)") + "\n\n"
        "Reflection body:\n\"\"\"\n" + body.strip() + "\n\"\"\"\n\n"
        "Choose from these options:\n\n"
        "NQS Quality Areas:\n" + _options(NQS_QUALITY_AREAS) + "\n\n"
        "NQS Elements (most specific wins):\n" + _options(NQS_ELEMENTS) + "\n\n"
        "EYLF v2.0 Outcomes:\n" + _options(EYLF_OUTCOMES) + "\n\n"
        "MTOP v2.0 Outcomes (only if the setting is school age care):\n" + _options(MTOP_OUTCOMES) + "\n\n"
        "VEYLDF Outcomes (only if the setting is Victoria):\n" + _options(VEYLDF_OUTCOMES) + "\n\n"
        "Reflection kinds:\n" + _options(REFLECTION_KINDS) + "\n\n"
        "Return a JSON object with these keys. Every array is OPTIONAL; omit by returning [].\n"
        "{\n"
        '  "suggested_kind": "individual" | "team" | "critical" | null,\n'
        '  "nqs_quality_areas": [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}],\n'
        '  "nqs_elements": [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}],\n'
        '  "eylf_outcomes": [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}],\n'
        '  "mtop_outcomes": [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}],\n'
        '  "veyldf_outcomes": [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}]\n'
        "}\n"
    )


def _parse(raw: str) -> AssistResult:
    """Strip common wrappers and parse. On failure, return empty result."""
    text = raw.strip()
    # Some models still wrap JSON in markdown fences despite instructions.
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    text = text.strip()
    try:
        data = json.loads(text)
    except json.JSONDecodeError as err:
        logger.warning("assist response was not JSON: %s", err)
        return AssistResult()
    try:
        return AssistResult.model_validate(data)
    except ValidationError as err:
        logger.warning("assist response failed validation: %s", err)
        return AssistResult()


def suggest(body: str, title: str | None = None) -> AssistResult:
    """Main entry point. Returns a validated AssistResult; on any error
    returns an empty result so the client UI can render 'no suggestions'
    cleanly rather than an error banner."""
    if not body or len(body.strip()) < 20:
        return AssistResult()
    prompt = _build_prompt(body, title)
    try:
        raw = _call_model(prompt, system=SYSTEM, max_tokens=800)
    except Exception as err:
        logger.exception("assist LLM call failed: %s", err)
        return AssistResult()
    return _parse(raw)
