"""Tests for the ratio calculator.

The calculator is pure, so these tests do not touch the database or the
model. They cover the national ratios, the minimum-two-educators rule,
jurisdiction overrides, and edge cases like empty rooms.
"""
from __future__ import annotations

from app.schemas import Jurisdiction, RatioRequest
from app.services.ratios import calculate


def test_birth_to_24_months_is_one_to_four():
    # 4 children at 1:4 is 1.0 educators; the minimum-two rule takes it to 2.
    # The band-level breakdown still shows 1.0 so the ratio logic is visible.
    result = calculate(RatioRequest(under_24_months=4, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 2
    assert result.minimum_two_educators_rule_applied is True
    assert result.breakdown[0].ratio == "1:4"
    assert result.breakdown[0].educators_required == 1.0
    assert result.breakdown[0].regulation.startswith("Regulation 123")


def test_single_infant_needs_one_educator():
    """A single child is the only case the minimum-two rule skips."""
    result = calculate(RatioRequest(under_24_months=1, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 1
    assert result.minimum_two_educators_rule_applied is False


def test_eight_under_twos_needs_two_educators():
    result = calculate(RatioRequest(under_24_months=8, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 2


def test_rounds_up_partial_educators():
    # 5 under-twos at 1:4 is 1.25 educators, rounded up to 2.
    result = calculate(RatioRequest(under_24_months=5, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 2


def test_minimum_two_educators_rule():
    # 2 toddlers at 1:5 is 0.4 educators -> rounds up to 1, then minimum-two kicks in.
    result = calculate(RatioRequest(over_24_under_36_months=2, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 2
    assert result.minimum_two_educators_rule_applied is True


def test_single_child_does_not_trigger_minimum_two():
    result = calculate(RatioRequest(over_24_under_36_months=1, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 1
    assert result.minimum_two_educators_rule_applied is False


def test_mixed_room_sums_each_band():
    # 4 under-twos (1.0) + 5 toddlers (1.0) + 11 preschool (1.0) = 3.0
    result = calculate(RatioRequest(
        under_24_months=4,
        over_24_under_36_months=5,
        over_36_months_preschool_and_under=11,
        jurisdiction=Jurisdiction.NSW,
    ))
    assert result.educators_required == 3
    assert len(result.breakdown) == 3


def test_empty_room_requires_no_educator():
    result = calculate(RatioRequest(jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 0
    assert any("No children" in n for n in result.notes)


def test_wa_uses_jurisdiction_override_for_preschool_band():
    # 10 children at 1:10 is 1.0 educators under the WA transitional; the
    # minimum-two rule takes it to 2. The band-level breakdown shows 1.0.
    result = calculate(RatioRequest(
        over_36_months_preschool_and_under=10,
        jurisdiction=Jurisdiction.WA,
    ))
    assert result.educators_required == 2
    assert result.breakdown[0].educators_required == 1.0
    assert "WA" in result.breakdown[0].regulation or any("WA" in n for n in result.notes)


def test_endpoint_returns_200(client):
    # 4 children at 1:4 = 1.0 educators, but the minimum-two rule takes it
    # to 2 because more than one child is present.
    response = client.post("/ratio", json={
        "under_24_months": 4,
        "jurisdiction": "NSW",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["educators_required"] == 2
    assert data["minimum_two_educators_rule_applied"] is True
    assert data["breakdown"][0]["ratio"] == "1:4"


def test_endpoint_rejects_negative_counts(client):
    response = client.post("/ratio", json={
        "under_24_months": -1,
        "jurisdiction": "NSW",
    })
    assert response.status_code == 422
