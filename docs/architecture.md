# Architecture

## Layers

The code is split into three layers with one-way dependencies:

```
routers/        HTTP: request validation, response shaping, nothing else
   |            calls into
   v
services/       Business logic, DB access, external calls
   |            uses
   v
schemas, models Pydantic types for the API, SQLAlchemy for the database
```

Routers take a session via `Depends(get_db)` and pass it down, which is
what lets `dependency_overrides` swap in a test session in the test
harness. A router never runs SQL or calls the model directly, which
keeps route functions short enough to read at a glance and leaves the
business logic testable without going through HTTP.

## Request flow for /ask

```
client
  POST /ask { text, jurisdiction?, centre_id?, rewrite? }
  |
  v
RateLimitMiddleware   per-IP fixed window (/ask, /ask/stream, /retrieval/debug only)
  |
  v
RequestContextMiddleware   request_id, timing, structured log line
  |
  v
ask.ask(payload, db)
  1. jurisdiction = resolve(explicit -> centre -> none)
  2. query_text = rewrite_query(text) if payload.rewrite else text
  3. chunks = retrieve(db, query_text, jurisdiction, floor=0.55)
  4. citations = to_citations(chunks)                 # attach retrieved text
  5. answer = structured_answer(text, context, retrieved=citations)
     - calls Gemini with system + answer_json prompts
     - validates JSON against ComplianceAnswer
     - re-attaches citation text to the model's reference strings
  6. answer.confidence = calibrate(answer.confidence, chunks)
  7. answer.jurisdiction = jurisdiction
  return answer
```

## Streaming flow for /ask/stream

Same resolution and retrieval. Instead of a single structured call, the
backend emits an SSE event stream:

```
event: status      data: { stage: "retrieving" }
event: citations   data: { citations: [...], jurisdiction, rewritten_query }
event: status      data: { stage: "generating" }
event: answer      data: { delta: "..." }    (many, as the model emits)
event: answer      data: { delta: "..." }
...
event: complete    data: ComplianceAnswer     (the final structured object)
```

The frontend renders citations as soon as the `citations` event arrives,
shows the text as the `answer` events stream in, and swaps in the
headline + confidence when `complete` lands.

## Ingest pipeline

```
data/raw/regulations.pdf
  |  pypdf.extract_pages
  v
pages[(number, text)]
  |  chunk_by_regulation (page-by-page, carrying the last regulation number)
  v
chunks[{ content, source_ref, jurisdiction? }]
  |  merge_by_regulation (join split regulations into single chunks)
  v
~342 merged chunks
  |  embed_with_retry (Gemini, cached by SHA-256)
  v
chunks with 768-dim vectors
  |  single INSERT per chunk
  v
Postgres: chunks (content, source_ref, jurisdiction, embedding),
          HNSW cosine index on embedding
```

Everything after chunking is cached. Re-ingesting after a chunking
change only embeds the chunks that actually changed - the rest comes
from `data/embedding_cache.json`.

## Data model

```
centres                 documents                    chunks
---------               -----------------            -----------------
id         PK           id          PK               id          PK
name       idx          title                        document_id  FK -> documents
state  (Jurisdiction)   body                         content
                        source_url                   source_ref
                        created_at                   jurisdiction  idx
                        centre_id    FK              embedding    VECTOR(768), HNSW

eval_runs
----------
id         PK
ran_at     idx
total
passed
notes
cases_json           # per-case results, JSON blob
```

Chunks keep both `source_ref` (e.g. "Regulation 123, page 134") and
`jurisdiction` (nullable). The source reference is what the model cites;
the jurisdiction decides whether the chunk is in scope for a given
query.

## Deployment shape

Backend: Fly.io, machine auto-stops when idle, Postgres on Fly with
`pgvector` extension enabled on the attached `nqs_api` database.

Frontend: Vercel, static build, environment variable `VITE_API_URL`
points at the Fly app.

Streaming works end-to-end because Fly's HTTP service does not buffer
SSE and Vercel is only serving the static client.

## What the frontend reads from the backend

```
Chrome (header)      -> (nothing; preferences are local)
AskPage              -> POST /ask/stream (SSE)
RatioPage            -> POST /ratio (debounced on input)
RetrievalPage        -> POST /retrieval/debug (on submit)
EvalsPage            -> GET /evals, GET /evals/latest
SetupPage            -> (nothing; writes jurisdiction to localStorage)
```

## Trade-offs worth knowing

- **In-memory rate limit.** Scales to one instance. A real deployment
  with more than one Fly machine would need Redis.
- **Gemini free tier.** Rate limits tighten without warning. Cache
  keeps re-ingest cheap, but production should use a paid key.
- **Ingest is manual.** PDFs are ACECQA's; the repo does not redistribute
  them. A fresh clone has to download them and run
  `python -m scripts.ingest`.
