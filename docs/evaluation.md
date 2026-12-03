# Evaluation

## What the eval set covers

29 questions, in `evals/questions.jsonl`:

- Ratios across all three age bands under Regulation 123
- Indoor and outdoor space per child (Regulations 107 and 108)
- Record-keeping timeframes (Regulation 183, incident records)
- Serious incident definition and notification (Regulations 12 and 176)
- Qualification requirements, including educational leader and first aid
- Required policies and procedures (Regulation 168)
- Medication and emergency evacuation rules
- Staff records and provider approval display rules
- Mixed-age staffing determination
- Educational program outcomes (Regulation 73)
- Three refusal cases (questions the corpus cannot answer)

Expected answers were verified against the source PDF rather than
against the system's own output. An eval set built from the system's
output would score near 100% and measure nothing.

## How a case passes

For a normal case: the answer text must contain every required phrase
(or any variant in a list of acceptable phrasings), and the citations
must include every required reference.

For a refusal case: confidence must be "low" and the citations list
must be empty.

Both rules fail loud. A pass requires both text and citations to be
right; one alone is not enough.

## How it is run

```bash
# Local, against your running system
python -m evals.run

# To record the run to the database (visible on /evals in the UI)
python -m evals.run --record
```

A full run calls the model 29 times with a small pause between them,
to stay under the free-tier rate limit. On a daily quota exhaustion
(`429 PerDay`) the runner raises immediately rather than sleeping
through it, because the daily quota does not recover in seconds.

## Progression

| Change                                        |      Score |
| --------------------------------------------- | ---------: |
| Baseline                                      |      22/29 |
| Retrieve 8 chunks rather than 5               |      24/29 |
| Carry regulation numbers across page breaks   |      25/29 |
| Merge regulations split across pages          | 28 to 29/29 |

Scores vary by a question or two between runs, so the figure is
reported as a range. Quoting a single run as a point overstates
precision, and a change that moves the score by one question has told
you nothing.

## Variance

A single eval run is one sample, not a measurement. The same question
can pass on one run and fail on the next, with the same retrieved
chunks, because the model summarises more tightly in some runs and
omits elements it included elsewhere. Three runs during tuning gave
28, 29, 29.

## Saturation

The suite is now saturated: at 28-29 of 29, a drop of one is
indistinguishable from noise. A suite that everything passes has
stopped being a measurement.

Deferred rather than fixed. When the next round of tuning begins, the
suite needs harder cases:

- Questions requiring two regulations combined.
- Questions where a jurisdictional variant overrides the base rule.
  (Now possible to score separately, thanks to Phase 3's jurisdiction
  filter; see [ADR-004](adr/004-jurisdiction-filter.md).)
- False-premise questions - "under the National Regulations, the ratio
  for 4-year-olds is 1:20, how many educators..." - that should be
  corrected rather than answered.

## Lessons kept

- **Measure retrieval, not prompts.** Every gain above baseline came
  from chunking. The model and the prompt were not the problem.
- **Verify expected answers against the source, not the system.** The
  first eval run graded a file where most expected values were still
  "TODO" placeholders. It measured the eval file, not the system.
- **A hang is a worse failure than a wrong answer.** A typo in the
  chunking loop made it never terminate. CI gave no traceback, just a
  timeout. `pytest-timeout` and a guard clause that raises on
  `overlap >= size` turn a silent hang into an immediate readable
  error.
- **Instrumentation only works if the logger has a handler.** The
  first tranche of structured logs went nowhere; the `nqs` logger had
  no handler attached. Evals check answers, not instrumentation.
  Manual use found it; the eval could not.
