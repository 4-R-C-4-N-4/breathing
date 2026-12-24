# Breathmark

Guided breathing practices for calm, sleep, focus, energy and meditation. Pick one, press Begin and follow the circle.

Behind the guides is an open dataset of where each practice comes from, usable without the website.

[Browse](https://4-r-c-4-n-4.github.io/breathing/) · [Download JSON](https://4-r-c-4-n-4.github.io/breathing/breathmark.json) · [Add a practice](docs/add-a-practice.md) · [BDF 0.3](format/0.3/README.md) · [Research](research/leads/) · [Status](PROGRESS.md)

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
npm run data:export
npm run test:portable
npm run web:build -- --bundle dist/breathmark.json
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8000/breathing/. To test everything, install Chromium with `npx playwright install chromium` or set `CHROME_BIN` to an existing compatible executable, then `npm run verify`. The synthetic preview is separate: `npm run web:fixture` builds under `preview/` and is never a deployment source. GitHub Actions only deploys the checked `dist/breathing/` from `main`.

The data files and schema are the source of truth. An export gets an edition id from its content; `npm run data:export -- --edition <name>` names one instead. Editorial checks by independent AI agents verify the cited passages, not safety or clinical suitability. External texts remain subject to their own rights; this pilot makes no blanket redistribution grant.

[Goals](GOALS.md) · [Design](docs/design.md) · [Phase 1 specification](docs/spec.md)

## Practices

Each practice is one file in `data/practices/`: its names, our guide and default timing, and what each source says. [Add a practice](docs/add-a-practice.md) shows how to write one. `apps/web/src/lib/player-core.mjs` turns a guide into a timed session with no browser dependency. Default timings are ours, set to be comfortable. What each source says stays in its versions.
