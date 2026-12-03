# Architecture Decision Records

Short records of the choices that shaped this project, written after the
decision was made and the evidence was in. Each ADR captures the
context, the choice, and the trade-offs accepted, so future-me (or
future-us) doesn't have to reconstruct the reasoning from the code.

`decisions.md` in the repo root is the daily log; these are the few
decisions worth lifting out because they still inform how the system
works.

## Index

- [ADR-001 - Postgres with pgvector in place of a dedicated vector DB](001-postgres-pgvector.md)
- [ADR-002 - Structural chunking on regulation boundaries](002-structural-chunking.md)
- [ADR-003 - A similarity floor rather than always answering](003-similarity-floor.md)
- [ADR-004 - Jurisdiction filter over Chapter 7 re-ranking](004-jurisdiction-filter.md)
