"""Tests for /health and /stats."""
from __future__ import annotations


def test_health_reports_connected_db(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert data["chunks_ingested"] == 0
    assert "version" in data
    assert "uptime_seconds" in data
    assert "environment" in data


def test_stats_shape(client):
    response = client.get("/stats")
    assert response.status_code == 200
    data = response.json()
    assert "chunks_ingested" in data
    assert "centres" in data
    assert "documents" in data
    assert data["chunks_ingested"] == 0


def test_stats_counts_centre_after_create(client):
    client.post("/centres", json={"name": "Rhodes ELC", "state": "NSW"})
    response = client.get("/stats")
    assert response.json()["centres"] == 1
