# Contributing

Thanks for taking a look. This is a small portfolio project and I am
building it solo, so contributions are welcome but light-touch: small,
focused pull requests land fastest.

## Local setup

See the [Try it locally](README.md#try-it-locally) section of the README.

## What's useful

- **Harder eval cases**, especially multi-regulation answers,
  jurisdictional overrides, and false-premise questions.
- **Jurisdictional variations** - the current coverage of Chapter 7 is
  limited to the overrides I've needed.
- **Accessibility fixes** in the frontend. The mobile-first layout
  should work well for every assistive technology; where it doesn't,
  the bug is a priority.
- **Docs clarifications** - if something in the setup instructions
  didn't match reality on your machine, that's a real bug.

## Pull request guidelines

- Keep the diff small. One concern per PR, so it can be reasoned about
  and reverted cleanly if needed.
- Backend changes keep `pytest` green and `ruff check` clean.
  Frontend changes keep `npm run typecheck`, `npm run lint`, and
  `npm test` green, and a `npm run build` produces a bundle.
- Add a line to `decisions.md` if the change is one future-me will
  want the reasoning for. ADRs in `docs/adr/` are for the few choices
  that still shape the system; `decisions.md` is the daily log.
- **No source documents in the repo.** The ACECQA PDFs are theirs,
  not ours to redistribute.

## Code style

- **Python**: follow the existing shape - routers thin, services own
  the work, type hints throughout, module docstrings that say *why*
  rather than *what*.
- **TypeScript**: strict mode is on. No `any` without a comment
  explaining why. Components stay small; page components compose
  presentational pieces.

## Security

If you find a security issue, open a private advisory via GitHub rather
than a public issue. There is no bug bounty.
