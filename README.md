# Breathmark

Guided breathing practices for calm, sleep, focus, energy and meditation. Pick one, press Begin and follow the circle.

A field guide to breathing practices. Follow a name to a documented version, or start with a pattern and discover the names associated with it. A shared rhythm is not evidence of a shared origin. This is a reference collection, not a breathing coach or medical advice.

[Browse](https://4-r-c-4-n-4.github.io/breathing/) · [Download JSON](https://4-r-c-4-n-4.github.io/breathing/breathmark.json) · [BDF 0.2](format/0.2/README.md) · [Research](research/leads/) · [Status](PROGRESS.md)

## Read without the website

With Node 22, copy [inspect.mjs](tools/inspect.mjs) and the downloaded JSON into an empty folder. No installation or network needed.

```sh
node inspect.mjs breathmark.json list
node inspect.mjs breathmark.json --name 'Box breathing'
node inspect.mjs breathmark.json --pattern pat-box-breathing --json
```

`--json` emits matching versions as an array. Exit codes: 0 results or help, 1 file or format error, 2 usage or no match. Use the validator below before relying on external data; the inspector is a lookup tool.

## Build from source

Node 22.23.4 and npm. From the root:

```sh
npm ci
npm run test:format
npm run data:check
npm run data:export -- --edition pilot-2
npm run test:portable
npm run web:build -- --bundle dist/breathmark.json
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8000/breathing/. To test everything, install Chromium with `npx playwright install chromium` or set `CHROME_BIN` to an existing compatible executable, then `npm run verify`. The synthetic preview is separate: `npm run web:fixture` builds under `preview/` and is never a deployment source. GitHub Actions only deploys the checked `dist/breathing/` from `main`.

The data files and schema are the source of truth. Use a new edition for changed catalog content. Editorial checks by independent AI agents verify the cited passages, not safety or clinical suitability. External texts remain subject to their own rights; this pilot makes no blanket redistribution grant.

[Goals](GOALS.md) · [Design](docs/design.md) · [Phase 1 specification](docs/spec.md)

## Guides

`data/guides.json` holds the instructions and default timing for each practice; `apps/web/src/lib/player-core.mjs` turns a guide into a timed session with no browser dependency. Default timings are ours, set to be comfortable. What each source says stays in the source records.
