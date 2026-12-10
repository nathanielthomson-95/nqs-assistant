# Precedent roadmap

Last updated: 2026-12-10 (Precedent desktop v0.2.2 shipped, QIP module Session 1 complete).

## How this document works

Organised by **priority and relevance**, not by phase or feature area. Items at the top move the project forward most, right now. The V1 to V4 tiers (see "The long picture" at the bottom) are still the backbone, but priority cuts across them.

Three tracks run in parallel:

- **Build** — new features, modules, integrations
- **Validate** — getting what's built in front of real educators and learning from what comes back
- **Platform** — architectural debt and infrastructure that unlocks future work

Build without Validate means guessing. Validate without Platform means the thing people like cannot scale to them.

---

## Now (next 1 to 3 sessions)

### 1. Field feedback loop — Validate

The single biggest unknown right now is whether real educators find any of this useful. Everything else on this list is an educated guess until Little Saints or an ECE group opens the app.

**What this looks like**

- Draft and post the ECE Facebook post (Supporting Early Childhood Educators Australia, ECT Hub, ECE Leadership groups)
- Draft the email to Little Saints Warragul asking Rori's room for feedback — three framings, four asks (reactions, features, pain points, beta list), honest "been in your shoes" framing
- Build a lightweight in-app feedback intake: a "Send feedback" button in the sidebar that writes to a `/feedback` endpoint, so what educators send comes back structured rather than scattered across email and messenger

**Why first.** Every week you build before this is a week of design debt accumulating against what you imagine educators want versus what they actually need. The feedback intake also means feedback is captured against the specific module someone was looking at when they clicked it.

### 2. QIP Session 2 — Build

Finishes the story educators would expect to see on first use. Right now the QIP module is competent but silent; Session 2 makes it earn its keep.

- **Pattern-surfacing assist** — reads your existing reflections, suggests candidate QIP goals with reasons ("You've written four reflections about outdoor risk-taking in the last month. Consider a QA3 improvement goal around physical environment risk-benefit.") Draft only; never writes the goal
- **Framework-tag auto-inherit** — when you link a reflection as evidence on a QIP goal, its NQS/EYLF tags propagate to the goal (with a review step)
- **First-time wizard** — services starting their QIP from zero get a short guided path: pick one strength per QA and one improvement priority. Ends with a near-complete QIP they then refine

### 3. Observations — Build

Named in the original V2 brief but still not built. Observations feed reflections feed QIP goals — it's the missing bottom of the V2 stack. Without it, educators start their day with no clear landing pad for the thing they're actually doing (watching children).

A simple, fast capture flow: who, what happened, which children, optional tags. Then a "Make this a reflection" button that pre-fills a Reflection with the observation as context.

---

## Soon (next few weeks)

### 4. QIP Session 3 — Build

- **ACECQA-template PDF export** — the "I can show my director" moment. Produces a PDF in the exact layout A&R assessors expect
- **Stale-goal nudges** — gentle, in-app only, never email (which reads as nagging). A goal with no progress note in 60 days gets a small "still relevant?" prompt
- **Exceeding themes self-check UI** — walks the service through the three themes for each QA and checks whether their claims are backed by evidence
- **Service philosophy settings record** — captures the service's philosophy and vision once, so framework-adjacent features can reference it

### 5. Consent-tracked Children table — Platform

Currently Children is a free-text field on reflections. For a pilot with real services we need:

- A `children` table with consent flags (photo, portfolio inclusion, external sharing)
- Enrolment start/end dates (so historical reflections stay valid even after a child leaves)
- A simple management UI for the director
- Privacy policy copy in Settings explaining what's stored

Flagged as deferred when we shipped the portfolio PDF. Without it we cannot ship to a pilot ethically.

### 6. Learning stories — Build

Educators already write these. A dedicated flow (photo + narrative + framework tags) that exports cleanly for families means Precedent earns a daily place in their workflow, not just a weekly or monthly one.

---

## Later (V3 and beyond)

### 7. Auth and multi-user — Platform

V3 (team coordination) depends on this. Current Precedent assumes one user. To move past that:

- Centres as first-class entities (currently a loose field)
- User accounts with roles (educator, educational leader, director, approved provider)
- Multi-user data model (reflections owned by educators, QIP owned by the centre, visibility rules)
- Session management on the Tauri side and the backend

Non-trivial. One good weekend plus follow-up rather than a session.

### 8. State frameworks beyond VEYLDF — Build

The scope originally covered all states. Each state adds its own regulations, policies and sometimes frameworks (QKLG in QLD, for instance). Each is a small ingestion job plus eval set.

Priority order worth debating: NSW (biggest market), then QLD, WA, SA, TAS, ACT, NT.

### 9. Interop with existing tools — Build

Services are stuck with Storypark, Xplor, Kidsoft etc. The ask is not "switch to us", it is "let us supplement what you already have". Import-only to start:

- Import observations from Storypark exports
- Import children and families from Xplor exports
- Import programming from Kidsoft

Export last, once educators trust us with their data.

### 10. Program evaluation — Build

How does a service know its program worked? A dedicated flow that references philosophy, planned program, observed outcomes and children's voice, over a defined period (term, year).

### 11. Floor book export — Build

Floor books are the collaborative physical learning records many services keep. A clean export from reflections and learning stories linked to a theme or inquiry. Prints to A3.

### 12. ILPs (Individual Learning Plans) — Build

Required for children with additional needs. A structured ILP flow that pulls from reflections and observations tagged to that child.

---

## Ongoing (parallel tracks)

### Monetisation thinking

Not a build yet, a decision. Options worth being honest about:

- Free forever, PhD research project only
- Per-service subscription (cheap, under $50/month, aimed at single-service providers)
- Freemium (individuals free, services pay)
- Service-funded (one centre funds it; rest use it free)

The pilot period (post field feedback) is when this becomes a real decision. Not sooner.

### Portfolio and PhD narrative

The project doubles as the preliminary research artefact for the Torrens Professional Doctorate (EdTech) application. Keep the story intact:

- Decisions log updated with reasoning (not just what changed)
- Screenshots and demo GIFs kept current as modules land
- README reflects the current state, not the state when the last Phase shipped

### Platform debt not yet urgent

- Rate limit in memory; does not scale past one Fly machine (Redis if needed)
- Chunks ingested before Phase 3 lack jurisdiction tags; re-ingest
- Observations / learning stories / ILPs / floor books share a lot of structural DNA with reflections. Worth a refactor into a shared "educator notes" primitive once we have three of them, not before
- Cargo.toml version is 0.1.0; harmless but drifts from the actual app version

---

## The long picture (V1-V4, still the backbone)

- **V1** — director and compliance team tool. Essentially done
- **V2** — educator workload lever (reflections, programming, framework linking, observations, QIP, learning stories, ILPs). Well under way; most of "Now" and "Soon" sit here
- **V3** — team coordination (multi-user, mentoring, induction). Blocked on auth
- **V4** — research platform and ecosystem (PhD data collection, interop with the ECE tool landscape)

---

## How to keep this current

- Update "Last updated" at the top whenever the roadmap moves
- When something ships, move it out of its track into a short "Just shipped" note at the top of the "Now" section, then into decisions.md on the next update
- When a Validate activity surfaces a real finding, write it into the relevant Build item as a constraint or rethink — not as a loose note
- When you reshuffle priority, do it in this file first, before starting the work. Writing the shuffle down makes you notice when you are rationalising rather than reprioritising
