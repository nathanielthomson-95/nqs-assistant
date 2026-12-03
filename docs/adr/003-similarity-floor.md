# ADR-003 - A similarity floor rather than always answering

- **Status**: accepted (Phase 2, Aug 2026); extended with confidence
  calibration in Phase 3
- **Decision maker**: Nathan Thomson

## Context

The retrieval query returns the k nearest chunks by cosine similarity,
always. Nothing stops the top result from being 0.3 similar to the
question, which effectively means "not really related to anything".

If that chunk goes into the context, the model will answer from it, and
it will do so confidently. In a compliance context that failure mode -
confident, wrong, with a citation that sounds authoritative - is worse
than returning nothing.

## Decision

A similarity floor of 0.55. Chunks below the floor are dropped before
being passed to the model. If nothing clears the floor, the model
receives no context at all and is instructed by the system prompt to
answer with an empty citations list and low confidence.

Extended in Phase 3 with a calibration pass: the model's self-reported
confidence is capped by the top retrieval similarity. A "high"
confidence claim backed by a 0.7-similar chunk is downgraded to
"medium"; by anything below 0.65, to "low".

## Consequences

- **The failure mode becomes a refusal**, not a confabulation. On
  questions the corpus does not cover - childcare subsidy, award pay
  rates - the system now declines cleanly.
- **The refusal is honest about its own certainty.** The model's own
  confidence call is not blindly trusted; it is reconciled with what
  retrieval actually found. A reader sees "low confidence" and knows to
  go back to the source.
- **Trade-off**: the floor is a first guess. 0.55 was chosen because it
  cleared the no-corpus questions without dropping the questions the
  corpus answered. It is re-evaluated each time the eval set changes.

## A worked failure that this prevented

Asked for the 24-36 month ratio without a jurisdiction, the system
responded with a refusal that explained why: Regulations 123, 275, 326
and 357 apply in place of one another depending on state and date, and
it could not pick one without knowing which. It named the conflicting
regulations rather than choosing one.

That outcome is correct behaviour on ambiguous input. It is also what
exposed the gap that Phase 3's jurisdiction filter closes (see
[ADR-004](004-jurisdiction-filter.md)).

## Related

- Implementation: `app/services/retrieval.py` (`MIN_SIMILARITY`,
  `calibrate_confidence`)
- System prompt: `prompts/system.md`
