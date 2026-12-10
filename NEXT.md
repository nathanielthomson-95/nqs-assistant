# Next session

Short breadcrumb for picking the project up without hunting. The strategic plan lives in `roadmap.md`; this file is just "where I left off".

## Where we are (as of 2026-12-10 evening)

- Precedent desktop v0.3.0 shipped end to end
- QIP module Session 1 and Session 2a both complete and live
- Pattern-surfacing assist in production: reads reflections, surfaces candidate goals with auditable quoted reasons, respects fingerprint + source-reflection-overlap dedupe
- Framework-tag auto-inherit live: when you use a suggestion as a draft, the union of tags from cited reflections pre-populates the goal's Link-to-framework section
- Evidence auto-attach live: cited reflections become reflection-kind evidence on the created goal, clickable through to the source
- First-time wizard live at `/qip/wizard`: 3 steps, no AI, skip anywhere, blank by design
- Completeness indicator live: red dot when any Reg 55 body field is empty, green when all four have content
- Reflection attachments visible from QIP evidence click-through: landed in this same session, small UI pass
- Field feedback active: Facebook posts and Little Saints email are out, awaiting responses

## Next session: Observations module

The missing bottom of the V2 data stack. Right now Reflections sits on top of nothing visible; educators have no fast-capture flow for raw moments during the day. Observations fills that gap.

**Shape**

- New `observations` table (lightweight: body, author, observed_on, children, duration_minutes, setting, centre_id). No framework tags (raw capture; tagging happens at promotion).
- CRUD at `/observations` plus `POST /observations/{id}/promote` that creates a fresh reflection pre-filled with observation body/children/date and sets `promoted_from_observation_id` on the reflection
- New sidebar entry under Workspace between Ratio and Reflections (reads left to right: raw → processed → plan)
- New pages: `/observations`, `/observations/new`, `/observations/:id`
- Observation detail carries a "Promote to reflection" button

**Design calls already locked in**

- Observations are raw, tag-free
- Promote creates a new reflection, does not consume or delete the observation
- Fast capture: new-page form opens with cursor on body, saves with just body + date

**Starting work next session**

Scaffold the backend first (migration + model + schemas + service + router + tests), then the desktop UI (list + new + detail + sidebar entry + routes).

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
git switch -c feat/observations
git status
git add .
git commit -m "feat(observations): ..."
git push -u origin feat/observations
```

Then PR on GitHub, read the diff, merge, delete the branch, back to main. Bump `tauri.conf.json` + `package.json` to the next version and tag to trigger the signed release build.

## Rules worth keeping

- `pip freeze > requirements.txt` immediately after any `pip install`
- `pytest` locally before every push
- Backend migration lands automatically on Fly via `alembic upgrade head` in Dockerfile; no manual step
- Desktop version bumps live in BOTH `desktop/src-tauri/tauri.conf.json` and `desktop/package.json`; tag `vX.Y.Z` triggers signed-release build
- Add an ADR when a decision is one future-me will want the reasoning for
