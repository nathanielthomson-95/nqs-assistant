"""Tests for the /qip/goals router.

Covers create + read with the minimum-required fields, full round-trip
of lists and structured JSON (progress notes, evidence, exceeding
themes), partial updates, filters, 404s, and validation of the status/
kind/quality_area enums.
"""
from __future__ import annotations


def _base_payload(**overrides) -> dict:
    payload = {
        "title": "Strengthen critical reflection across the toddler team",
        "quality_area": "7",
        "kind": "improvement",
        "author": "Nathan T.",
    }
    payload.update(overrides)
    return payload


# --- Minimum create ---

def test_create_with_only_required_fields(client):
    response = client.post("/qip/goals", json=_base_payload())
    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["status"] == "proposed"
    assert body["current_practice"] == ""
    assert body["nqs_elements"] == []
    assert body["exceeding_themes"] == []
    assert body["progress_notes"] == []


def test_create_with_full_body(client):
    payload = _base_payload(
        status="active",
        current_practice="Reflections happen but mostly in programming meetings.",
        goal_statement="Build reflection into daily practice for every educator.",
        strategies="Short reflection at end of each shift, logged in Precedent.",
        success_measure="Each educator logs at least one reflection a fortnight.",
        responsibility="Educational Leader + Room Leaders",
        timeframe_text="By end of Term 2 2027",
        target_date="2027-06-30",
        family_input="Families noted inconsistent program updates in April survey.",
        child_voice="Children's interests drive weekly programming.",
        nqs_elements=["1.3.2", "7.2.2"],
        eylf_outcomes=["4"],
        exceeding_themes=["critical_reflection", "embedded_practice"],
        progress_notes=[
            {"date": "2026-12-01", "note": "Kicked off team discussion.", "author": "Nathan T."},
        ],
        evidence=[
            {"kind": "note", "note": "Team meeting minutes 3 December 2026."},
            {"kind": "external", "url": "https://acecqa.gov.au/qa7", "caption": "ACECQA QA7 info sheet"},
        ],
    )
    response = client.post("/qip/goals", json=payload)
    assert response.status_code == 201
    body = response.json()
    assert body["quality_area"] == "7"
    assert body["status"] == "active"
    assert body["exceeding_themes"] == ["critical_reflection", "embedded_practice"]
    assert body["nqs_elements"] == ["1.3.2", "7.2.2"]
    assert len(body["progress_notes"]) == 1
    assert body["progress_notes"][0]["note"] == "Kicked off team discussion."
    assert len(body["evidence"]) == 2
    assert body["evidence"][1]["url"] == "https://acecqa.gov.au/qa7"


# --- Read + list filters ---

def test_get_and_list(client):
    client.post("/qip/goals", json=_base_payload(title="One", quality_area="1"))
    client.post("/qip/goals", json=_base_payload(title="Two", quality_area="7", kind="strength"))
    client.post("/qip/goals", json=_base_payload(title="Three", quality_area="7", status="active"))

    all_goals = client.get("/qip/goals").json()
    assert len(all_goals) == 3

    by_qa = client.get("/qip/goals?quality_area=7").json()
    assert sorted(g["title"] for g in by_qa) == ["Three", "Two"]

    by_status = client.get("/qip/goals?status=active").json()
    assert [g["title"] for g in by_status] == ["Three"]

    by_kind = client.get("/qip/goals?kind=strength").json()
    assert [g["title"] for g in by_kind] == ["Two"]


def test_list_free_text_search(client):
    client.post("/qip/goals", json=_base_payload(
        title="Transitions refresh",
        current_practice="Morning transitions feel rushed for under-3s.",
    ))
    client.post("/qip/goals", json=_base_payload(title="Rest-time review"))

    response = client.get("/qip/goals?q=transitions")
    titles = [g["title"] for g in response.json()]
    assert titles == ["Transitions refresh"]


# --- Partial update ---

def test_patch_updates_selected_fields(client):
    created = client.post("/qip/goals", json=_base_payload()).json()
    response = client.patch(
        f"/qip/goals/{created['id']}",
        json={
            "status": "active",
            "strategies": "Introduce a 10-minute end-of-shift reflection slot.",
            "nqs_elements": ["1.3.2"],
            "exceeding_themes": ["critical_reflection"],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "active"
    assert body["strategies"].startswith("Introduce a 10-minute")
    assert body["nqs_elements"] == ["1.3.2"]
    assert body["exceeding_themes"] == ["critical_reflection"]
    # Unchanged
    assert body["title"] == created["title"]


def test_patch_appends_progress_notes(client):
    created = client.post("/qip/goals", json=_base_payload()).json()
    response = client.patch(
        f"/qip/goals/{created['id']}",
        json={
            "progress_notes": [
                {"date": "2026-12-05", "note": "First team huddle done.", "author": "Nathan T."},
                {"date": "2026-12-10", "note": "Started trial at the under-3s room.", "author": "Nathan T."},
            ],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert len(body["progress_notes"]) == 2


def test_patch_clears_lists_with_empty_array(client):
    created = client.post(
        "/qip/goals",
        json=_base_payload(nqs_elements=["1.3.2"], exceeding_themes=["critical_reflection"]),
    ).json()
    response = client.patch(
        f"/qip/goals/{created['id']}",
        json={"nqs_elements": [], "exceeding_themes": []},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["nqs_elements"] == []
    assert body["exceeding_themes"] == []


# --- Delete ---

def test_delete_then_404(client):
    created = client.post("/qip/goals", json=_base_payload()).json()
    assert client.delete(f"/qip/goals/{created['id']}").status_code == 204
    assert client.get(f"/qip/goals/{created['id']}").status_code == 404


def test_get_missing_returns_404(client):
    assert client.get("/qip/goals/99999").status_code == 404


# --- Validation ---

def test_rejects_empty_title(client):
    assert client.post("/qip/goals", json=_base_payload(title="")).status_code == 422


def test_rejects_unknown_quality_area(client):
    assert client.post("/qip/goals", json=_base_payload(quality_area="8")).status_code == 422


def test_rejects_unknown_kind(client):
    assert client.post("/qip/goals", json=_base_payload(kind="celebration")).status_code == 422


def test_rejects_unknown_status(client):
    assert client.post("/qip/goals", json=_base_payload(status="paused")).status_code == 422


def test_rejects_unknown_exceeding_theme(client):
    payload = _base_payload(exceeding_themes=["something_else"])
    assert client.post("/qip/goals", json=payload).status_code == 422
