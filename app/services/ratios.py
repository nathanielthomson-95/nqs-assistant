"""Educator-to-child ratio calculator.

Pure calculation, no model call. The numbers sit under Regulation 123 of
the Education and Care Services National Regulations, with Victorian and
WA transitional variations for 36 months and over that live in Chapter 7.

The design decision this encodes is important: a director on the floor
should not need to ask a language model what their ratio is. If they can
tell the system how many children they have of each age, the answer is a
rule, not an inference. The model is reserved for the questions that
genuinely need interpretation.
"""
from __future__ import annotations

import math

from app.schemas import Jurisdiction, RatioBreakdown, RatioRequest, RatioResponse

# (numerator, denominator, regulation, note) per age band per jurisdiction.
# The bulk of jurisdictions share the national ratios; variations are below.
_NATIONAL = {
    "under_24_months": (1, 4, "Regulation 123(1)(a)", None),
    "over_24_under_36_months": (1, 5, "Regulation 123(1)(b)", None),
    "over_36_months_preschool_and_under": (1, 11, "Regulation 123(1)(c)", None),
}

# Victorian variation under Regulation 272 (preschool programs) is the common
# example cited; WA and some phase-in provisions appear in Chapter 7. These
# values match the live regulations and are the ones most often asked about
# in Phase 3. A fuller lookup belongs in a data file once more variations
# are added.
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


def _lookup(age_key: str, jurisdiction: Jurisdiction) -> tuple[int, int, str, str | None]:
    override = _JURISDICTION_OVERRIDES.get(jurisdiction, {}).get(age_key)
    if override:
        return override
    return _NATIONAL[age_key]


def calculate(payload: RatioRequest) -> RatioResponse:
    """Minimum educators required for a snapshot of a room.

    Rounds up: half an educator does not exist. The minimum-two-educators
    rule from Regulation 123(4) (when more than one child is being
    educated) is applied as a floor on the total, not per age band.
    """
    totals: list[RatioBreakdown] = []
    educators_total_exact = 0.0
    notes: list[str] = []

    for key in ("under_24_months", "over_24_under_36_months", "over_36_months_preschool_and_under"):
        count = getattr(payload, key)
        if count == 0:
            continue
        numerator, denominator, regulation, note = _lookup(key, payload.jurisdiction)
        required = count * (numerator / denominator)
        educators_total_exact += required
        totals.append(RatioBreakdown(
            label=LABELS[key],
            children=count,
            ratio=f"{numerator}:{denominator}",
            educators_required=round(required, 2),
            regulation=regulation,
        ))
        if note and note not in notes:
            notes.append(note)

    total_children = sum(b.children for b in totals)
    educators_required = math.ceil(educators_total_exact)

    two_rule_applied = False
    if total_children > 1 and educators_required < 2:
        educators_required = 2
        two_rule_applied = True
        notes.append(
            "Minimum of two educators applied under Regulation 123(4): a "
            "service educating more than one child must have at least two."
        )

    if total_children == 0:
        notes.append("No children recorded; ratio does not apply.")

    return RatioResponse(
        educators_required=educators_required,
        minimum_two_educators_rule_applied=two_rule_applied,
        breakdown=totals,
        jurisdiction=payload.jurisdiction,
        notes=notes,
    )
