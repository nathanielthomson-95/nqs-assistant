"""Gemini client, structured answers, streaming, and query rewriting.

Every provider-specific call is in this file by design, so swapping to a
paid provider or a different model is a one-file change. The structured
output path is the primary one; the streaming path assembles the same
object incrementally for the UI.
"""
from __future__ import annotations

import json
import logging
import time
from functools import lru_cache
from typing import Iterator

from google import genai
from google.genai import types
from pydantic import ValidationError

from app.config import settings
from app.schemas import Citation, ComplianceAnswer, Confidence
from app.services.prompts import load

logger = logging.getLogger("nqs")

MODEL_NAME = "gemini-3.1-flash-lite"
GENERATE_MAX_TOKENS = 800
REWRITE_MAX_TOKENS = 100


@lru_cache
def get_client() -> genai.Client:
    """One client, lazily built, so importing the app never needs a key."""
    return genai.Client(api_key=settings.gemini_api_key)


def _call_model(prompt: str, system: str, max_tokens: int = GENERATE_MAX_TOKENS) -> str:
    """Non-streaming call. Returns raw text, logs latency and token counts."""
    started = time.perf_counter()
    response = get_client().models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system,
            max_output_tokens=max_tokens,
        ),
    )
    elapsed = time.perf_counter() - started
    usage = response.usage_metadata
    logger.info(
        "call latency=%.2fs in_tokens=%s out_tokens=%s",
        elapsed,
        usage.prompt_token_count,
        usage.candidates_token_count,
    )
    return response.text


_STREAM_RETRY_CODES = (429, 500, 502, 503, 504)
_STREAM_MAX_ATTEMPTS = 3


def _call_model_streaming(
    prompt: str,
    system: str,
    max_tokens: int = GENERATE_MAX_TOKENS,
) -> Iterator[str]:
    """Yield text chunks as the model produces them.

    The Gemini SDK returns an iterator of partial responses; the frontend
    reads these as SSE events. Streaming does not give us partial JSON we
    can validate, so the caller still assembles the full string and parses
    it at the end for the final ComplianceAnswer.

    Retry policy: Gemini's free tier returns 503 "high demand" transiently.
    We retry only the start of the stream, so a 503 before the first token
    does not fail the request. Once the first chunk arrives we're
    committed; a mid-stream failure propagates so the caller can fall
    back to the non-streaming path rather than duplicate emitted text.
    """
    from google.genai import errors

    last_error: Exception | None = None
    for attempt in range(_STREAM_MAX_ATTEMPTS):
        try:
            stream = get_client().models.generate_content_stream(
                model=MODEL_NAME,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system,
                    max_output_tokens=max_tokens,
                ),
            )
            iterator = iter(stream)
            try:
                first = next(iterator)
            except StopIteration:
                return
            if first.text:
                yield first.text
            for chunk in iterator:
                if chunk.text:
                    yield chunk.text
            return
        except (errors.ServerError, errors.ClientError) as exc:
            code = getattr(exc, "code", None)
            if code not in _STREAM_RETRY_CODES or attempt == _STREAM_MAX_ATTEMPTS - 1:
                raise
            last_error = exc
            wait = 2 * (attempt + 1)
            logger.warning(
                "stream start failed (code=%s), retrying in %ds",
                code, wait,
            )
            time.sleep(wait)
    if last_error:
        raise last_error


def _build_prompt(question: str, context: str) -> str:
    """The user-side prompt. Context before question is the shape the model
    was tuned on in testing, and it keeps the question visible after the
    chunks rather than buried above them."""
    if context:
        return f"Context:\n{context}\n\nQuestion: {question}"
    return question


def _strip_fences(text: str) -> str:
    """Models wrap JSON in ``` fences regardless of instructions. Peel them
    so json.loads sees the object, not the fence."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned
        cleaned = cleaned.rsplit("```", 1)[0]
    return cleaned.strip()


def _parse_answer_json(raw: str, retrieved: list[Citation]) -> ComplianceAnswer:
    """Turn the model's JSON string into a validated ComplianceAnswer.

    The model emits citations as references only ("Regulation 123"); we
    re-attach the matching retrieved text and similarity so the UI gets a
    rich Citation rather than a bare string.
    """
    data = json.loads(_strip_fences(raw))

    cited_refs: list[str] = data.get("clauses", [])
    citations: list[Citation] = []
    by_ref = {c.reference: c for c in retrieved}

    for ref in cited_refs:
        if ref in by_ref:
            citations.append(by_ref[ref])
            continue
        # Fuzzy match: the model may cite "Regulation 123" when retrieval
        # returned "Regulation 123, page 134". Prefer the most similar.
        candidates = [c for c in retrieved if ref in c.reference]
        if candidates:
            best = max(candidates, key=lambda c: c.similarity)
            citations.append(best)
        else:
            # Model cited something not in the retrieved set: keep as a
            # similarity-zero citation so the UI can flag it.
            citations.append(Citation(reference=ref, content="", similarity=0.0))

    return ComplianceAnswer(
        headline=data.get("headline", "").strip() or data.get("answer", "").strip()[:120],
        answer=data["answer"],
        confidence=data.get("confidence", "medium"),
        citations=citations,
        caveat=data.get("caveat") or None,
    )


def structured_answer(
    question: str,
    context: str = "",
    retrieved: list[Citation] | None = None,
    attempts: int = 2,
) -> ComplianceAnswer:
    """Ask the model, validate, return a ComplianceAnswer.

    attempts: how many times to parse a response before giving up. The model
    sends malformed JSON roughly once in fifty; a second try almost always
    fixes it.
    """
    retrieved = retrieved or []
    prompt = _build_prompt(question, context)
    system = load("system") + "\n\n" + load("answer_json")

    last_error: Exception | None = None
    for attempt in range(attempts):
        raw = _call_model(prompt, system)
        try:
            return _parse_answer_json(raw, retrieved)
        except (json.JSONDecodeError, KeyError, ValidationError) as exc:
            last_error = exc
            logger.warning("structured output invalid on attempt %d: %s", attempt + 1, exc)

    raise ValueError(f"Model did not return valid JSON after {attempts} attempts") from last_error


def streaming_answer(
    question: str,
    context: str = "",
) -> Iterator[str]:
    """Yield raw text chunks for the SSE streaming endpoint.

    The caller is responsible for assembling the chunks, stripping fences,
    parsing JSON, and attaching the retrieved citations.
    """
    prompt = _build_prompt(question, context)
    system = load("system") + "\n\n" + load("answer_json")
    yield from _call_model_streaming(prompt, system)


def rewrite_query(question: str) -> str:
    """Expand a terse question into retrieval-friendly search terms.

    Cheap call, cached by question text in the router layer. Helps on
    questions that use plain language where the regulations use jargon
    (e.g. "do I need to tell someone if a child gets hurt" -> notification,
    serious incident, regulatory authority).
    """
    rewrite_prompt = load("query_rewrite")
    expanded = _call_model(question, rewrite_prompt, max_tokens=REWRITE_MAX_TOKENS)
    cleaned = expanded.strip().replace("\n", " ")
    logger.info("rewrote query: %r -> %r", question[:50], cleaned[:80])
    return cleaned
