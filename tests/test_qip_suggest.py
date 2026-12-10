"""Tests for /qip/suggest and /qip/suggestions/dismiss.

The Gemini call is stubbed per-test: each test monkeypatches
app.services.qip_suggest._call_model_with_retry to return a canned JSON
string, then asserts what the service does with it.

Hard rules under test:
- Fewer than MIN_REFLECTIONS_FOR_SCAN reflections -> empty suggestions
- Suggestions citing fewer than MIN_CITATIONS_PER_SUGGESTION -> filtered
- Suggestions citing reflection IDs not in the window -> filtered
- Suggestions whose fingerprint is dismissed -> suppressed
- Coverage gaps surface QAs with thin coverage
- 429 retries succeed on the second attempt
"""
from __future__ import annotations

import json
from datetime import date, timedelta

import pytest

from app.models import QipDismissedSuggestion, QipGoal, Reflection
from app.services import qip_suggest as suggest_service


# --- Helpers ---

def _make_reflection(
    db,
    *,
    body: str,
    author: str = "Nathan T.",
    days_ago: int = 1,
    quality_areas: list[str] | None = None,
    nqs_elements: list[str] | None = None,
    eylf_outcomes: list[str] | None = None,
    mtop_outcomes: list[str] | None = None,
    veyldf_outcomes: list[str] | None = None,
    title: str | None = None,
) -> Reflection:
    r = Reflection(
        title=title,
        body=body,
        kind="individual",
        nqs_quality_areas_json=json.dumps(quality_areas or []),
        nqs_elements_json=json.dumps(nqs_elements or []),
        eylf_outcomes_json=json.dumps(eylf_outcomes or []),
        mtop_outcomes_json=json.dumps(mtop_outcomes or []),
        veyldf_outcomes_json=json.dumps(veyldf_outcomes or []),
        tags_json="[]",
        attachments_json="[]",
        children_json="[]",
        author=author,
        reflected_on=date.today() - timedelta(days=days_ago),
        is_private=True,
    )
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


def _stub_model(monkeypatch, suggestions: list[dict]):
    """Patch the Gemini call to return canned JSON."""
    payload = json.dumps({"suggestions": suggestions})
    monkeypatch.setattr(
        suggest_service,
        "_call_model_with_retry",
        lambda prompt: payload,
    )


# --- Happy path ---

def test_suggest_happy_path(client, db_session, monkeypatch):
    r1 = _make_reflection(db_session, body="Children extended block play into a city for 40 minutes.", quality_areas=["1"], days_ago=1)
    r2 = _make_reflection(db_session, body="Toddlers negotiated roles in block play without adult prompt.", quality_areas=["1", "5"], days_ago=3)
    r3 = _make_reflection(db_session, body="Blocks were the centre of play again today; richer structures emerging.", quality_areas=["1"], days_ago=5)

    _stub_model(monkeypatch, [{
        "title": "Celebrate block-play depth as a QA1 strength",
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Three reflections describe children sustaining and extending complex block play with minimal adult direction.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "Children extended block play into a city for 40 minutes."},
            {"reflection_id": r2.id, "quote": "Toddlers negotiated roles in block play without adult prompt."},
            {"reflection_id": r3.id, "quote": "Blocks were the centre of play again today; richer structures emerging."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    body = resp.json()
    assert body["reflections_analyzed"] == 3
    assert len(body["suggestions"]) == 1
    s = body["suggestions"][0]
    assert s["title"].startswith("Celebrate")
    assert s["quality_area"] == "1"
    assert s["kind"] == "strength"
    assert len(s["reasons"]) == 3
    assert len(s["cited_reflection_ids"]) == 3
    assert len(s["fingerprint"]) == 64


# --- Too few reflections ---

def test_suggest_returns_empty_when_under_minimum_reflections(client, db_session, monkeypatch):
    _make_reflection(db_session, body="One reflection is not a pattern.")

    # Model shouldn't even be called; set up a sentinel to prove it.
    called = []
    monkeypatch.setattr(
        suggest_service,
        "_call_model_with_retry",
        lambda prompt: called.append(prompt) or '{"suggestions": []}',
    )

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    body = resp.json()
    assert body["suggestions"] == []
    assert body["reflections_analyzed"] == 1
    assert called == [], "model was called despite having too few reflections"


# --- Under-3-citations filtering ---

def test_suggest_filters_suggestions_citing_fewer_than_three_reflections(client, db_session, monkeypatch):
    r1 = _make_reflection(db_session, body="Outdoor play was rich today.", quality_areas=["3"])
    r2 = _make_reflection(db_session, body="Climbing frame used by all age groups.", quality_areas=["3"])
    r3 = _make_reflection(db_session, body="Sandpit full for most of morning.", quality_areas=["3"])

    _stub_model(monkeypatch, [
        {
            "title": "Only-two-cites suggestion (should be filtered)",
            "quality_area": "3",
            "kind": "strength",
            "pattern_summary": "Two reflections mention outdoor play.",
            "reasons": [
                {"reflection_id": r1.id, "quote": "Outdoor play was rich today."},
                {"reflection_id": r2.id, "quote": "Climbing frame used by all age groups."},
            ],
        },
        {
            "title": "Three-cites suggestion (should pass)",
            "quality_area": "3",
            "kind": "strength",
            "pattern_summary": "Three reflections describe rich outdoor engagement across spaces.",
            "reasons": [
                {"reflection_id": r1.id, "quote": "Outdoor play was rich today."},
                {"reflection_id": r2.id, "quote": "Climbing frame used by all age groups."},
                {"reflection_id": r3.id, "quote": "Sandpit full for most of morning."},
            ],
        },
    ])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    titles = [s["title"] for s in resp.json()["suggestions"]]
    assert "Three-cites suggestion (should pass)" in titles
    assert not any("Only-two-cites" in t for t in titles)


# --- Fake reflection IDs filtered ---

def test_suggest_drops_citations_for_reflection_ids_not_in_window(client, db_session, monkeypatch):
    r1 = _make_reflection(db_session, body="Real one A.", quality_areas=["2"])
    r2 = _make_reflection(db_session, body="Real one B.", quality_areas=["2"])
    r3 = _make_reflection(db_session, body="Real one C.", quality_areas=["2"])

    _stub_model(monkeypatch, [{
        "title": "Mixed real-and-fake citations",
        "quality_area": "2",
        "kind": "improvement",
        "pattern_summary": "Model imagined extra reflections.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "Real one A."},
            {"reflection_id": 99999, "quote": "Hallucinated quote."},
            {"reflection_id": r2.id, "quote": "Real one B."},
            # Still has 3 real after the fake drops
            {"reflection_id": r3.id, "quote": "Real one C."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    suggestions = resp.json()["suggestions"]
    assert len(suggestions) == 1
    cited = suggestions[0]["cited_reflection_ids"]
    assert 99999 not in cited
    assert sorted(cited) == sorted([r1.id, r2.id, r3.id])


def test_suggest_filters_when_too_few_real_citations_remain(client, db_session, monkeypatch):
    r1 = _make_reflection(db_session, body="Real A.")
    r2 = _make_reflection(db_session, body="Real B.")
    r3 = _make_reflection(db_session, body="Real C.")

    _stub_model(monkeypatch, [{
        "title": "Would fail if fakes dropped",
        "quality_area": "6",
        "kind": "improvement",
        "pattern_summary": "Mostly hallucinated.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "Real A."},
            {"reflection_id": r2.id, "quote": "Real B."},
            {"reflection_id": 99998, "quote": "Fake."},
            {"reflection_id": 99999, "quote": "Also fake."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    # Real citations drop to 2 after filter, under the min of 3
    assert resp.json()["suggestions"] == []
    # unused reflection so the min-reflections-for-scan gate stays open
    assert r3.id


# --- Dismissed suppression ---

def test_dismissed_suggestions_do_not_resurface(client, db_session, monkeypatch):
    r1 = _make_reflection(db_session, body="A.", quality_areas=["1"])
    r2 = _make_reflection(db_session, body="B.", quality_areas=["1"])
    r3 = _make_reflection(db_session, body="C.", quality_areas=["1"])

    title = "Dismiss me"
    qa = "1"
    cited_ids = sorted([r1.id, r2.id, r3.id])
    fingerprint = suggest_service.fingerprint_for(qa, "strength", cited_ids)

    # Pre-populate dismissal
    db_session.add(QipDismissedSuggestion(
        fingerprint=fingerprint,
        author="Nathan T.",
        suggestion_title=title,
        suggestion_qa=qa,
        suggestion_kind="strength",
        cited_reflection_ids_json=json.dumps(cited_ids),
    ))
    db_session.commit()

    _stub_model(monkeypatch, [{
        "title": title,
        "quality_area": qa,
        "kind": "strength",
        "pattern_summary": "Should be suppressed.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "A."},
            {"reflection_id": r2.id, "quote": "B."},
            {"reflection_id": r3.id, "quote": "C."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    assert resp.json()["suggestions"] == []


def test_dismiss_endpoint_persists_and_is_idempotent(client, db_session):
    payload = {
        "fingerprint": "a" * 64,
        "author": "Nathan T.",
        "suggestion_title": "Example",
        "suggestion_qa": "3",
        "suggestion_kind": "improvement",
        "cited_reflection_ids": [1, 2, 3],
    }

    r1 = client.post("/qip/suggestions/dismiss", json=payload)
    assert r1.status_code == 204

    # Second call is a no-op, not an error
    r2 = client.post("/qip/suggestions/dismiss", json=payload)
    assert r2.status_code == 204

    rows = db_session.query(QipDismissedSuggestion).filter_by(author="Nathan T.").all()
    assert len(rows) == 1
    assert rows[0].suggestion_title == "Example"


# --- Coverage gaps ---

def test_coverage_gaps_flag_qas_with_no_reflections(client, db_session, monkeypatch):
    for _ in range(3):
        _make_reflection(db_session, body="QA1 only.", quality_areas=["1"])

    _stub_model(monkeypatch, [])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    gaps = {g["quality_area"]: g for g in resp.json()["coverage_gaps"]}
    # QA1 has 3 so no gap; QA2-7 all appear
    assert "1" not in gaps
    for qa in ["2", "3", "4", "5", "6", "7"]:
        assert gaps[qa]["reflection_count"] == 0


# --- 429 retry ---

def test_suggest_retries_on_429(client, db_session, monkeypatch):
    from google.genai import errors

    r1 = _make_reflection(db_session, body="A.", quality_areas=["1"])
    r2 = _make_reflection(db_session, body="B.", quality_areas=["1"])
    r3 = _make_reflection(db_session, body="C.", quality_areas=["1"])

    # Fake a 429 on the first call, success on the second
    calls = {"n": 0}

    class _StubErr(errors.ClientError):
        def __init__(self):
            self.code = 429
            super().__init__(code=429, response_json={"error": {"message": "rate limit"}})

    def fake_generate(*, model, contents, config):
        calls["n"] += 1
        if calls["n"] == 1:
            raise _StubErr()

        class _Usage:
            prompt_token_count = 10
            candidates_token_count = 20

        class _Resp:
            text = json.dumps({"suggestions": [{
                "title": "Retry success",
                "quality_area": "1",
                "kind": "strength",
                "pattern_summary": "Recovered after one 429.",
                "reasons": [
                    {"reflection_id": r1.id, "quote": "A."},
                    {"reflection_id": r2.id, "quote": "B."},
                    {"reflection_id": r3.id, "quote": "C."},
                ],
            }]})
            usage_metadata = _Usage()

        return _Resp()

    class _StubModels:
        generate_content = staticmethod(fake_generate)

    class _StubClient:
        models = _StubModels()

    monkeypatch.setattr(suggest_service, "_client", _StubClient())
    # Skip the real backoff sleep
    monkeypatch.setattr(suggest_service.time, "sleep", lambda s: None)

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["suggestions"]) == 1
    assert body["suggestions"][0]["title"] == "Retry success"
    assert calls["n"] == 2


# --- Fingerprint stability ---

def test_fingerprint_is_independent_of_citation_order():
    """Same citations in different orders produce the same fingerprint."""
    a = suggest_service.fingerprint_for("1", "strength", [3, 1, 2])
    b = suggest_service.fingerprint_for("1", "strength", [2, 3, 1])
    assert a == b


def test_fingerprint_differs_when_qa_differs():
    a = suggest_service.fingerprint_for("1", "strength", [1, 2, 3])
    b = suggest_service.fingerprint_for("3", "strength", [1, 2, 3])
    assert a != b


def test_fingerprint_differs_when_kind_differs():
    """A strength and an improvement about the same reflections are different
    suggestions. We want the dedupe to let both through."""
    a = suggest_service.fingerprint_for("1", "strength", [1, 2, 3])
    b = suggest_service.fingerprint_for("1", "improvement", [1, 2, 3])
    assert a != b


# --- Overlap with existing goals ---

def _make_goal_from_citations(db, *, author: str, cited_ids: list[int]) -> QipGoal:
    """Create a goal that records cited_ids as its source reflections, the way
    QipNew would when saving from a suggestion."""
    g = QipGoal(
        title="Existing goal",
        quality_area="1",
        kind="strength",
        status="proposed",
        author=author,
        source_suggestion_fingerprint="existing-fp",
        source_reflection_ids_json=json.dumps(sorted(cited_ids)),
    )
    db.add(g)
    db.commit()
    db.refresh(g)
    return g


def test_suggest_suppressed_when_overlapping_existing_goal(client, db_session, monkeypatch):
    r1 = _make_reflection(db_session, body="A.", quality_areas=["1"])
    r2 = _make_reflection(db_session, body="B.", quality_areas=["1"])
    r3 = _make_reflection(db_session, body="C.", quality_areas=["1"])

    # Existing goal already cites these three
    _make_goal_from_citations(db_session, author="Nathan T.", cited_ids=[r1.id, r2.id, r3.id])

    # Gemini reproposes the same cluster
    _stub_model(monkeypatch, [{
        "title": "Already-addressed pattern",
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Same pattern that led to the existing goal.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "A."},
            {"reflection_id": r2.id, "quote": "B."},
            {"reflection_id": r3.id, "quote": "C."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    assert resp.json()["suggestions"] == []


def test_suggest_still_surfaces_when_overlap_below_threshold(client, db_session, monkeypatch):
    # Five reflections total
    r1 = _make_reflection(db_session, body="A.", quality_areas=["1"])
    r2 = _make_reflection(db_session, body="B.", quality_areas=["1"])
    r3 = _make_reflection(db_session, body="C.", quality_areas=["1"])
    r4 = _make_reflection(db_session, body="D.", quality_areas=["1"])
    r5 = _make_reflection(db_session, body="E.", quality_areas=["1"])

    # Existing goal cites 1,2,3
    _make_goal_from_citations(db_session, author="Nathan T.", cited_ids=[r1.id, r2.id, r3.id])

    # New suggestion cites 3,4,5 - one overlap, five unique = 1/5 = 0.2, well below 0.6
    _stub_model(monkeypatch, [{
        "title": "New cluster",
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Different reflections mostly.",
        "reasons": [
            {"reflection_id": r3.id, "quote": "C."},
            {"reflection_id": r4.id, "quote": "D."},
            {"reflection_id": r5.id, "quote": "E."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    assert len(resp.json()["suggestions"]) == 1


def test_overlap_check_is_per_author(client, db_session, monkeypatch):
    """One author's goals do not suppress another's suggestions."""
    r1 = _make_reflection(db_session, body="A.", quality_areas=["1"])
    r2 = _make_reflection(db_session, body="B.", quality_areas=["1"])
    r3 = _make_reflection(db_session, body="C.", quality_areas=["1"])

    # Someone else already has a goal citing these
    _make_goal_from_citations(db_session, author="Other Educator", cited_ids=[r1.id, r2.id, r3.id])

    _stub_model(monkeypatch, [{
        "title": "Same cluster from Nathan's view",
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Nathan hasn't addressed this yet.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "A."},
            {"reflection_id": r2.id, "quote": "B."},
            {"reflection_id": r3.id, "quote": "C."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    assert len(resp.json()["suggestions"]) == 1


def test_fingerprint_survives_title_rewording(client, db_session, monkeypatch):
    """Gemini rewording the title between runs must not break dismissal:
    after dismissing one wording, the other wording should also be suppressed."""
    r1 = _make_reflection(db_session, body="A.", quality_areas=["1"])
    r2 = _make_reflection(db_session, body="B.", quality_areas=["1"])
    r3 = _make_reflection(db_session, body="C.", quality_areas=["1"])

    _stub_model(monkeypatch, [{
        "title": "Celebrate block-play depth",
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Three reflections show sustained child-led block play.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "A."},
            {"reflection_id": r2.id, "quote": "B."},
            {"reflection_id": r3.id, "quote": "C."},
        ],
    }])
    first = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60}).json()
    assert len(first["suggestions"]) == 1
    original_fp = first["suggestions"][0]["fingerprint"]

    # Dismiss under the original wording
    client.post("/qip/suggestions/dismiss", json={
        "fingerprint": original_fp,
        "author": "Nathan T.",
        "suggestion_title": "Celebrate block-play depth",
        "suggestion_qa": "1",
        "suggestion_kind": "strength",
        "cited_reflection_ids": [r1.id, r2.id, r3.id],
    })

    # Second scan returns the same pattern under a different title
    _stub_model(monkeypatch, [{
        "title": "Highlight sustained block play",  # different wording
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Three reflections show the same thing in different words.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "A."},
            {"reflection_id": r2.id, "quote": "B."},
            {"reflection_id": r3.id, "quote": "C."},
        ],
    }])
    second = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60}).json()
    assert second["suggestions"] == [], "reworded suggestion must share a fingerprint and be suppressed"


# --- Recency bounds ---

def test_recency_days_below_minimum_rejected(client):
    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 1})
    assert resp.status_code == 422


def test_recency_days_above_maximum_rejected(client):
    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 9999})
    assert resp.status_code == 422


# --- Framework tag union ---

def test_suggest_rolls_up_framework_tags_from_cited_reflections(client, db_session, monkeypatch):
    r1 = _make_reflection(
        db_session,
        body="A.",
        quality_areas=["1"],
        nqs_elements=["1.1.1", "1.2.2"],
        eylf_outcomes=["1", "4"],
    )
    r2 = _make_reflection(
        db_session,
        body="B.",
        quality_areas=["1"],
        nqs_elements=["1.2.2", "1.3.1"],  # 1.2.2 duplicated with r1
        eylf_outcomes=["4", "5"],  # 4 duplicated
        mtop_outcomes=["2"],
    )
    r3 = _make_reflection(
        db_session,
        body="C.",
        quality_areas=["1"],
        nqs_elements=["1.3.1"],  # all duplicates
        veyldf_outcomes=["3"],
    )

    _stub_model(monkeypatch, [{
        "title": "Rich block play",
        "quality_area": "1",
        "kind": "strength",
        "pattern_summary": "Three reflections describe sustained child-led block play.",
        "reasons": [
            {"reflection_id": r1.id, "quote": "A."},
            {"reflection_id": r2.id, "quote": "B."},
            {"reflection_id": r3.id, "quote": "C."},
        ],
    }])

    resp = client.post("/qip/suggest", json={"author": "Nathan T.", "recency_days": 60})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["suggestions"]) == 1
    tags = body["suggestions"][0]["framework_tags"]
    # Union, deduped, sorted
    assert tags["nqs_elements"] == ["1.1.1", "1.2.2", "1.3.1"]
    assert tags["eylf_outcomes"] == ["1", "4", "5"]
    assert tags["mtop_outcomes"] == ["2"]
    assert tags["veyldf_outcomes"] == ["3"]
