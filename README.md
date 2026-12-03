# NQS Assistant

[![tests](https://github.com/nathanielthomson-95/nqs-assistant/actions/workflows/tests.yml/badge.svg)](https://github.com/nathanielthomson-95/nqs-assistant/actions/workflows/tests.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![python](https://img.shields.io/badge/python-3.11-blue.svg)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/typescript-5.6-3178c6.svg)](https://www.typescriptlang.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009485.svg)](https://fastapi.tiangolo.com/)
[![pgvector](https://img.shields.io/badge/pgvector-HNSW-336791.svg)](https://github.com/pgvector/pgvector)

A compliance question-answering tool for Australian early childhood
education and care services. Ask a plain-language question, get an answer
with citations back to the exact regulation, with the chunk text shown
beside the answer so you can check it yourself.

> Centre directors are responsible for compliance with the Education and
> Care Services National Law and Regulations and the seven quality areas
> of the National Quality Standard. In practice that is several hundred
> pages of cross-referencing legislation. The questions that come up on
> the floor are usually specific and urgent: the ratio for an age band in
> this state, whether this qualification counts, how long a record has
> to be kept, when a notification is due. This tool answers them.

<!-- Add a demo GIF here once recorded. See docs/screenshots/RECORDING.md -->

## Quick links

- [What it does](#what-it-does) · [Who it is for](#who-it-is-for) · [Try it locally](#try-it-locally)
- [Architecture](docs/architecture.md) · [Evaluation](docs/evaluation.md) · [Deployment](docs/deployment.md)
- [Architecture Decision Records](docs/adr/)

## What it does

- **Answers plain-language questions** about the National Law, the
  National Regulations and the National Quality Standard.
- **Cites the specific regulation or NQS element** behind every answer,
  with the retrieved text shown in place.
- **Says no cleanly** when the source documents do not contain the
  answer, rather than guessing.
- **Filters by jurisdiction** so Chapter 7 transitional provisions that
  do not apply to your state do not crowd out the base rules.
- **Includes a pure-calculation ratio tool** for the question that comes
  up every day on the floor, with per-state variations under Regulation
  272 and WA transitionals built in.
- **Streams answers** so a three-second model call does not feel broken,
  with citations rendered the moment retrieval finishes.
- **Exposes its retrieval** through a debugger view: see every candidate
  chunk, its similarity, and whether it was kept at the floor.

## Who it is for

Centre directors, nominated supervisors and educational leaders,
particularly in smaller services without a compliance team behind them.
It is designed for someone on their phone, standing in a room, not at a
desk.

## Approach

[Retrieval-augmented generation](https://arxiv.org/abs/2005.11401) over
the source documents rather than a fine-tuned model. In a compliance
context the citation matters as much as the answer: retrieval keeps the
source traceable, so a reader can open the regulation and verify.

**A confident but unsourced answer is worse than no answer.** Everywhere
that principle appears in the code - the 0.55 similarity floor, the
confidence calibration that caps claims above the model's pay grade,
the refusal path with an empty citations list - the design choice was
to accept a "do not know" instead of a confident wrong answer.

## Results

Eval accuracy: **28 to 29 of 29** eval questions, up from 22 at baseline.

The 29-question set covers ratios, space requirements, record keeping,
qualifications, notification timeframes and policies, plus three
questions the corpus deliberately cannot answer, which the system is
expected to decline rather than answer from training data.

Expected answers were verified against the source PDF rather than the
system's own output. **Every gain came from retrieval quality.** The
model and the prompt were not the problem, and would have been the
wrong things to tune without the evaluation set pointing at retrieval.

| Change                                             |      Score |
| -------------------------------------------------- | ---------: |
| Baseline                                           |      22/29 |
| Retrieve 8 chunks rather than 5                    |      24/29 |
| Carry regulation numbers across page breaks        |      25/29 |
| Merge regulations split across pages               | 28 to 29/29 |

Scores vary by a question or two between runs, so the figure is a range,
not a point. The suite is now saturated and would need harder cases to
measure further change. See [docs/evaluation.md](docs/evaluation.md) for
how it is run and what counts as passing.

## Architecture

```
          +------------------+          +-----------------------+
          |  React + Vite    |  SSE     |  FastAPI (uvicorn)    |
          |  TS + Tailwind   | <------> |  router / service /   |
          |  mobile-first    |  JSON    |  schema separation    |
          +---------+--------+          +------+----------+-----+
                    |                          |          |
                    |                       embedding  rewrite
                    |                      (Gemini)   (Gemini)
                    |                          |
                    v                          v
          Set jurisdiction            +---------------------+
          Ask / Ratio / Debug / Evals |  PostgreSQL 16      |
                                      |  pgvector, 768-dim  |
                                      |  HNSW cosine        |
                                      +---------------------+
```

More detail, including the ingest pipeline and the chunking choices, is
in [docs/architecture.md](docs/architecture.md).

## Try it locally

### Prerequisites

- Python 3.11, Node.js 20, Docker Desktop
- A Gemini API key (free tier is fine): https://aistudio.google.com/

### One-shot

```bash
git clone https://github.com/nathanielthomson-95/nqs-assistant
cd nqs-assistant
cp .env.example .env            # add your GEMINI_API_KEY
docker compose up -d db         # Postgres with pgvector
python -m venv .venv && source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head

# Ingest the source regulations (PDFs go in data/raw/, see below)
python -m scripts.ingest data/raw/regulations.pdf "National Regulations"

# Run the API
uvicorn app.main:app --reload

# In another terminal
cd frontend
npm install
npm run dev
```

Frontend at http://localhost:5173, API at http://localhost:8000,
interactive OpenAPI at http://localhost:8000/docs.

### Source documents

The National Regulations PDF lives in `data/raw/` which is gitignored.
PDFs are ACECQA's documents, not ours to redistribute. Download from
[ACECQA](https://www.acecqa.gov.au/nqf/national-law-regulations) and
place in `data/raw/regulations.pdf` before ingesting.

## API

| Route                | Verb | Purpose                                                     |
| -------------------- | ---- | ----------------------------------------------------------- |
| `/health`            | GET  | Liveness, DB status, uptime, version                        |
| `/stats`             | GET  | Corpus counts: chunks, chunks with embeddings, by jurisdiction |
| `/ask`               | POST | Structured answer with citations                            |
| `/ask/stream`        | POST | Same, streamed as Server-Sent Events                        |
| `/ratio`             | POST | Pure calculation, no model call                             |
| `/retrieval/debug`   | POST | Every candidate + similarity + kept-flag                    |
| `/evals`             | GET  | Recorded eval history                                       |
| `/evals/latest`      | GET  | Per-case detail of the most recent run                      |
| `/centres`           | CRUD | Named centres with a jurisdiction                           |
| `/documents`         | CRUD | Ingested document index                                     |

Full OpenAPI at `/docs` once the server is running.

## Stack

| Layer          | Choice                                       | Why                                                                                 |
| -------------- | -------------------------------------------- | ----------------------------------------------------------------------------------- |
| API            | FastAPI, uvicorn                             | Mature, async-friendly, typed by default, OpenAPI for free                          |
| Data           | PostgreSQL 16 + pgvector (HNSW, cosine)      | One database for everything; vector search without a second service                 |
| Model          | Google Gemini `gemini-3.1-flash-lite`        | Free tier covers development; swapping is a one-file change in `app/services/llm.py` |
| Embeddings     | `gemini-embedding-001` at 768 dimensions     | Under HNSW's 2000-dim cap; quarter the storage with no measurable quality loss      |
| Frontend       | React 18, Vite, TypeScript, Tailwind         | Fast dev loop, tiny bundle, considered mobile-first styling                         |
| Migrations     | Alembic                                      | Each schema change versioned and reversible, lives in git alongside the code        |
| Deploy         | Fly.io (API), Vercel (frontend)              | Free tier for both; `fly.toml` and `vercel.json` in-repo                            |
| CI             | GitHub Actions                               | pytest + typecheck + lint + vitest + docker build on every push                     |

See [docs/adr/](docs/adr/) for the reasoning behind the pointed choices.

## Contributing

Issues welcome, especially on the eval set (harder questions please) and
jurisdictional variations. Pull requests should keep the tests green and
include a line in `decisions.md` if the change is one future-me will
want the reasoning for.

## Licence

[MIT](LICENSE).

Source documents are the work of ACECQA and remain theirs. Nothing in
this repo is a substitute for reading the regulations or seeking advice
from your regulatory authority.
