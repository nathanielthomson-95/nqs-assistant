# Precedent roadmap

Last updated: 2026-12-10 evening. v0.4.1 shipped. Full QIP module, pattern-surfacing assist, observations module, design pass (navy sidebar, page shell, empty state, icon vocabulary), draft persistence on new-entry forms, quick-date chips on observations. Strategic analysis of ECE educator day-to-day pain integrated into priorities below. AI scaffolding track added with ethical framework documented.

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

### 2. QIP Session 2b — Build

Session 2a (pattern-surfacing assist) shipped on 2026-12-10. The remaining V2 QIP pieces:

- **Framework-tag auto-inherit** — when you link a reflection as evidence on a QIP goal, its NQS/EYLF tags propagate to the goal (with a review step)
- **First-time wizard** — services starting their QIP from zero get a short guided path: pick one strength per QA and one improvement priority. Ends with a near-complete QIP they then refine
- **Prompt tuning for the assist** — based on real feedback from running scans against genuine reflections. May include tightening the "no generic language" rule, adjusting min-citation threshold, or reshaping how reasons are surfaced

### 3. Observations — Build

Named in the original V2 brief but still not built. Observations feed reflections feed QIP goals — it's the missing bottom of the V2 stack. Without it, educators start their day with no clear landing pad for the thing they're actually doing (watching children).

A simple, fast capture flow: who, what happened, which children, optional tags. Then a "Make this a reflection" button that pre-fills a Reflection with the observation as context.

---

## Insider wins (cross-cuts; identified in 2026-12-10 strategic analysis)

These are the features that educators and directors would recognise and value, but that nobody else in the ECE market does well. Ranked by impact x insider-recognition x achievability. Some are small builds; others depend on the Children table or auth landing first.

### Tier 1 (highest-impact, build right after the platform blockers)

- **Time since last observation per child** — shows which named children haven't been written about in 14+ days. Depends on Children table
- **Children autocomplete + canonical children list** — stops "Jamie" / "jamie" / "Jaimie" fragmentation. Depends on Children table
- **Quick-capture overlay (Ctrl+Shift+N) from anywhere** — one-line observation capture from any page. Precedent becomes a thought-dump tool, not a documentation task
- **Draft persistence on all new-entry forms** — shipped for ObservationNew and QipNew in v0.4.1. Still needed on ReflectionNew (requires lifting state out of ReflectionForm)
- **Qualification register with expiries** — First Aid, CPR, Child Protection, Mandatory Reporter, with 60/30/7-day reminders. Depends on auth (per-person records)

### Tier 2 (differentiators that need a bit more build)

- **Pre-A&R self-check** — scans QIP, reflections, observations, policies and produces a "here's what an assessor might ask that your records can't answer" list. This is the single strategic differentiator to lean on in demos
- **Family voice intake widget** — short-lived shareable URL (no family login) that collects a parent response and files it as family_input. Replaces the annual survey ritual
- **Shift handover prompt** — end-of-shift trigger surfacing incidents, medication times, observations tagged as handover-relevant. Writes to a shared handover log. Depends on multi-user to be fully useful
- **Observation diversity signal per child** — flags when a child's observations all cluster in the same setting / QA / tone. Depends on Children table

### Tier 3 (bigger builds; require platform work first)

- **Reflection activity heatmap for directors** — per-educator reflection count over the term. Depends on auth
- **Policy acknowledgment ledger** — depends on auth + Policies module
- **Incident pattern surfacing** — flags recent incidents in same area / time-of-day / age-group. Depends on Incidents module
- **Program-reflection tether** — closes the plan → reflect loop. Depends on Program module
- **Meeting-to-reflection capture** — depends on Meetings module

### Low-effort quality-of-life batch (one session; sort by appetite)

- Smart date parsing ("yesterday" / "Monday" as valid text date inputs) and quick-date chips (partial: chips shipped on ObservationNew in v0.4.1)
- `?` shortcut shows full keyboard shortcuts overlay
- "Export as PDF" buttons on every detail view (reflection PDF export infrastructure already in place)
- Autosave on form inputs (expand the draft persistence pattern to edit flows too)
- Recent children chip-selector on new observation / reflection form
- Bulk "promote these N observations into a single reflection" action

## AI scaffolding (cross-cuts; identified 2026-12-10 evening)

Separate track because AI usage in Precedent is a load-bearing design decision, not a feature here or there. Every AI feature is weighed against the ethical framework below before it ships.

### Ethical framework (applies to every AI feature in Precedent)

AI in Precedent is **scaffolding, never substitution**. These rules apply without exception:

- **AI suggests, educator decides.** Any AI output is draft, prompt or filter; the educator's confirmation or rewrite is what commits it
- **AI never writes anything an assessor will judge as the educator's own practice.** That means no AI-generated reflections, goal statements, strategies, success measures, voice-of-family text, voice-of-child text, or exceeding-themes claims
- **Reasoning is auditable.** When AI surfaces a pattern or suggestion, it cites specific evidence (quoted snippets, reflection IDs) so the educator and later an assessor can trace why
- **No impersonation.** AI never drafts as if it's a family member, a child, or the service speaking officially
- **Compliance claims stay with humans.** AI can summarise what records say but never claims the service "is Exceeding" or "complies with X"

Any new AI feature proposal must be checked against these five. A proposal that fails any one of them does not ship, however useful it would be.

### Already shipped

- **Ask** — RAG over regulations + Gemini generation, with citations. Query-rewrite for terse questions. Streaming for progressive reveal
- **Reflection link assist** — suggests NQS/EYLF/MTOP/VEYLDF tags with reasons the educator can accept or dismiss
- **QIP pattern-surfacing assist** — reads reflections, surfaces candidate goals with cited quoted reasons, respects dismissal and overlap dedupe

### AI Tier 1 — Safe wins to build next

- **(A) Children extraction from observation body** — detects named children in free text and offers to add them to the structured children field. Confirm with one click. Removes typing-children-twice. Can use lightweight NER / regex for the common case with AI as fallback to save budget
- **(B) Observation QA tag suggest** — mirrors existing reflection assist; low risk; feeds downstream pattern-surfacing. Observations currently carry no framework tags, adding them as suggestion-with-confirm opens up future signal
- **(C) Reflection scaffolding prompts** — one or two short reflective prompts when opening a new reflection or promoting an observation. Scaffolds thinking; educator writes the reflection
- **(D) Semantic search over educator's own notes** — embeddings over reflections and observations. "Show me everything I've written about outdoor risk-taking". Different surface from Ask (regs-only). Needs its own embedding pipeline
- **(E) Pre-A&R self-check** — scans QIP, reflections, observations, policies; lists plausible assessor questions the records can't answer. The strategic differentiator; needs its own session

### AI Tier 2 — Safe but more build

- **(F) Weekly "your week" summary** — AI summarises one educator's week of reflections + observations: QAs touched, children featured, patterns showing up. Factual not judgmental. Private to the educator
- **(G) Regulation-context chip on reflections** — small suggestion panel surfaces regulations touching the topic being reflected on; one click opens Ask for depth
- **(H) Observation quality self-check** — soft prompts on save ("no children named — was it a group observation?", "adding a setting makes this findable later"). Non-blocking, not quality-gating
- **(I) QIP goal refinement prompts** — questions, not writing ("is there a way this could be measured?", "who on the team is best placed to drive this?"). Educator does the writing

### AI Tier 3 — Depends on other modules landing

- **(J) Meeting notes → themes** — extracts candidate themes from meeting notes once Meetings module exists
- **(K) Incident pattern surfacing** — flags recent incidents in same area / time-of-day / age-group once Incidents module exists
- **(L) Policy change impact** — when a regulation updates via content sync, summarises which goals/policies/reflections it affects

### Explicitly ruled out (would cross the ethical line)

Not deferred; chosen not to build:

- Writing reflections, goal statements, strategies, success measures, voice-of-family, voice-of-child content
- "Polish my writing" / grammar-tightening on practice records — shifts the voice away from the educator and makes it harder for assessors to see genuine practice. If educators want proofreading they can use Word
- Claiming compliance or Exceeding on behalf of the service
- Drafting messages impersonating educators to families
- Generating fabricated child quotes
- Generating policies on behalf of the service (summarising a template to help the educator choose is fine; writing the policy is not)

### Resource reality check

Honest limits that shape sequencing:

- **Gemini free tier daily quota.** Ask and the two existing assists already consume it. New AI features must be careful not to tip us over. Scanning-type features (self-check, weekly summary) should be explicit "Run now" actions, not firing on every page load
- **Latency.** Features running in-form (on save) feel sluggish. Children extraction can use regex/NER locally with AI as fallback for ambiguous cases, keeping it instant most of the time
- **Cost ceiling at scale.** Multiple services on free tier breaks; a paid-tier switch is a monetisation decision not an engineering one
- **Prompt budget.** Every new assist adds another prompt we maintain; drift between prompts is a real risk. Centralise prompt text in a prompts/ module so they can be reviewed as one

## Soon (next few weeks)

### 4. QIP Session 3 — Build

- **ACECQA-template PDF export** — the "I can show my director" moment. Produces a PDF in the exact layout A&R assessors expect
- **Stale-goal nudges** — gentle, in-app only, never email (which reads as nagging). A goal with no progress note in 60 days gets a small "still relevant?" prompt
- **Exceeding themes self-check UI** — walks the service through the three themes for each QA and checks whether their claims are backed by evidence
- **Service philosophy settings record** — captures the service's philosophy and vision once, so framework-adjacent features can reference it

### 5. Reflection attachments visible from QIP evidence — Build

Reflections already carry photo/note/link/file attachments. When a reflection is linked as evidence on a QIP goal (either via Use-as-draft or manually), the attached photos should be visible from the goal's evidence section without the educator having to open the reflection in a new tab. The wiring to fetch attachments by reflection id already exists; this is purely a UI pass.

Follows the "no file storage layer on the QIP" design decision made 2026-12-10: images attach to reflections, reflections become evidence on goals, photos travel with them. Keeps the QIP module free of its own storage concerns until V3.

### 6. Consent-tracked Children table — Platform (HIGHEST UNLOCK)

Promoted priority after 2026-12-10 strategic analysis: this one piece of platform work unlocks "time since last observation", children autocomplete, observation diversity signals, voice tracker, portfolio identity, and proper per-child reporting. Three Tier-1 insider wins and several Tier-2 features depend on it. Should land before the next wave of educator-facing features.

Currently Children is a free-text field on reflections. For a pilot with real services we need:

- A `children` table with consent flags (photo, portfolio inclusion, external sharing)
- Enrolment start/end dates (so historical reflections stay valid even after a child leaves)
- A simple management UI for the director
- Privacy policy copy in Settings explaining what's stored

Flagged as deferred when we shipped the portfolio PDF. Without it we cannot ship to a pilot ethically.

### 7. Learning stories — Build

Educators already write these. A dedicated flow (photo + narrative + framework tags) that exports cleanly for families means Precedent earns a daily place in their workflow, not just a weekly or monthly one.

---

## Later (V3 and beyond)

### 8. Auth and multi-user — Platform

V3 (team coordination) depends on this. Current Precedent assumes one user. To move past that:

- Centres as first-class entities (currently a loose field)
- User accounts with roles (educator, educational leader, director, approved provider)
- Multi-user data model (reflections owned by educators, QIP owned by the centre, visibility rules)
- Session management on the Tauri side and the backend

**Reflection scoping when auth lands (design call made 2026-12-10)**

A QIP is a centre-wide document, so the suggest scan should not be "your reflections only". The shape to build:

- The signed-in user's own reflections are always in scope
- Plus any reflections from other educators at the same centre that were marked non-private (the `is_private` flag on Reflection already carries this; default true)
- An Educator running the scan sees their own + shared team reflections
- A Director or Educational Leader running the scan sees their own + all shared team reflections across the centre
- Private reflections never appear in anyone else's scan

**Three implications to handle at the auth migration**

1. The Reflection model needs a real `centre_id` FK resolved from the signed-in user's membership, not the free-text field we have today
2. Data consolidation: existing free-text `author` values (including typo variants like "Nathan T." vs "Nathan") need mapping to user IDs during migration
3. The `qip_dismissed_suggestions` table should rekey on user_id, not the author string, so one educator's dismissals don't silence another's. The schema already snapshots fingerprint, title, QA and cited IDs so remap is clean

Non-trivial. One good weekend plus follow-up rather than a session.

### 9. State frameworks beyond VEYLDF — Build

The scope originally covered all states. Each state adds its own regulations, policies and sometimes frameworks (QKLG in QLD, for instance). Each is a small ingestion job plus eval set.

Priority order worth debating: NSW (biggest market), then QLD, WA, SA, TAS, ACT, NT.

### 10. Interop with existing tools — Build

Services are stuck with Storypark, Xplor, Kidsoft etc. The ask is not "switch to us", it is "let us supplement what you already have". Import-only to start:

- Import observations from Storypark exports
- Import children and families from Xplor exports
- Import programming from Kidsoft

Export last, once educators trust us with their data.

### 11. Program evaluation — Build

How does a service know its program worked? A dedicated flow that references philosophy, planned program, observed outcomes and children's voice, over a defined period (term, year).

### 12. Floor book export — Build

Floor books are the collaborative physical learning records many services keep. A clean export from reflections and learning stories linked to a theme or inquiry. Prints to A3.

### 13. ILPs (Individual Learning Plans) — Build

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
