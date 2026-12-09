"""Tests for the /content sync endpoints.

Covers:
- version returns current latest_at and chunk count
- manifest lists every chunk with a stable content hash
- bulk fetch returns full text joined to parent document title
- bulk fetch rejects oversized requests
- bulk fetch is tolerant of ids that no longer exist
- content_hash changes when chunk text changes
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.models import Chunk, Document


def seed(db) -> tuple[int, int]:
    """Insert one document and two chunks. Returns the two chunk ids."""
    doc = Document(
        title="Regulation 123 extract",
        body="full body",
        source_url="https://example.com/reg",
        created_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
    )
    db.add(doc)
    db.flush()
    c1 = Chunk(
        document_id=doc.id,
        content="first chunk text",
        source_ref="Reg 123(1), p.1",
    )
    c2 = Chunk(
        document_id=doc.id,
        content="second chunk text",
        source_ref="Reg 123(2), p.2",
        jurisdiction="VIC",
    )
    db.add_all([c1, c2])
    db.commit()
    return c1.id, c2.id


def test_version_returns_count_and_latest(client, db_session):
    seed(db_session)
    response = client.get("/content/version")
    assert response.status_code == 200
    body = response.json()
    assert body["chunk_count"] == 2
    assert "latest_at" in body


def test_version_on_empty_store_returns_zero_count(client):
    response = client.get("/content/version")
    assert response.status_code == 200
    assert response.json()["chunk_count"] == 0


def test_manifest_returns_all_chunks_with_hashes(client, db_session):
    seed(db_session)
    response = client.get("/content/manifest")
    assert response.status_code == 200
    body = response.json()
    assert len(body["chunks"]) == 2
    first = body["chunks"][0]
    assert "content_hash" in first
    assert len(first["content_hash"]) == 16
    assert first["source_ref"] == "Reg 123(1), p.1"
    assert first["jurisdiction"] is None
    second = body["chunks"][1]
    assert second["jurisdiction"] == "VIC"


def test_chunks_bulk_returns_requested_ids(client, db_session):
    id1, id2 = seed(db_session)
    response = client.post("/content/chunks", json={"ids": [id1, id2]})
    assert response.status_code == 200
    body = response.json()
    assert len(body["chunks"]) == 2
    by_id = {c["id"]: c for c in body["chunks"]}
    assert by_id[id1]["content"] == "first chunk text"
    assert by_id[id1]["document_title"] == "Regulation 123 extract"


def test_chunks_bulk_rejects_oversized_request(client, db_session):
    seed(db_session)
    response = client.post("/content/chunks", json={"ids": list(range(1, 502))})
    # The pydantic max_length check kicks in before the router cap,
    # returning 422; both are acceptable rejections.
    assert response.status_code in (400, 422)


def test_chunks_bulk_tolerates_missing_ids(client, db_session):
    id1, _ = seed(db_session)
    response = client.post("/content/chunks", json={"ids": [id1, 999999]})
    assert response.status_code == 200
    body = response.json()
    assert len(body["chunks"]) == 1
    assert body["chunks"][0]["id"] == id1


def test_chunks_bulk_rejects_empty_request(client, db_session):
    seed(db_session)
    response = client.post("/content/chunks", json={"ids": []})
    assert response.status_code == 422


def test_manifest_hash_changes_when_content_changes(client, db_session):
    id1, _ = seed(db_session)
    before = client.get("/content/manifest").json()
    original_hash = next(c for c in before["chunks"] if c["id"] == id1)["content_hash"]

    chunk = db_session.get(Chunk, id1)
    chunk.content = "updated chunk text"
    db_session.commit()

    after = client.get("/content/manifest").json()
    new_hash = next(c for c in after["chunks"] if c["id"] == id1)["content_hash"]
    assert new_hash != original_hash


def test_manifest_hash_stable_across_calls(client, db_session):
    seed(db_session)
    a = client.get("/content/manifest").json()
    b = client.get("/content/manifest").json()
    assert a["chunks"] == b["chunks"]
