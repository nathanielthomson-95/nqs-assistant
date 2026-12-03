# ADR-004 - Jurisdiction filter over Chapter 7 re-ranking

- **Status**: accepted (Phase 3, Dec 2026)
- **Decision maker**: Nathan Thomson

## Context

Chapter 7 of the National Regulations carries jurisdiction-specific
transitional provisions. Regulations 275, 326 and 357 are near-semantic
duplicates of base Regulation 123 but apply in different states and
phases. When asked about a ratio, the embedding query cannot tell them
apart on content alone: cosine similarity between a question about
educator-to-child ratios and Regulations 123 / 275 / 326 / 357 is close
to indistinguishable.

The earliest-eval failure that mattered was this exact mode. Asked for
the 24-36 month ratio, the system returned 1:4 (Regulation 275's
Victorian variant) instead of 1:5 (Regulation 123, which applies in
most jurisdictions now). Confident wrong answer.

## Options

1. **Re-rank at answer time.** Retrieve more candidates, then re-rank
   with a classifier or a rule that prefers base regulations over
   Chapter 7 unless a jurisdiction is specified.
2. **Filter at retrieval time.** Tag each chunk with its jurisdiction at
   ingest and filter the SQL query against the centre's state.

## Decision

Filter at retrieval time.

Chunks from Chapter 7 get a `jurisdiction` tag; chunks from the base
regulations get NULL. The retrieval query keeps NULL plus the requested
state, excluding chunks tagged to any other state before the k limit is
applied.

## Why this over re-ranking

- **Cheaper at query time.** No second call, no ML model doing a
  classification.
- **The filter composes with the k limit.** A NSW query cannot be
  crowded out of the k=8 slots by seven Victorian chunks.
- **The tag lives on the data, not the pipeline.** A new state-specific
  regulation added to the corpus gets its tag at ingest and works for
  every query thereafter.
- **No jurisdiction specified** still works: NULL chunks (the base
  regulations) are always kept. The system behaves as it did before
  this ADR, which is the right fallback.

## Consequences

- **Re-ingest required.** Chunks ingested before Phase 3 have no
  jurisdiction tag and need a re-run with the updated chunker. The
  migration handles the schema change, but the backfill is a script
  run, not automatic.
- **The tag has to be accurate.** The ingest pipeline determines
  jurisdiction from the source structure (Chapter 7 headings carry
  state identifiers). Wrong tagging would silently crowd out correct
  answers.
- **Harder eval cases are now available.** Before the filter, a
  jurisdiction-sensitive question could only test refusal behaviour.
  With the filter, we can score "right answer per state" as a separate
  dimension.

## Related

- Migration: `alembic/versions/b7e1a2c3d4f5_add_jurisdiction_and_eval_runs.py`
- Implementation: `app/services/retrieval.py` (`_retrieve_rows`
  jurisdiction clause)
- Resolution: `app/services/jurisdiction.py` (explicit -> centre -> none)
