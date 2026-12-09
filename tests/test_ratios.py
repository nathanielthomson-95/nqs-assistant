"""Tests for the ratio calculator.

The calculator is pure, so these tests do not touch the database or the
model. They cover the national ratios, the minimum-two-educators rule,
jurisdiction overrides, both calculation modes, and edge cases.
"""
from __future__ import annotations

from app.schemas import Jurisdiction, RatioRequest
from app.services.ratios import calculate


# --- Default (per-room) mode --------------------------------------------


def test_default_mode_is_per_room():
    """New default: per_room. Safer for staffing dedicated age-band rooms."""
    result = calculate(RatioRequest(under_24_months=4, jurisdiction=Jurisdiction.NSW))
    assert result.mode == "per_room"


def test_birth_to_24_months_is_one_to_four():
    # 4 children at 1:4 is 1.0 educators in either mode;
    # the minimum-two rule takes it to 2.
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
    # 5 under-twos at 1:4 is 1.25 educators; per-room ceils that one band to 2.
    result = calculate(RatioRequest(under_24_months=5, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 2


def test_minimum_two_educators_rule():
    # 2 toddlers at 1:5 is 0.4; per-room ceils to 1; min-two takes it to 2.
    result = calculate(RatioRequest(over_24_under_36_months=2, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 2
    assert result.minimum_two_educators_rule_applied is True


def test_single_child_does_not_trigger_minimum_two():
    result = calculate(RatioRequest(over_24_under_36_months=1, jurisdiction=Jurisdiction.NSW))
    assert result.educators_required == 1
    assert result.minimum_two_educators_rule_applied is False


def test_mixed_room_sums_each_band():
    # 4 under-twos (ceil 1) + 5 toddlers (ceil 1) + 11 preschool (ceil 1) = 3.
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
    result = calculate(RatioRequest(
        over_36_months_preschool_and_under=10,
        jurisdiction=Jurisdiction.WA,
    ))
    assert result.educators_required == 2
    assert result.breakdown[0].educators_required == 1.0
    assert "WA" in result.breakdown[0].regulation or any("WA" in n for n in result.notes)


# --- Per-room vs service-wide divergence --------------------------------


def test_per_room_ceils_each_band_independently():
    # 1 baby + 2 toddlers + 8 preschool.
    # Per-room: ceil(1/4)=1 + ceil(2/5)=1 + ceil(8/11)=1 = 3 educators.
    # The whole point of per-room: each band standalone, no sharing.
    result = calculate(RatioRequest(
        under_24_months=1,
        over_24_under_36_months=2,
        over_36_months_preschool_and_under=8,
        jurisdiction=Jurisdiction.NSW,
    ))
    assert result.mode == "per_room"
    assert result.educators_required == 3
    # Alternate mode (service-wide) would allow sharing:
    # 0.25 + 0.4 + 0.73 = 1.38 -> ceil -> 2. Min-two does not bump this.
    assert result.alternate_mode_educators_required == 2


def test_service_wide_mode_shares_across_bands():
    # Same inputs; service_wide mode returns 2, per-room would be 3.
    result = calculate(RatioRequest(
        under_24_months=1,
        over_24_under_36_months=2,
        over_36_months_preschool_and_under=8,
        jurisdiction=Jurisdiction.NSW,
        mode="service_wide",
    ))
    assert result.mode == "service_wide"
    assert result.educators_required == 2
    assert result.alternate_mode_educators_required == 3


def test_mode_can_agree():
    # Bands that already ceil cleanly: both modes give the same answer.
    result = calculate(RatioRequest(
        under_24_months=4,
        over_24_under_36_months=5,
        over_36_months_preschool_and_under=11,
        jurisdiction=Jurisdiction.NSW,
    ))
    assert result.educators_required == result.alternate_mode_educators_required == 3


def test_notes_explain_the_mode():
    per_room = calculate(RatioRequest(under_24_months=4, jurisdiction=Jurisdiction.NSW))
    assert any("Per-room" in n for n in per_room.notes)

    service_wide = calculate(
        RatioRequest(under_24_months=4, jurisdiction=Jurisdiction.NSW, mode="service_wide")
    )
    assert any("Service-wide" in n for n in service_wide.notes)


# --- Endpoint --------------------------------------------------------------


def test_endpoint_returns_200(client):
    response = client.post("/ratio", json={
        "under_24_months": 4,
        "jurisdiction": "NSW",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["educators_required"] == 2
    assert data["mode"] == "per_room"
    assert data["alternate_mode_educators_required"] == 2
    assert data["minimum_two_educators_rule_applied"] is True
    assert data["breakdown"][0]["ratio"] == "1:4"


def test_endpoint_accepts_service_wide_mode(client):
    response = client.post("/ratio", json={
        "under_24_months": 1,
        "over_24_under_36_months": 2,
        "over_36_months_preschool_and_under": 8,
        "jurisdiction": "NSW",
        "mode": "service_wide",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["mode"] == "service_wide"
    assert data["educators_required"] == 2
    assert data["alternate_mode_educators_required"] == 3


def test_endpoint_rejects_negative_counts(client):
    response = client.post("/ratio", json={
        "under_24_months": -1,
        "jurisdiction": "NSW",
    })
    assert response.status_code == 422


def test_endpoint_rejects_invalid_mode(client):
    response = client.post("/ratio", json={
        "under_24_months": 1,
        "jurisdiction": "NSW",
        "mode": "nonsense",
    })
    assert response.status_code == 422
