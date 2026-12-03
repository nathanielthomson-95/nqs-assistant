# Next session

- docker compose up -d
- Activate .venv, then alembic upgrade head
- First deploy to Fly: fly launch --no-deploy --name nqs-api --region syd
- See docs/deployment.md for the one-time setup commands
- Record a demo GIF, drop it in docs/screenshots/, link from README (see RECORDING.md)

## What just landed (Phase 3 + 4 + portfolio polish)

API
- Headline field, Citation objects carrying retrieved text and similarity
- Jurisdiction tag on every chunk, filter at retrieval time
- POST /ratio, pure calculation with Chapter 7 jurisdiction overrides built in
- POST /ask/stream, Server-Sent Events, progressive UI reveal
- POST /retrieval/debug, every candidate + similarity + kept-flag
- GET /health, GET /stats, GET /evals, GET /evals/latest
- Query rewriting (opt-in): expand terse wording into regulation vocabulary
- Confidence calibration: top similarity caps the model's self-reported confidence
- Structured JSON logging, request IDs, per-IP rate limit on model endpoints
- CORS
- Fixed the duplicate embed() function, fixed the "Respend" typo in prompts/answer_json.md

Frontend
- Vite + React + TS + Tailwind + Zustand, mobile first
- /setup (jurisdiction picker), /ask (streaming), /ratio (debounced calc),
  /retrieval (debugger), /evals (history + per-case detail)
- Dark mode, auto/light/dark cycle, respects prefers-color-scheme
- SSE client built on fetch + ReadableStream (EventSource has no POST support)
- Accessibility: focus-visible, aria-live for streaming region, labelled controls

Deployment
- Multi-stage backend Dockerfile, non-root runtime, healthcheck
- docker-compose with the api image, optional frontend profile
- fly.toml targeting Sydney, scale-to-zero
- vercel.json for the frontend
- Enhanced CI: backend tests + frontend typecheck/lint/test/build + docker build
- deploy workflow (opt-in via DEPLOY_ENABLED + FLY_API_TOKEN)

Docs
- README rewrite: badges, quick links, architecture ASCII, results table, API table
- docs/architecture.md: layers, request flow, ingest, data model, deploy shape
- docs/evaluation.md: suite, variance, saturation, lessons kept
- docs/deployment.md: Fly + Vercel step by step
- docs/adr/: four decisions pulled out of decisions.md
- docs/screenshots/RECORDING.md: the GIF shot list
- CONTRIBUTING.md

## Known, deferred

- Eval set saturated at 28-29/29. Harder cases needed: multi-regulation
  answers, jurisdictional overrides (now scorable thanks to the filter),
  false-premise questions.
- Regulation 1 is titled "Title", too short for the heading pattern, so
  it falls into a page-level chunk. Deliberate trade-off.
- Chunks ingested before Phase 3 do not have a jurisdiction tag. Re-ingest
  to tag Chapter 7 chunks properly.
- The in-memory rate limit does not scale past one Fly machine. Redis if
  that ever matters.

## Rules worth keeping

- pip freeze > requirements.txt immediately after any pip install
- pytest locally before every push
- Make a new ADR when a decision is one future-me will want the reasoning for

## Git workflow reminder

git switch -c feat/some-name
git status
git add .
git commit -m "..."
git push -u origin feat/some-name
PR on GitHub - Read diff - Merge - Delete branch
git switch main
git pull
