# LEXICON

[![test](https://github.com/fromyuma712-eng/lexicon/actions/workflows/test.yml/badge.svg)](https://github.com/fromyuma712-eng/lexicon/actions/workflows/test.yml)
[![word data: CC BY-SA 4.0](https://img.shields.io/badge/word%20data-CC%20BY--SA%204.0-blue.svg)](LICENSE-DATA.md)
![platform: web](https://img.shields.io/badge/platform-web-lightgrey.svg)

[日本語](README.md) | English

A single-HTML vocabulary trainer for Japanese learners of English, running at https://lexicon-8ot.pages.dev/ . No third-party libraries. Progress stays on your device unless you link devices with a sync code. The interface is in Japanese.

![Phone screen](docs/screen.png)

## Features

- Recall first, then reveal
- Spaced repetition; words you already know leave in one tap
- Four practice modes: words, grammar (original TOEIC Part 5-style questions), listening, reading
- Optional sync across devices with order-independent merging
- Starts offline

6,108 words, 6,719 cards. Meanings and example phrases were written for this project.

## Requirements

A current browser to use it; Python 3 to build. No package dependencies.

## Getting started

```bash
git clone https://github.com/fromyuma712-eng/lexicon.git
cd lexicon
python3 build.py
```

Serve `public/` from any static host. The sync API (Cloudflare Pages Functions and D1) is optional; see `wrangler.toml.example` and `schema.sql`.

## Development

```bash
python3 build.py
node test/smoke.mjs
```

## License

- Data derived from the NGSL, TSL and NAWL word lists (`src/data/core.js`, `plus.js`, `bands.js` and the matching parts of the build output): [CC BY-SA 4.0](LICENSE-DATA.md).
- Everything else: [LICENSE](LICENSE). Viewing and use for study are allowed; redistribution is not.
- Fonts are under the SIL Open Font License 1.1; the CSS base is Astro Structural (MIT).

Most of the code and card text was written with AI assistants (Anthropic's Claude, OpenAI's ChatGPT / Codex).
