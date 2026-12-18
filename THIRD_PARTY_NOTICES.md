# Third-party notices

This project ships original code, copy, pixel art and layout under the MIT License (see `LICENSE`), with three third-party components:

## Geist Pixel font

- **Used for:** the pixel display face embedded (as a base64 `@font-face` in `arcade_assets/arcade.css`) for the `wrapped.` wordmark accent and mono-style labels on the landing page, leaderboard and deck.
- **Source:** The Geist Project Authors (Vercel) — https://github.com/vercel/geist-font
- **License:** SIL Open Font License, Version 1.1. Full license text: [`licenses/Geist-OFL.txt`](licenses/Geist-OFL.txt).

## mp4-muxer

- **Used for:** muxing H.264 video + AAC audio into an X-compatible MP4 during in-browser Clip export (`arcade_assets/_base_mp4_muxer.js`).
- **Source:** Vanilagy — https://github.com/Vanilagy/mp4-muxer (v5.2.2, MIT)
- **License:** MIT. Full license text: [`licenses/mp4-muxer-LICENSE.txt`](licenses/mp4-muxer-LICENSE.txt).

## Jinja2 (runtime dependency, not vendored)

- **Used for:** rendering the deck, empty state and static site templates (`requirements.txt`).
- **License:** BSD-3-Clause. Installed via `pip`; no source is bundled in this repository.

## Assets and data

- Every pixel-art scene, sprite, avatar pattern, layout, CSS rule, script and piece of copy in this repository was authored for this project.
- Sample decks in `builds/` and fixtures in `data/fixtures/` are synthetic test data generated in this repository — no real usage logs, personal data or third-party brand assets.
- No third-party logos, trademarks, illustrations or templates are included.
