"""Tests for calibration logic that does not need the database.

The SQL retrieval path is exercised live in evals; these tests cover the
pure logic around it: confidence calibration and citation mapping.
"""
from __future__ import annotations

from app.services.retrieval import RetrievedChunk, calibrate_confidence, to_citations


def _chunk(sim: float, jurisdiction: str | None = None) -> RetrievedChunk:
    return RetrievedChunk(
        content="x", source_ref="Regulation 123, page 1",
        similarity=sim, jurisdiction=jurisdiction,
    )


def test_calibrate_no_chunks_is_low():
    assert calibrate_confidence("high", []) == "low"


def test_calibrate_caps_low_similarity():
    assert calibrate_confidence("high", [_chunk(0.6)]) == "low"


def test_calibrate_caps_high_to_medium_on_middling_similarity():
    assert calibrate_confidence("high", [_chunk(0.7)]) == "medium"


def test_calibrate_trusts_high_above_threshold():
    assert calibrate_confidence("high", [_chunk(0.85)]) == "high"


def test_calibrate_does_not_promote():
    """Medium stays medium even with great similarity; only caps, never raises."""
    assert calibrate_confidence("medium", [_chunk(0.95)]) == "medium"


def test_to_citations_passes_through_jurisdiction():
    citations = to_citations([_chunk(0.9, "VIC")])
    assert citations[0].jurisdiction.value == "VIC"


def test_to_citations_rounds_similarity():
    citations = to_citations([_chunk(0.123456789)])
    assert citations[0].similarity == 0.1235
