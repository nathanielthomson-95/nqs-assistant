# ADR-001 - Postgres with pgvector in place of a dedicated vector database

- **Status**: accepted (Phase 2, Aug 2026)
- **Decision maker**: Nathan Thomson

## Context

The retrieval layer needs a similarity search over a few hundred to a
few thousand regulation chunks. Vector databases exist for exactly
this - Pinecone, Qdrant, Weaviate, Chroma - and the common advice for
RAG projects is to pick one.

The project also has a regular relational schema: centres, documents,
chunks with foreign keys, eval runs, future user accounts. Postgres is
already in the stack for that part.

## Options

1. **A dedicated vector database** alongside Postgres. Two services, two
   backup stories, two sets of credentials, and chunk-to-document joins
   have to be done in application code.
2. **pgvector in the existing Postgres.** One service, one schema,
   joins stay in SQL.

## Decision

pgvector in the existing Postgres.

## Consequences

- **Fewer moving parts.** One database to install, migrate, back up and
  monitor. The ingest script writes chunks with their embeddings in a
  single transaction, with the foreign key to the parent document
  enforced by the schema.
- **One language for queries.** Filter joins (jurisdiction tag, centre
  scoping, document id) compose with the vector search in SQL, rather
  than being pulled back and filtered in Python.
- **HNSW cosine index** gets us sub-10ms retrieval against 442 chunks
  with a cosine operator (`<=>`) that reads naturally in the query.
- **Trade-off**: at the scale where a dedicated vector DB wins on
  latency, replication or indexing features, we would migrate. For a
  single regulatory corpus this is not that scale.

## Evidence

Testing the retrieval query directly showed the right regulation
returned at 0.86 similarity with four relevant neighbours between 0.79
and 0.82, in under 10 ms. The eval set reached 28-29/29 on top of this
substrate without any retrieval change that a dedicated vector DB would
have enabled.

> "I used the database I already had" is a better engineering answer
> than "I added a service".

## Related

- Migration: `alembic/versions/ea63b2438122_add_embedding_column_to_chunks.py`
- Index: `alembic/versions/d9dd08fae640_add_hnsw_index_on_chunk_embeddings.py`
