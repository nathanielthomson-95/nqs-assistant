"""Tests for the /ask endpoints and the retrieval debugger.

Covers the non-streaming happy path, jurisdiction resolution, and the
retrieval debugger response shape. Streaming is tested in test_stream.py.
"""
from __future__ import annotations


def test_ask_returns_structured_answer(client):
    response = client.post("/ask", json={"text": "What is the ratio for under twos?"})
    assert response.status_code == 200
    data = response.json()
    assert data["headline"] == "One educator to four children."
    assert data["answer"].startswith("For children from birth to 24 months")
    assert data["confidence"] == "high"
    assert data["citations"][0]["reference"] == "Regulation 123"
    assert data["citations"][0]["similarity"] == 0.88


def test_ask_rejects_short_question(client):
    response = client.post("/ask", json={"text": "hi"})
    assert response.status_code == 422


def test_ask_rejects_long_question(client):
    response = client.post("/ask", json={"text": "x" * 501})
    assert response.status_code == 422


def test_ask_accepts_jurisdiction(client):
    response = client.post("/ask", json={
        "text": "What is the ratio for under twos?",
        "jurisdiction": "VIC",
    })
    assert response.status_code == 200
    assert response.json()["jurisdiction"] == "VIC"


def test_ask_rejects_invalid_jurisdiction(client):
    response = client.post("/ask", json={
        "text": "What is the ratio for under twos?",
        "jurisdiction": "XYZ",
    })
    assert response.status_code == 422


def test_ask_resolves_jurisdiction_from_centre(client):
    created = client.post("/centres", json={"name": "Rhodes ELC", "state": "QLD"}).json()
    response = client.post("/ask", json={
        "text": "What is the ratio for under twos?",
        "centre_id": created["id"],
    })
    assert response.status_code == 200
    assert response.json()["jurisdiction"] == "QLD"


def test_ask_explicit_jurisdiction_overrides_centre(client):
    created = client.post("/centres", json={"name": "Rhodes ELC", "state": "NSW"}).json()
    response = client.post("/ask", json={
        "text": "What is the ratio for under twos?",
        "centre_id": created["id"],
        "jurisdiction": "VIC",
    })
    assert response.json()["jurisdiction"] == "VIC"


def test_retrieval_debug_returns_candidates(client):
    response = client.post("/retrieval/debug", json={
        "text": "ratio for under twos",
        "k": 5,
        "min_similarity": 0.5,
    })
    assert response.status_code == 200
    data = response.json()
    assert data["question"] == "ratio for under twos"
    assert data["floor"] == 0.5
    assert isinstance(data["candidates"], list)
