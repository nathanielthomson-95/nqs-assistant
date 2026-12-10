"""Pattern-surfacing assist for QIP goals.

Reads the author's reflections over a recency window, asks Gemini to
surface credible patterns, and returns candidate QIP goals with
specific, auditable reasons.

Hard constraints the service enforces (never trusts the model alone):

1. Every returned suggestion cites at least 3 real reflection IDs from
   the window. Suggestions citing fewer are filtered out.
2. Every reason carries a verbatim-looking short quote with a real
   reflection id and date, so the educator can open the source.
3. Suggestions whose fingerprint is already in qip_dismissed_suggestions
   for this author are suppressed.
4. At most 5 suggestions returned per scan.

The assist proposes titles and reasons. It never writes the goal
statement, strategies, or success measures. Those remain the educator's
own words, because a QIP that reads as AI-generated prose can be
penalised at A&R.
"""
from __future__ import annotations

import hashlib
import json
import logging
import time
from dataclasses import dataclass
from datetime import date, timedelta

from google import genai
from google.genai import errors, types
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import QipDismissedSuggestion, QipGoal, Reflection
from app.schemas import (
    CoverageGap,
    QipDismissSuggestion,
    QipKind,
    QipQualityArea,
    QipSuggestion,
    QipSuggestionReason,
    QipSuggestRequest,
    QipSuggestResponse,
    SuggestionFrameworkTags,
)

logger = logging.getLogger("nqs")

MODEL_NAME = "gemini-3.1-flash-lite"
SUGGEST_MAX_TOKENS = 1600
MIN_REFLECTIONS_FOR_SCAN = 3
MIN_CITATIONS_PER_SUGGESTION = 3
MAX_SUGGESTIONS_RETURNED = 5
MAX_REFLECTIONS_IN_CONTEXT = 50
# Jaccard overlap threshold above which a proposed suggestion is treated as
# already addressed by an existing goal. 0.6 is forgiving enough to catch
# "same cluster with one reflection different" while letting genuinely
# different clusters through.
EXISTING_GOAL_OVERLAP_THRESHOLD = 0.6

_RETRY_CODES = (429, 500, 502, 503, 504)
_MAX_ATTEMPTS = 3
_BACKOFF_SECONDS = (0.6, 1.5, 3.5)


# --- Gemini client (mirrors llm.py pattern so monkeypatch works in tests) ---

_client: genai.Client | None = None


def get_client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


# --- Public API ---

@dataclass
class _ReflectionLite:
    id: int
    reflected_on: date
    title: str | None
    body: str
    nqs_quality_areas: list[str]
    nqs_elements: list[str]
    eylf_outcomes: list[str]
    mtop_outcomes: list[str]
    veyldf_outcomes: list[str]


def suggest(db: Session, req: QipSuggestRequest) -> QipSuggestResponse:
    """Run a pattern scan and return suggestions + coverage gaps."""
    window_end = date.today()
    window_start = window_end - timedelta(days=req.recency_days)

    reflections = _load_reflections(db, req, window_start, window_end)
    coverage_gaps = _compute_coverage_gaps(reflections)

    if len(reflections) < MIN_REFLECTIONS_FOR_SCAN:
        return QipSuggestResponse(
            suggestions=[],
            coverage_gaps=coverage_gaps,
            reflections_analyzed=len(reflections),
            window_start=window_start,
            window_end=window_end,
        )

    raw = _call_model_with_retry(_build_prompt(reflections))
    parsed = _parse_response(raw)
    valid_ids = {r.id for r in reflections}
    reflections_by_id = {r.id: r for r in reflections}

    dismissed_fingerprints = _load_dismissed_fingerprints(db, req.author)
    existing_goal_citation_sets = _load_existing_goal_source_reflections(
        db, req.author
    )

    suggestions: list[QipSuggestion] = []
    for item in parsed:
        suggestion = _build_suggestion(item, valid_ids, reflections_by_id)
        if suggestion is None:
            continue
        if suggestion.fingerprint in dismissed_fingerprints:
            continue
        if _overlaps_existing_goal(
            suggestion.cited_reflection_ids, existing_goal_citation_sets
        ):
            continue
        suggestions.append(suggestion)
        if len(suggestions) >= MAX_SUGGESTIONS_RETURNED:
            break

    return QipSuggestResponse(
        suggestions=suggestions,
        coverage_gaps=coverage_gaps,
        reflections_analyzed=len(reflections),
        window_start=window_start,
        window_end=window_end,
    )


def dismiss(db: Session, payload: QipDismissSuggestion) -> None:
    """Record a dismissal so this suggestion does not resurface for this author."""
    existing = db.execute(
        select(QipDismissedSuggestion).where(
            and_(
                QipDismissedSuggestion.fingerprint == payload.fingerprint,
                QipDismissedSuggestion.author == payload.author,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        return
    row = QipDismissedSuggestion(
        fingerprint=payload.fingerprint,
        author=payload.author,
        centre_id=payload.centre_id,
        suggestion_title=payload.suggestion_title,
        suggestion_qa=payload.suggestion_qa.value,
        suggestion_kind=payload.suggestion_kind.value,
        cited_reflection_ids_json=json.dumps(sorted(payload.cited_reflection_ids)),
    )
    db.add(row)
    db.commit()


# --- Fingerprint ---

def fingerprint_for(qa: str, kind: str, cited_ids: list[int]) -> str:
    """Identifies a suggestion by the shape of its pattern, not its wording.

    Two suggestions that cite the same reflections in the same QA with the
    same kind are the same suggestion, regardless of how Gemini worded the
    title between runs. This keeps dismissed and acted-on suggestions from
    resurfacing under slightly different titles.

    Trade-off: if Gemini legitimately finds two meaningfully different
    angles on the same reflection set in the same QA + kind, they collapse
    to one fingerprint and the second is suppressed. Judged worth it
    because the resurfacing-under-reworded-title case is far more common.
    """
    normalised_ids = ",".join(str(i) for i in sorted(cited_ids))
    key = f"{qa}|{kind}|{normalised_ids}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


# --- Reflection loading ---

def _load_reflections(
    db: Session,
    req: QipSuggestRequest,
    window_start: date,
    window_end: date,
) -> list[_ReflectionLite]:
    stmt = (
        select(Reflection)
        .where(Reflection.author == req.author)
        .where(Reflection.reflected_on >= window_start)
        .where(Reflection.reflected_on <= window_end)
        .order_by(Reflection.reflected_on.desc())
        .limit(MAX_REFLECTIONS_IN_CONTEXT)
    )
    if req.centre_id is not None:
        stmt = stmt.where(Reflection.centre_id == req.centre_id)

    rows = db.execute(stmt).scalars().all()
    return [
        _ReflectionLite(
            id=r.id,
            reflected_on=r.reflected_on,
            title=r.title,
            body=r.body,
            nqs_quality_areas=_safe_json_list(r.nqs_quality_areas_json),
            nqs_elements=_safe_json_list(r.nqs_elements_json),
            eylf_outcomes=_safe_json_list(r.eylf_outcomes_json),
            mtop_outcomes=_safe_json_list(r.mtop_outcomes_json),
            veyldf_outcomes=_safe_json_list(r.veyldf_outcomes_json),
        )
        for r in rows
    ]


def _safe_json_list(raw: str) -> list[str]:
    try:
        value = json.loads(raw or "[]")
        if isinstance(value, list):
            return [str(x) for x in value]
    except (TypeError, ValueError):
        pass
    return []


# --- Coverage gaps ---

def _compute_coverage_gaps(reflections: list[_ReflectionLite]) -> list[CoverageGap]:
    counts = {qa.value: 0 for qa in QipQualityArea}
    for r in reflections:
        for tag in r.nqs_quality_areas:
            if tag in counts:
                counts[tag] += 1

    gaps: list[CoverageGap] = []
    for qa_value, count in counts.items():
        if count >= 3:
            continue
        note = (
            "No reflections tagged this QA in the window."
            if count == 0
            else f"Thin coverage ({count} reflection{'s' if count != 1 else ''})."
        )
        gaps.append(
            CoverageGap(
                quality_area=QipQualityArea(qa_value),
                reflection_count=count,
                note=note,
            )
        )
    return gaps


# --- Prompt ---

_SYSTEM_PROMPT = """You are a careful ECE sector critical friend reviewing an educator's
reflections to surface patterns that might become candidate Quality Improvement Plan
(QIP) goals.

Hard rules you MUST follow. Breaking any of these invalidates the whole response.

1. You never write the QIP goal itself. You propose a short title (a handful of
   words) and name the pattern. You do not write goal statements, strategies, or
   success measures. Those are the educator's own thinking.
2. Every suggestion MUST cite at least 3 specific reflection IDs from the
   context. Fewer than 3 is not a pattern, it's coincidence. If you cannot find
   3 reflections that genuinely support a pattern, do not propose that
   suggestion.
3. For each cited reflection, you MUST include a short verbatim-style quote
   from that reflection's body (one or two sentences, 200 characters or less).
   The quote is the reason. Do not paraphrase.
4. Pattern summaries must be specific to what the reflections actually say.
   "The service shows attention to outdoor learning" is too generic. "Three
   reflections in June describe children extending risk-taking at the
   climbing frame unprompted" is specific. Prefer concrete.
5. Return at most 5 suggestions. Fewer is fine. Zero is fine if nothing
   credible stands out.
6. For each suggestion, assign a Quality Area (1-7) and a kind:
   - "strength" where the pattern shows something the service does well
   - "improvement" where the pattern shows something worth working on
7. Before finalising, consider EVERY Quality Area that has at least 3
   cited reflections in the context. Do not favour QA1 just because it
   tends to be richest. If a QA has three or more reflections pointing in
   the same direction, it must be represented, strength or improvement.
8. Do not split one pattern into two suggestions just because you can
   phrase it two ways. One pattern, one suggestion. If two candidate
   suggestions would cite largely the same reflections in the same QA and
   kind, combine them into one.

Output JSON matching this exact shape and nothing else, no prose before or
after, no markdown fences:

{
  "suggestions": [
    {
      "title": "short label for the candidate goal",
      "quality_area": "1" to "7",
      "kind": "strength" or "improvement",
      "pattern_summary": "one sentence naming the specific pattern",
      "reasons": [
        {
          "reflection_id": 123,
          "quote": "short quote from that reflection's body"
        },
        ...at least 3 total
      ]
    },
    ...
  ]
}
"""


def _build_prompt(reflections: list[_ReflectionLite]) -> str:
    """Compact reflection context. Keep each entry short so the window stays
    well under the model's context ceiling; the whole corpus is at most
    MAX_REFLECTIONS_IN_CONTEXT entries."""
    lines: list[str] = ["Reflections (most recent first):", ""]
    for r in reflections:
        title = r.title or "(no title)"
        tags = ",".join(r.nqs_quality_areas) if r.nqs_quality_areas else "(no QA tags)"
        body = r.body.strip().replace("\r", " ")
        # Keep each reflection under ~800 chars; a pattern should be visible
        # from the first paragraph of each.
        if len(body) > 800:
            body = body[:797] + "..."
        lines.append(f"Reflection id={r.id} date={r.reflected_on.isoformat()} qa_tags=[{tags}]")
        lines.append(f"Title: {title}")
        lines.append(f"Body: {body}")
        lines.append("")
    return "\n".join(lines)


# --- Gemini call ---

def _call_model_with_retry(prompt: str) -> str:
    """Non-streaming call with retry on 429/503. Returns raw text."""
    last_error: Exception | None = None
    for attempt in range(_MAX_ATTEMPTS):
        try:
            started = time.perf_counter()
            response = get_client().models.generate_content(
                model=MODEL_NAME,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=_SYSTEM_PROMPT,
                    max_output_tokens=SUGGEST_MAX_TOKENS,
                    response_mime_type="application/json",
                ),
            )
            elapsed = time.perf_counter() - started
            logger.info(
                "qip_suggest call latency=%.2fs in_tokens=%s out_tokens=%s",
                elapsed,
                getattr(response.usage_metadata, "prompt_token_count", "?"),
                getattr(response.usage_metadata, "candidates_token_count", "?"),
            )
            return response.text or ""
        except (errors.ServerError, errors.ClientError) as exc:
            code = getattr(exc, "code", None)
            if code not in _RETRY_CODES or attempt == _MAX_ATTEMPTS - 1:
                raise
            last_error = exc
            wait = _BACKOFF_SECONDS[attempt]
            logger.warning(
                "qip_suggest call failed (code=%s), retrying in %.1fs",
                code, wait,
            )
            time.sleep(wait)
    if last_error:
        raise last_error
    return ""


# --- Response parsing and validation ---

def _strip_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned
        cleaned = cleaned.rsplit("```", 1)[0]
    return cleaned.strip()


def _parse_response(raw: str) -> list[dict]:
    """Return raw dict items from the model. Shape validation happens in
    _build_suggestion."""
    if not raw.strip():
        return []
    try:
        data = json.loads(_strip_fences(raw))
    except json.JSONDecodeError:
        logger.warning("qip_suggest returned non-JSON, discarding")
        return []
    items = data.get("suggestions", [])
    if not isinstance(items, list):
        return []
    return [i for i in items if isinstance(i, dict)]


def _build_suggestion(
    item: dict,
    valid_ids: set[int],
    reflections_by_id: dict[int, _ReflectionLite],
) -> QipSuggestion | None:
    """Turn one raw suggestion dict into a validated QipSuggestion, or
    return None if it fails any hard rule."""
    try:
        title = str(item.get("title", "")).strip()
        qa_raw = str(item.get("quality_area", "")).strip()
        kind_raw = str(item.get("kind", "")).strip().lower()
        pattern = str(item.get("pattern_summary", "")).strip()
        raw_reasons = item.get("reasons", [])
    except Exception:
        return None

    if not title or not pattern:
        return None
    try:
        qa = QipQualityArea(qa_raw)
        kind = QipKind(kind_raw)
    except ValueError:
        return None
    if not isinstance(raw_reasons, list):
        return None

    reasons: list[QipSuggestionReason] = []
    cited_ids: list[int] = []
    for raw_reason in raw_reasons:
        if not isinstance(raw_reason, dict):
            continue
        rid_raw = raw_reason.get("reflection_id")
        quote = str(raw_reason.get("quote", "")).strip()
        try:
            rid = int(rid_raw)
        except (TypeError, ValueError):
            continue
        if rid not in valid_ids or not quote:
            continue
        if rid in cited_ids:
            continue  # dedupe same reflection twice
        reasons.append(
            QipSuggestionReason(
                reflection_id=rid,
                reflection_date=reflections_by_id[rid].reflected_on,
                quote=quote[:500],
            )
        )
        cited_ids.append(rid)

    if len(reasons) < MIN_CITATIONS_PER_SUGGESTION:
        return None

    framework_tags = _union_framework_tags(cited_ids, reflections_by_id)

    return QipSuggestion(
        fingerprint=fingerprint_for(qa.value, kind.value, cited_ids),
        title=title[:200],
        quality_area=qa,
        kind=kind,
        pattern_summary=pattern[:400],
        reasons=reasons,
        cited_reflection_ids=cited_ids,
        framework_tags=framework_tags,
    )


def _union_framework_tags(
    cited_ids: list[int],
    reflections_by_id: dict[int, _ReflectionLite],
) -> SuggestionFrameworkTags:
    """Union of framework tags across the cited reflections.

    Mechanical roll-up only. Sorted + deduped so the order the educator
    sees is stable. The educator unticks any that apply to a reflection
    but not to the goal."""
    nqs_elements: set[str] = set()
    eylf: set[str] = set()
    mtop: set[str] = set()
    veyldf: set[str] = set()
    for rid in cited_ids:
        r = reflections_by_id.get(rid)
        if r is None:
            continue
        nqs_elements.update(r.nqs_elements)
        eylf.update(r.eylf_outcomes)
        mtop.update(r.mtop_outcomes)
        veyldf.update(r.veyldf_outcomes)
    return SuggestionFrameworkTags(
        nqs_elements=sorted(nqs_elements),
        eylf_outcomes=sorted(eylf),
        mtop_outcomes=sorted(mtop),
        veyldf_outcomes=sorted(veyldf),
    )


# --- Dismissed fingerprint loading ---

def _load_dismissed_fingerprints(db: Session, author: str) -> set[str]:
    rows = db.execute(
        select(QipDismissedSuggestion.fingerprint).where(
            QipDismissedSuggestion.author == author
        )
    ).all()
    return {r[0] for r in rows}


# --- Existing-goal overlap filtering ---

def _load_existing_goal_source_reflections(
    db: Session, author: str
) -> list[set[int]]:
    """Return the set of reflection IDs cited as the source for each existing
    QIP goal of this author. Goals with no source citations are skipped.

    Used to filter out reproposed suggestions whose citation set overlaps
    too much with a goal the educator already acted on."""
    rows = db.execute(
        select(QipGoal.source_reflection_ids_json).where(
            QipGoal.author == author,
            QipGoal.source_reflection_ids_json != "[]",
            QipGoal.source_reflection_ids_json.is_not(None),
        )
    ).all()
    out: list[set[int]] = []
    for (raw,) in rows:
        parsed = _safe_json_list(raw)
        ids = {int(x) for x in parsed if isinstance(x, (int, str)) and str(x).lstrip("-").isdigit()}
        if ids:
            out.append(ids)
    return out


def _overlaps_existing_goal(
    proposed_ids: list[int],
    existing_sets: list[set[int]],
) -> bool:
    """Return True if the proposed citation set overlaps >= threshold with
    any existing goal's source reflections (Jaccard similarity)."""
    if not proposed_ids or not existing_sets:
        return False
    proposed = set(proposed_ids)
    for existing in existing_sets:
        union = proposed | existing
        if not union:
            continue
        jaccard = len(proposed & existing) / len(union)
        if jaccard >= EXISTING_GOAL_OVERLAP_THRESHOLD:
            return True
    return False
