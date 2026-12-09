"""Educator-to-child ratio calculator.

Pure calculation, no model call. The numbers sit under Regulation 123 of
the Education and Care Services National Regulations, with Victorian and
WA transitional variations for 36 months and over that live in Chapter 7.

The design decision this encodes is important: a director on the floor
should not need to ask a language model what their ratio is. If they can
tell the system how many children they have of each age, the answer is a
rule, not an inference. The model is reserved for the questions that
genuinely need interpretation.

Two calculation modes:

- "per_room" (default, safe): each age band stands alone. educators for a
  band = ceil(children / band_ratio). Totals sum across bands. This is
  what a centre with dedicated age-grouped rooms actually needs to staff
  with, because 0.4 of an educator cannot physically share the babies
  room and the toddlers room at the same time.

- "service_wide": fractional educators sum across bands, rounded up once
  at the end. This is the "under the roof" interpretation sometimes used
  in mixed-age settings where a single educator genuinely supervises
  children from more than one band. Regulation 123(2) permits mixed-age
  calculation when the minimum is met at all times.

Regulation 123(4) (minimum two educators when more than one child is
present) is a floor on the TOTAL, applied once at the end regardless of
mode.
"""
from __future__ import annotations

import math
from typing import Literal

from app.schemas import Jurisdiction, RatioBreakdown, RatioRequest, RatioResponse

RatioMode = Literal["per_room", "service_wide"]

# (numerator, denominator, regulation, note) per age band per jurisdiction.
_NATIONAL = {
    "under_24_months": (1, 4, "Regulation 123(1)(a)", None),
    "over_24_under_36_months": (1, 5, "Regulation 123(1)(b)", None),
    "over_36_months_preschool_and_under": (1, 11, "Regulation 123(1)(c)", None),
}

_JURISDICTION_OVERRIDES: dict[Jurisdiction, dict[str, tuple[int, int, str, str]]] = {
    Jurisdiction.VIC: {
        "over_36_months_preschool_and_under": (
            1, 11, "Regulation 123(1)(c)",
            "VIC: 1:11 applies; consult Regulation 272 for approved preschool "
            "programs run by an early-childhood teacher.",
        ),
    },
    Jurisdiction.WA: {
        "over_36_months_preschool_and_under": (
            1, 10, "Regulation 123(1)(c) as modified in WA",
            "WA transitional provision: 1:10 applies until the national ratio "
            "phases in. Confirm current status with the WA regulatory authority.",
        ),
    },
}

LABELS = {
    "under_24_months": "Birth to under 24 months",
    "over_24_under_36_months": "24 months to under 36 months",
    "over_36_months_preschool_and_under": "36 months to preschool age",
}

AGE_KEYS = (
    "under_24_months",
    "over_24_under_36_months",
    "over_36_months_preschool_and_under",
)


def _lookup(age_key: str, jurisdiction: Jurisdiction) -> tuple[int, int, str, str | None]:
    override = _JURISDICTION_OVERRIDES.get(jurisdiction, {}).get(age_key)
    if override:
        return override
    return _NATIONAL[age_key]


def _apply_minimum_two(total: int, total_children: int) -> tuple[int, bool]:
    """Regulation 123(4): a service educating more than one child needs
    at least two educators. Returns (adjusted_total, rule_applied)."""
    if total_children > 1 and total < 2:
        return 2, True
    return total, False


def calculate(payload: RatioRequest) -> RatioResponse:
    """Return the ratio response for the requested mode plus the alternate
    mode's bottom line so the UI can show "in service-wide mode this
    would be X" as a comparison line.
    """
    mode: RatioMode = payload.mode

    totals: list[RatioBreakdown] = []
    per_room_sum = 0  # sum of ceil(children/denom) per band
    service_wide_sum_exact = 0.0  # sum of exact fractions
    notes: list[str] = []

    for key in AGE_KEYS:
        count = getattr(payload, key)
        if count == 0:
            continue
        numerator, denominator, regulation, note = _lookup(key, payload.jurisdiction)
        exact = count * (numerator / denominator)
        band_ceil = math.ceil(exact)
        per_room_sum += band_ceil
        service_wide_sum_exact += exact
        totals.append(
            RatioBreakdown(
                label=LABELS[key],
                children=count,
                ratio=f"{numerator}:{denominator}",
                educators_required=round(exact, 2),
                regulation=regulation,
            )
        )
        if note and note not in notes:
            notes.append(note)

    total_children = sum(b.children for b in totals)
    service_wide_sum = math.ceil(service_wide_sum_exact)

    per_room_adjusted, per_room_rule = _apply_minimum_two(per_room_sum, total_children)
    service_wide_adjusted, service_wide_rule = _apply_minimum_two(service_wide_sum, total_children)

    if mode == "per_room":
        educators_required = per_room_adjusted
        alternate = service_wide_adjusted
        rule_applied = per_room_rule
        notes.insert(
            0,
            "Per-room calculation: each age band ceiled to a whole educator, "
            "then summed. Safer for services that staff rooms by age.",
        )
    else:
        educators_required = service_wide_adjusted
        alternate = per_room_adjusted
        rule_applied = service_wide_rule
        notes.insert(
            0,
            "Service-wide calculation: fractional educators summed across "
            "bands then ceiled once. Only valid for genuine mixed-age settings "
            "where supervision of all bands is maintained at all times "
            "(Regulation 123(2)).",
        )

    if rule_applied:
        notes.append(
            "Minimum of two educators applied under Regulation 123(4): a "
            "service educating more than one child must have at least two."
        )

    if total_children == 0:
        notes.append("No children recorded; ratio does not apply.")

    return RatioResponse(
        educators_required=educators_required,
        alternate_mode_educators_required=alternate,
        minimum_two_educators_rule_applied=rule_applied,
        mode=mode,
        breakdown=totals,
        jurisdiction=payload.jurisdiction,
        notes=notes,
    )
