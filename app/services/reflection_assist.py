"""Link-assist for reflections.

Given a reflection body, ask the model to suggest which NQS Quality
Areas, NQS Elements, EYLF outcomes, MTOP outcomes and VEYLDF outcomes
the educator could consider tagging it with. The user picks what to
keep; nothing is auto-applied.

Design notes
------------
We do NOT generate the reflection text. Critical reflection is the
Exceeding NQS theme for Standard 7.1, and assessors are trained to
spot AI-generated reflections. This service only reads what the
educator wrote and suggests tags.

Uses Gemini's native structured output (response_mime_type=json plus
response_schema) so the model returns a parseable payload rather than
prose with a JSON block inside it. The schema itself is the contract.

Deepen-assist and polish-assist are later milestones and are kept out
of this service to keep the ethical boundary of each clear.
"""
from __future__ import annotations

import json
import logging
import time
from typing import Literal

from google.genai import errors as genai_errors, types
from pydantic import BaseModel, ValidationError

from app.services.frameworks import (
    EYLF_OUTCOMES,
    MTOP_OUTCOMES,
    NQS_ELEMENTS,
    NQS_QUALITY_AREAS,
    REFLECTION_KINDS,
    VEYLDF_OUTCOMES,
)
from app.services.llm import MODEL_NAME, get_client

logger = logging.getLogger("nqs.reflection_assist")


SYSTEM = """You are helping an Australian early childhood educator tag their own reflection against the professional frameworks.

The ONE hard rule: you must NOT write, rephrase, expand or improve the reflection text. You only suggest tags.

Everything else is a judgement call:
- Err on the side of being helpful. A plausible tag is better than nothing when the educator has written something real.
- For each tag, give a one-sentence reason (under 20 words) that points at what in the reflection it matches.
- Up to 3 suggestions per framework is fine. One strong one is also fine.
- If the reflection really is just a short observation with no educator thinking yet, it's OK to return empty arrays - but prefer to surface even a loose link when something is there.
- The "critical" reflection kind is appropriate when the writer interrogates assumptions, their own practice, or whose perspective is missing. "Team" when it's clearly from a group. "Individual" otherwise.
"""


class _Suggestion(BaseModel):
    id: str
    label: str
    reason: str


class AssistResult(BaseModel):
    """Suggestions payload. `error` is set when the assist couldn't
    complete (model overloaded, bad JSON, etc.) so the UI can show a
    specific message instead of rendering an empty 'no suggestions'
    state."""
    suggested_kind: Literal["individual", "team", "critical"] | None = None
    nqs_quality_areas: list[_Suggestion] = []
    nqs_elements: list[_Suggestion] = []
    eylf_outcomes: list[_Suggestion] = []
    mtop_outcomes: list[_Suggestion] = []
    veyldf_outcomes: list[_Suggestion] = []
    error: str | None = None


def _options(items: list[dict]) -> str:
    return "\n".join(f"- {item['id']}: {item['label']}" for item in items)


def _build_prompt(body: str, title: str | None) -> str:
    return (
        "Reflection title: " + (title or "(no title)") + "\n\n"
        "Reflection body:\n\"\"\"\n" + body.strip() + "\n\"\"\"\n\n"
        "Pick tags from these options:\n\n"
        "NQS Quality Areas:\n" + _options(NQS_QUALITY_AREAS) + "\n\n"
        "NQS Elements (most specific wins):\n" + _options(NQS_ELEMENTS) + "\n\n"
        "EYLF v2.0 Outcomes:\n" + _options(EYLF_OUTCOMES) + "\n\n"
        "MTOP v2.0 Outcomes (only if the setting is school age care, 6-12):\n" + _options(MTOP_OUTCOMES) + "\n\n"
        "VEYLDF Outcomes (only if the setting is Victoria):\n" + _options(VEYLDF_OUTCOMES) + "\n\n"
        "Reflection kinds:\n" + _options(REFLECTION_KINDS) + "\n\n"
        "Return a JSON object with this exact shape (every key present; arrays empty if nothing fits):\n"
        "{\n"
        '  "suggested_kind": "individual" | "team" | "critical" | null,\n'
        '  "nqs_quality_areas": [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}, ...],\n'
        '  "nqs_elements":      [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}, ...],\n'
        '  "eylf_outcomes":     [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}, ...],\n'
        '  "mtop_outcomes":     [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}, ...],\n'
        '  "veyldf_outcomes":   [{"id": "<id>", "label": "<label>", "reason": "<one sentence>"}, ...]\n'
        "}\n"
        "The `id` field must be one of the ids listed above for that framework. "
        "Return the JSON object only; no prose before or after it."
    )


_RETRY_CODES = (429, 500, 502, 503, 504)
_MAX_ATTEMPTS = 3
_BACKOFF_SECONDS = (0.6, 1.5, 3.5)


def _call_structured(prompt: str) -> str:
    """Direct Gemini call asking for JSON output.

    Uses response_mime_type="application/json" without a response_schema:
    the SDK's schema grammar is picky about enums and nullable fields,
    and passing a plain dict silently errors. The mime type alone is
    enough to coax clean JSON out of the model when the prompt describes
    the shape, and _parse handles the rare stray markdown fence.

    Retries 429/500/502/503/504 with short exponential backoff: Gemini's
    free tier 503s intermittently under load, and the whole request is
    idempotent, so retrying is safe.
    """
    last_error: Exception | None = None
    for attempt in range(_MAX_ATTEMPTS):
        try:
            response = get_client().models.generate_content(
                model=MODEL_NAME,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM,
                    max_output_tokens=1400,
                    response_mime_type="application/json",
                ),
            )
            return response.text or "{}"
        except genai_errors.APIError as err:
            last_error = err
            code = getattr(err, "code", None) or getattr(err, "status_code", None)
            if code not in _RETRY_CODES or attempt == _MAX_ATTEMPTS - 1:
                raise
            logger.warning(
                "assist retry %d/%d after %s %s",
                attempt + 1,
                _MAX_ATTEMPTS - 1,
                code,
                getattr(err, "message", str(err))[:120],
            )
            time.sleep(_BACKOFF_SECONDS[attempt])
    # Unreachable, but keeps type checkers happy.
    raise last_error if last_error else RuntimeError("assist call failed with no error")


def _parse(raw: str) -> AssistResult:
    """Parse the structured-output JSON. On any failure, return empty
    result so the client UI can render 'no suggestions' cleanly rather
    than an error banner."""
    text = (raw or "").strip()
    if not text:
        logger.warning("assist returned empty text")
        return AssistResult()
    # Still handle stray fences on the off chance the model wraps them.
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    try:
        data = json.loads(text)
    except json.JSONDecodeError as err:
        logger.warning("assist response was not JSON: %s. raw: %r", err, text[:500])
        return AssistResult()
    try:
        return AssistResult.model_validate(data)
    except ValidationError as err:
        logger.warning("assist response failed validation: %s", err)
        return AssistResult()


def suggest(body: str, title: str | None = None) -> AssistResult:
    """Main entry point. Returns a validated AssistResult; on transient
    errors the result carries an `error` string so the UI can show
    'model is busy, try again' rather than 'no suggestions'."""
    if not body or len(body.strip()) < 20:
        return AssistResult()
    prompt = _build_prompt(body, title)
    try:
        raw = _call_structured(prompt)
    except genai_errors.APIError as err:
        code = getattr(err, "code", None) or getattr(err, "status_code", None)
        logger.warning("assist LLM API error after retries: %s %s", code, err)
        if code in _RETRY_CODES:
            return AssistResult(
                error="The model is busy right now. Please try again in a moment."
            )
        return AssistResult(error="Could not reach the model. Please try again.")
    except Exception as err:
        logger.exception("assist LLM call failed: %s", err)
        return AssistResult(error="Something went wrong. Please try again.")
    result = _parse(raw)
    logger.info(
        "assist produced qa=%d el=%d eylf=%d mtop=%d veyldf=%d kind=%s",
        len(result.nqs_quality_areas),
        len(result.nqs_elements),
        len(result.eylf_outcomes),
        len(result.mtop_outcomes),
        len(result.veyldf_outcomes),
        result.suggested_kind,
    )
    return result
