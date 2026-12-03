# ADR-002 - Structural chunking on regulation boundaries

- **Status**: accepted (Phase 2, Aug 2026)
- **Decision maker**: Nathan Thomson

## Context

RAG systems typically chunk source text on fixed-size windows with
overlap. It is the default advice because it works for prose that has
no explicit structure to exploit.

Regulations are not prose like that. The Education and Care Services
National Regulations are a numbered list of regulations with headings
and sub-clauses. A fixed-size window will routinely cut a regulation in
half, and the citation anchored to that chunk will be a page number that
means nothing to anyone.

## Options

1. **Fixed-size windows** (e.g. 800 tokens, 150 overlap). Simple, agnostic.
2. **Structural chunking on regulation boundaries.** Each regulation
   becomes one chunk; the source reference is the regulation number.

## Decision

Structural chunking. A fixed-size baseline was written first to confirm
the failure mode, then replaced.

## Consequences

- **Citations are regulation numbers**, not page numbers. "Regulation
  123, page 134" is readable by someone with the source open; "page 134"
  alone is not.
- **The chunker has to deal with page breaks.** Regulations run across
  pages; the continuation text on the next page has no heading.
  Resolved by carrying the last seen regulation number forward across
  page boundaries and capturing the leading text.
- **Numbered list items inside regulations** look like regulation
  headings to the regex. Resolved by tracking the highest regulation
  number seen and rejecting any heading numbered below it (regulation
  numbers only ever ascend through the document).
- **Trade-off accepted**: Regulation 1 is titled "Title". The heading
  regex requires at least ten characters of title to avoid matching list
  items like "2 Fire.", so Regulation 1 falls into a page-level chunk.
  Loosening the rule brings the false matches back and nothing in the
  eval set depends on Regulation 1.
- **Chunks split across pages stayed as two chunks** at first, which
  hurt citation accuracy. Merging chunks that share a regulation number
  into one reduced 566 extracted chunks to 342 stored chunks, and added
  four more passing eval cases.

## Evidence

| Change                                        |      Score |
| --------------------------------------------- | ---------: |
| Baseline (retrieval, fixed-size)              |      22/29 |
| Retrieve 8 chunks rather than 5               |      24/29 |
| Carry regulation numbers across page breaks   |      25/29 |
| Merge regulations split across pages          | 28 to 29/29 |

Every gain above baseline came from retrieval quality - that is,
chunking quality. The model and the prompt were never the problem.

## Related

- Implementation: `app/services/ingest.py`
- Tests: `tests/test_ingest.py`
