# How to record the demo GIF

Short script for a 10-15 second GIF to drop into the README under
"What it does". Keep it tight: no mouse jiggle, no slow typing.

## Setup

1. Start Postgres, the API and the frontend locally. Make sure 442
   chunks are ingested (`/health` should show `chunks_ingested: 442`).
2. Clear localStorage in the browser so you start at `/setup`.
3. Browser zoom at 100%, light theme, viewport approximately 400 x 820
   (mobile first, so a phone-shaped recording is what the project is
   designed for).

## Shot list

1. **Setup**: pick NSW. One click.
2. **Ask**: type "What is the ratio for under twos?" (or paste it, so
   the timing is clean).
3. Watch the citations appear, then the headline, then the body.
4. Expand the first citation to show the retrieved text.
5. Tap the Ratio tab, bump "Birth to under 24 months" to 8, show
   the result snap to "2 educators required".

## Tools

- macOS: `brew install gifski ffmpeg`, then record with QuickTime,
  export to mp4, convert:

  ```bash
  ffmpeg -i demo.mp4 -r 20 -vf "scale=800:-1:flags=lanczos" -f image2pipe -vcodec ppm - \
    | gifski --fps 20 -o docs/screenshots/demo.gif -
  ```

- Linux: Peek, or `ffmpeg -framerate 20 -video_size 400x820 ...`.
- Windows: ScreenToGif.

Target: under 2 MB. Over that, GitHub lazily loads and the first
impression of the README suffers.

## File placement

Save as `docs/screenshots/demo.gif`. Link it in the README under the
"What it does" heading:

```markdown
![demo](docs/screenshots/demo.gif)
```
