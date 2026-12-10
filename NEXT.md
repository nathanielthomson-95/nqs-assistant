# Next session

Short breadcrumb for picking the project up without hunting. The strategic plan lives in `roadmap.md`; this file is just "where I left off".

## Where we are (as of 2026-12-10)

- Precedent desktop v0.2.2 shipped end to end (backend + signed installer + auto-update)
- QIP module Session 1 complete: `qip_goals` table, `/qip/goals` CRUD, list + new + detail pages, Target icon in sidebar at shortcut Q
- Field feedback is active: Facebook posts and emails to a few services out, awaiting responses
- Roadmap committed at `roadmap.md`, organised by priority across three tracks (Build / Validate / Platform)

## Next session: QIP Session 2a — pattern-surfacing assist

The first time Precedent earns its keep by saying "here is something you might want to work on" without the educator starting from a blank page.

**Hard ethical rule.** The assist suggests candidate QIP goals with reasons. It never writes the goal itself. The reasoning must be visible so educators (and later, assessors) can see why a pattern was flagged.

**Shape**

- Backend endpoint `POST /qip/suggest` that reads the service's reflections (filtered by recency and framework coverage), asks Gemini for candidate QIP goal patterns, returns structured suggestions each carrying: proposed title, QA, kind (strength or improvement), a reason that quotes the specific reflections, and the reflection IDs it drew from
- Frontend panel on the QIP list page: "Suggestions from your reflections" with a "Scan" button. Each suggestion is a card with "Use as draft" (prefills the New QIP form) and "Dismiss"
- Dismissed suggestions do not come back on the next scan (local state in zustand or tauri-sql for now; durable storage later)
- Retry logic on 429/503 that already proved itself in the reflections assist

**Design calls worth getting right before coding**

- How recent is "recent"? Default to last 60 days of reflections, with a slider in the panel
- Minimum reflections needed before a suggestion is credible? Probably 3 for a pattern claim
- How to show the reason? Quoted snippets with reflection IDs clickable to open the source
- What to do if Gemini returns a bad pattern (overreaching, generic)? The reason must be specific; vague-reason suggestions get filtered server-side before returning

## How to run locally

```powershell
# Backend
cd C:\Users\Nathan\dev\nqs-assistant
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload

# Desktop (separate terminal)
cd C:\Users\Nathan\dev\nqs-assistant\desktop
npm run tauri dev
```

## Git workflow

```
git switch -c feat/qip-suggest
git status
git add .
git commit -m "feat(qip): pattern-surfacing assist"
git push -u origin feat/qip-suggest
```

Then PR on GitHub, read the diff, merge, delete the branch, back to main.

## Rules worth keeping

- `pip freeze > requirements.txt` immediately after any `pip install`
- `pytest` locally before every push
- Backend migration lands automatically on Fly via `alembic upgrade head` in Dockerfile; no manual step
- Desktop version bumps live in both `desktop/src-tauri/tauri.conf.json` and `desktop/package.json`, then tag `vX.Y.Z` triggers signed-release build
- Add an ADR when a decision is one future-me will want the reasoning for
