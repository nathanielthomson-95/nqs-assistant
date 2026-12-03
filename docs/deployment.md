# Deployment

The production shape is **Fly.io** for the API (cheap, scales to zero,
Sydney region) and **Vercel** for the frontend (free tier, global edge).

The whole thing runs comfortably on free tiers for a portfolio demo.
Paid tiers would kick in if the service were real.

## Backend on Fly

### One-time setup

```bash
# Install flyctl, then:
fly auth signup

# Create the app, don't deploy yet
fly launch --no-deploy --name nqs-api --region syd

# Postgres with pgvector in the same region
fly postgres create --name nqs-db --region syd --initial-cluster-size 1
fly postgres attach nqs-db -a nqs-api

# Turn on pgvector (one-time)
fly postgres connect -a nqs-db -d nqs_api -c "CREATE EXTENSION IF NOT EXISTS vector"

# Set the secret
fly secrets set GEMINI_API_KEY=AIza... -a nqs-api

# Deploy
fly deploy -a nqs-api
```

### What Fly runs

The Dockerfile in the repo root is a two-stage build. The runtime stage
runs as `app` (uid 10001), listens on 8080, and includes a healthcheck
hitting `/health`. The CMD runs `alembic upgrade head` before starting
uvicorn, so each deploy applies any new migration.

### What the running app needs

| Env var                | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `DATABASE_URL`         | Set by `fly postgres attach`                                          |
| `GEMINI_API_KEY`       | Required. From Google AI Studio                                       |
| `CORS_ORIGINS`         | Comma-separated. Must include the Vercel URL for streaming to work   |
| `ENVIRONMENT`          | `production`                                                          |
| `LOG_FORMAT`           | `json`                                                                |
| `RATE_LIMIT_PER_MINUTE`| Default 30; lower if the Gemini quota is tight                        |

Non-secret values are in `fly.toml` under `[env]`. Secrets go via
`fly secrets set`.

### Ingesting the corpus in production

Fly does not ship the source PDFs in the image (they are gitignored),
so the production database starts with no chunks. Two options:

1. **Ingest once from a local machine** against the production
   database, with `DATABASE_URL` pointed at the Fly Postgres and the
   PDF on disk. Cheapest.
2. **Ingest via `fly ssh console`**, after uploading the PDF with
   `fly sftp`. Needs more disk than the default machine ships with.

Option 1 is what the project uses.

## Frontend on Vercel

```bash
# From the frontend/ folder
vercel --cwd frontend

# Set the backend URL
vercel env add VITE_API_URL
# Enter: https://nqs-api.fly.dev
```

`frontend/vercel.json` configures the SPA rewrite (everything falls
through to `/index.html`) and adds a small set of security headers.

Deploys happen on every push to main once Vercel is linked to the
repo; local `vercel` CLI is only needed for the first setup.

## CI that deploys

`.github/workflows/deploy.yml` deploys the API on every push to `main`.
It only runs when the GitHub repository variable `DEPLOY_ENABLED` is
`true` and the secret `FLY_API_TOKEN` is set, so a fork or a clone
without those does not fail CI.

To enable:

```bash
# in the repo settings, add:
#   Variables: DEPLOY_ENABLED=true
#   Secrets:   FLY_API_TOKEN=$(fly auth token)
```

Frontend deploys are Vercel's own - no GitHub Action for them.

## Streaming

End-to-end SSE needs two things: Fly's HTTP service does not buffer
small chunks (it does not, by default), and nothing in front of the
backend holds the response until EOF. Vercel is only serving the
static client, so there is no proxy to worry about between the browser
and Fly.

If a deploy adds a CDN in front of the API, check that it does not
buffer. CloudFront's default configuration does, for example.

## Costs

On the free tiers at the time of writing:

- Fly machine: $0 while scaled to zero; small per-second cost while
  handling a request.
- Fly Postgres: single-node `shared-cpu-1x@256mb`, free up to 3 GB.
- Vercel: free static hosting, ample bandwidth for a demo.
- Gemini AI Studio: free tier covers development volume.

A real deployment with real users would move Gemini to a paid key
first (free-tier rate limits tighten without notice) and Postgres to
a production tier second.
