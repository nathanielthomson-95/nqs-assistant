# NQS Assistant - frontend

React + Vite + TypeScript + Tailwind. Mobile-first. Talks to the FastAPI
backend over fetch, with the long-running /ask call served as SSE for a
streaming UI.

## Running locally

Backend first (from the repo root):

```powershell
docker compose up -d
.venv\Scripts\activate
alembic upgrade head
uvicorn app.main:app --reload
```

Then this folder:

```bash
npm install
npm run dev
```

Opens on http://localhost:5173. The dev server proxies `/api/*` to
http://localhost:8000, so no CORS setup is needed in development.

## Build

```bash
npm run build        # production bundle in dist/
npm run preview      # serve the built bundle locally
```

## Environment

The only runtime variable is the API base URL:

```
VITE_API_URL=https://nqs-api.fly.dev    # production
```

Unset in dev, so the proxy handles it.

## Pages

- **/** - the main ask screen, streaming answers with progressive citation reveal.
- **/setup** - jurisdiction picker. Shown on first visit, reachable from the header.
- **/ratio** - pure educator-to-child calculator, no model call.
- **/retrieval** - retrieval debugger: cosine similarity for every candidate, kept vs dropped at the floor.
- **/evals** - history of eval runs, with per-case detail of the latest one.
