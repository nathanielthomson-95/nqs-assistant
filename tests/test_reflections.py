"""Tests for the /reflections router and /frameworks lookup.

Covers create + read, listing with filters, framework tag round-trip,
partial updates, attachments, 404s, and the frameworks endpoint. Link
assist is covered by a separate test that mocks the LLM so CI stays
offline.
"""
from __future__ import annotations

from unittest.mock import patch


def _base_payload(**overrides) -> dict:
    payload = {
        "title": "Morning routine shift",
        "body": (
            "Noticed the under-3s were getting distressed at the morning "
            "transition. I think we move too fast into inside play. Will "
            "try a 10 minute outdoor settling window tomorrow and see."
        ),
        "kind": "individual",
        "author": "Nathan T.",
        "jurisdiction": "NSW",
        "reflected_on": "2026-12-09",
        "nqs_quality_areas": ["1", "5"],
        "nqs_elements": ["1.3.2"],
        "eylf_outcomes": ["3"],
        "tags": ["transitions", "under-3s"],
    }
    payload.update(overrides)
    return payload


# --- Frameworks ---

def test_frameworks_endpoint_returns_all_keys(client):
    response = client.get("/frameworks")
    assert response.status_code == 200
    body = response.json()
    for key in (
        "nqs_quality_areas",
        "nqs_elements",
        "eylf_outcomes",
        "mtop_outcomes",
        "veyldf_outcomes",
        "reflection_kinds",
    ):
        assert key in body and isinstance(body[key], list)
    assert len(body["nqs_quality_areas"]) == 7
    assert len(body["eylf_outcomes"]) == 5


# --- Create / read ---

def test_create_minimal_reflection(client):
    payload = {
        "body": "Just a quick note on what I saw today with Aisha's block tower.",
        "author": "Nathan",
    }
    response = client.post("/reflections", json=payload)
    assert response.status_code == 201
    body = response.json()
    assert body["id"] > 0
    assert body["title"] is None
    assert body["kind"] == "individual"
    assert body["is_private"] is True
    assert body["nqs_quality_areas"] == []


def test_create_full_reflection_round_trips(client):
    response = client.post("/reflections", json=_base_payload())
    assert response.status_code == 201
    body = response.json()
    assert body["nqs_quality_areas"] == ["1", "5"]
    assert body["nqs_elements"] == ["1.3.2"]
    assert body["eylf_outcomes"] == ["3"]
    assert body["tags"] == ["transitions", "under-3s"]

    fetched = client.get(f"/reflections/{body['id']}").json()
    assert fetched["body"].startswith("Noticed the under-3s")


# --- List / filter ---

def test_list_filters_by_kind(client):
    client.post("/reflections", json=_base_payload(kind="individual", title="Ind"))
    client.post("/reflections", json=_base_payload(kind="team", title="Team"))
    client.post("/reflections", json=_base_payload(kind="critical", title="Crit"))

    titles = sorted(
        r["title"] for r in client.get("/reflections?kind=critical").json()
    )
    assert titles == ["Crit"]


def test_list_filters_by_author(client):
    client.post("/reflections", json=_base_payload(author="Nathan", title="N"))
    client.post("/reflections", json=_base_payload(author="Priya", title="P"))

    response = client.get("/reflections?author=Priya")
    titles = [r["title"] for r in response.json()]
    assert titles == ["P"]


def test_list_free_text_search_on_body(client):
    client.post("/reflections", json=_base_payload(body="Children explored shadows in the yard.", title="A"))
    client.post("/reflections", json=_base_payload(body="Rain stopped play, we moved indoors.", title="B"))

    response = client.get("/reflections?q=shadow")
    titles = [r["title"] for r in response.json()]
    assert titles == ["A"]


def test_list_sorted_newest_reflected_on_first(client):
    a = client.post("/reflections", json=_base_payload(reflected_on="2026-10-01", title="Old")).json()
    b = client.post("/reflections", json=_base_payload(reflected_on="2026-11-01", title="Mid")).json()
    c = client.post("/reflections", json=_base_payload(reflected_on="2026-12-01", title="New")).json()

    response = client.get("/reflections")
    ids = [r["id"] for r in response.json()]
    assert ids == [c["id"], b["id"], a["id"]]


# --- Update ---

def test_patch_updates_scalar_and_list_fields(client):
    created = client.post("/reflections", json=_base_payload()).json()
    response = client.patch(
        f"/reflections/{created['id']}",
        json={
            "title": "Morning routine shift - revised",
            "nqs_elements": ["1.3.2", "5.1.1"],
            "mood": "hopeful",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Morning routine shift - revised"
    assert body["nqs_elements"] == ["1.3.2", "5.1.1"]
    assert body["mood"] == "hopeful"
    # Unchanged:
    assert body["author"] == created["author"]


def test_patch_clears_tags_with_empty_list(client):
    created = client.post("/reflections", json=_base_payload()).json()
    response = client.patch(f"/reflections/{created['id']}", json={"tags": []})
    assert response.status_code == 200
    assert response.json()["tags"] == []


def test_attachments_round_trip(client):
    created = client.post(
        "/reflections",
        json=_base_payload(
            attachments=[
                {"kind": "photo", "url": "https://example.com/a.jpg", "caption": "Block tower"},
                {"kind": "link", "url": "https://acecqa.gov.au/guide", "caption": "ACECQA guide"},
            ],
        ),
    ).json()
    assert len(created["attachments"]) == 2
    assert created["attachments"][0]["kind"] == "photo"


# --- 404s and validation ---

def test_get_missing_returns_404(client):
    assert client.get("/reflections/99999").status_code == 404


def test_delete_returns_204_then_404(client):
    created = client.post("/reflections", json=_base_payload()).json()
    assert client.delete(f"/reflections/{created['id']}").status_code == 204
    assert client.get(f"/reflections/{created['id']}").status_code == 404


def test_rejects_empty_body(client):
    payload = _base_payload(body="")
    assert client.post("/reflections", json=payload).status_code == 422


def test_rejects_unknown_kind(client):
    payload = _base_payload(kind="smoke-signal")
    assert client.post("/reflections", json=payload).status_code == 422


# --- Link assist ---

def test_assist_returns_empty_result_on_short_body(client):
    response = client.post(
        "/reflections/assist",
        json={"body": "Short.", "title": None},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["nqs_quality_areas"] == []
    assert body["suggested_kind"] is None


def test_assist_parses_model_suggestions(client):
    """Verifies the end-to-end parsing of a well-formed model response.

    We patch _call_model so CI does not touch Gemini. The important thing
    is that the pydantic schema accepts and shapes the result, and the
    endpoint returns it cleanly.
    """
    mocked = (
        '{\n'
        '  "suggested_kind": "critical",\n'
        '  "nqs_quality_areas": [\n'
        '    {"id": "1", "label": "Educational program and practice", '
        '"reason": "Educator reflects on morning transition timing."}\n'
        '  ],\n'
        '  "nqs_elements": [\n'
        '    {"id": "1.3.2", "label": "Critical reflection", '
        '"reason": "Reflection interrogates current transition practice."}\n'
        '  ],\n'
        '  "eylf_outcomes": [\n'
        '    {"id": "3", "label": "Children have a strong sense of wellbeing", '
        '"reason": "Focus on distress during transitions."}\n'
        '  ],\n'
        '  "mtop_outcomes": [],\n'
        '  "veyldf_outcomes": []\n'
        '}'
    )
    with patch("app.services.reflection_assist._call_structured", return_value=mocked):
        response = client.post(
            "/reflections/assist",
            json={
                "body": (
                    "Noticed the under-3s were getting distressed at the morning "
                    "transition. I think we move too fast into inside play."
                ),
                "title": "Morning routine shift",
            },
        )
    assert response.status_code == 200
    body = response.json()
    assert body["suggested_kind"] == "critical"
    assert len(body["nqs_quality_areas"]) == 1
    assert body["nqs_elements"][0]["id"] == "1.3.2"
    assert body["eylf_outcomes"][0]["id"] == "3"


def test_assist_tolerates_fenced_json(client):
    mocked = "```json\n{\"nqs_quality_areas\": [], \"nqs_elements\": [], \"eylf_outcomes\": [], \"mtop_outcomes\": [], \"veyldf_outcomes\": []}\n```"
    with patch("app.services.reflection_assist._call_structured", return_value=mocked):
        response = client.post(
            "/reflections/assist",
            json={"body": "A reflection long enough to pass the length check for assist."},
        )
    assert response.status_code == 200
    assert response.json()["nqs_quality_areas"] == []


def test_assist_returns_empty_on_bad_json(client):
    with patch("app.services.reflection_assist._call_structured", return_value="not JSON at all"):
        response = client.post(
            "/reflections/assist",
            json={"body": "A reflection long enough to pass the length check for assist."},
        )
    assert response.status_code == 200
    assert response.json()["suggested_kind"] is None


# --- Children field + per-child filter ---

def test_children_round_trip(client):
    payload = _base_payload(children=["Stacey", "Noah"])
    created = client.post("/reflections", json=payload).json()
    assert created["children"] == ["Stacey", "Noah"]
    fetched = client.get(f"/reflections/{created['id']}").json()
    assert fetched["children"] == ["Stacey", "Noah"]


def test_list_filters_by_child_exact_name(client):
    client.post("/reflections", json=_base_payload(children=["Stacey"], title="A"))
    client.post("/reflections", json=_base_payload(children=["Noah"], title="B"))
    client.post("/reflections", json=_base_payload(children=["Stacey", "Noah"], title="C"))

    stacey = client.get("/reflections?child=Stacey").json()
    titles = sorted(r["title"] for r in stacey)
    assert titles == ["A", "C"]

    noah = client.get("/reflections?child=Noah").json()
    titles = sorted(r["title"] for r in noah)
    assert titles == ["B", "C"]


def test_list_child_filter_does_not_match_substring(client):
    client.post("/reflections", json=_base_payload(children=["Alice"], title="A"))
    client.post("/reflections", json=_base_payload(children=["Al"], title="B"))

    al = client.get("/reflections?child=Al").json()
    titles = sorted(r["title"] for r in al)
    # "Al" must not pick up "Alice".
    assert titles == ["B"]


def test_patch_clears_children_with_empty_list(client):
    created = client.post("/reflections", json=_base_payload(children=["Stacey"])).json()
    response = client.patch(f"/reflections/{created['id']}", json={"children": []})
    assert response.status_code == 200
    assert response.json()["children"] == []


# --- PDF export ---

def test_export_single_reflection_returns_pdf(client):
    created = client.post("/reflections", json=_base_payload(children=["Stacey"])).json()
    response = client.get(f"/reflections/{created['id']}/export")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert "attachment" not in response.headers.get("content-disposition", "").lower()
    assert "inline" in response.headers["content-disposition"].lower()
    assert response.content.startswith(b"%PDF-")


def test_export_single_reflection_404_when_missing(client):
    assert client.get("/reflections/99999/export").status_code == 404


def _pdf_text(pdf_bytes: bytes) -> str:
    """Extract all text from a PDF for content assertions. reportlab
    compresses streams, so a simple `b"foo" in pdf_bytes` won't work."""
    from io import BytesIO
    from pypdf import PdfReader

    reader = PdfReader(BytesIO(pdf_bytes))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def test_export_portfolio_returns_pdf_with_all_entries(client):
    client.post("/reflections", json=_base_payload(title="One", children=["Stacey"], reflected_on="2026-10-01"))
    client.post("/reflections", json=_base_payload(title="Two", children=["Stacey", "Noah"], reflected_on="2026-11-01"))
    client.post("/reflections", json=_base_payload(title="Three", children=["Noah"], reflected_on="2026-12-01"))

    response = client.get("/reflections/export/portfolio?child=Stacey")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-")

    text = _pdf_text(response.content)
    assert "One" in text
    assert "Two" in text
    # Noah's lone entry must not sneak into Stacey's portfolio.
    assert "Three" not in text
    # Cover page carries the child's name.
    assert "Stacey" in text


def test_export_portfolio_404_when_no_reflections(client):
    response = client.get("/reflections/export/portfolio?child=Ghost")
    assert response.status_code == 404
    assert "Ghost" in response.json()["detail"]
