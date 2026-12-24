# Intake · one file per practice (ready for review, not merged)

- A practice is one file in `data/practices/`, checked, reviewed and exported by command. [Add a practice](docs/add-a-practice.md) is the instruction. All 123 practices moved over: the 615 published records and 122 guides match the last edition field for field, and every review stamp kept its reviewer.
- BDF 0.3 adds rests, ranges, per-phase timing and details in words. Lists stay closed only where the player or drawing acts on the word.
- Four drawings changed on purpose. The CO2 and O2 tables came out as one flat line, because a rest after a hold counted as another hold; the modified Valsalva had the same slip. In Tsa lung the second breath in now keeps climbing.
- Open: older records still use 0.2 wording, and an edit to any of them needs a second reader.
  - The Wim Hof Method and the CO2 and O2 tables give "1 second" for a breath in. Their passages don't say that. 0.2 needed a number for every part, and 0.3 lets it stay out.
  - Pursed-lip breathing, 4-7-8, coherent breathing, the golden thread breath and the Fourfold Breath could state their ranges, rests and units directly.
  - `gheranda-samhita-vasu-1914` and `src-ghs-vasu-1914` are the same source twice.

# Practice collection 2 (ready on dev, not published)

- 123 practices, 122 guided, 102 sources. New goals: pregnancy and birth, slow your heart, breath holds, sport and voice, lungs. Details and the remaining wish list are in [research/pilot-3.md](research/pilot-3.md).
- The player supports open-ended holds: it counts up until the person taps Breathe and reports the longest hold.

# Phase 2 · a practice app (live)

- Published 2026-12-23 at `80ae5ee` ([Actions](https://github.com/4-R-C-4-N-4/breathing/actions/runs/51450551135)). The live catalog test passed and the hosted guides match the repo.
- Direction from Ivy: this is an app for actively doing breathing practices, not a reference library. The guided player supersedes the earlier "no Begin button" and guidance-approval rules in the spec and design.
- 37 of 38 techniques have a guide and timed session. Plāvinī is reading only.

- pilot-2: 38 techniques, 50 versions, 22 sources, 43 findings from 10 papers. Review rounds, corrections and gaps are in [research/pilot-2.md](research/pilot-2.md).

- Baseline: 14 techniques, 7 sources, 1 finding. Collectors work in `bm2-clinical`, `bm2-asia` and `bm2-west`; their records stay draft until a different agent has read the final text.
- Reader: index grouped by tradition, shape, timing or name; facet filters with counts in the URL; tradition by breath-shape overview; breath line on every mapped entry (solid to scale, dashed order only). Labels are derived from recorded fields; The first cut kept BDF 0.1.
- BDF 0.2: stages, omissions, ratio at a variable pace, observed breath. 0.1 is frozen and migrates by version number. All drafts merged on `corpus-2`; every record touched by the migration is draft again until re-reviewed.

# Phase 1 · pilot-1

## Published and verified · 2026-12-23

[Pages](https://4-r-c-4-n-4.github.io/breathing/) deployed `487a51d` via [Actions](https://github.com/4-R-C-4-N-4/breathing/actions/runs/51431195183). All 32 local tests passed. The live catalog test passed and mobile search → Box breathing → pattern worked at 375px. The [download](https://4-r-c-4-n-4.github.io/breathing/breathmark.json), Actions artifact and repeated local export matched byte-for-byte.

## Post-release review correction · 2026-12-23

The first release went out before the edited traditional records and the later code changes had an independent second reading. Both were reviewed afterwards against `487a51d`: no record errors requiring a change, no critical code defects. Reviewer attributions are corrected, and the production download test now fails clearly without a build and checks for the sample banner. Details in [research](research/README.md).

## Release checks

- The independent source checks and editor corrections are recorded in [research](research/README.md). The pilot exports 14 named techniques, 14 prescriptions, 12 patterns, 15 passages, seven sources and one finding. Two descriptions are intentionally unmapped. No playback or approval for practice.
- Code review: enforce timing vector length against phase count. Preserve the explicit spec rule rejecting a reviewed record linked to a draft, rather than silently dropping names. Schema minimum 1 excludes zero-duration values. Validate the input before static rendering.
- Local QA: tested standalone CLI with no dependencies, checked every route and citation against the catalog, inspected phone and desktop layouts, checked search for Fincham and confirmed the two Guru targets. Release checks use `npm run verify`. For the deployed build use `BM_URL=https://4-r-c-4-n-4.github.io/breathing/ node --test tests/catalog.test.mjs` and check the Actions run for the exact release commit.
- Remaining research: direct patristic sources, additional primary editions and study outcomes. No efficacy claim inferred from a rhythm.

## Implementation history

Spec committed first (73ed260). Authorized release: tested dev → main → GitHub Actions Pages, replacing the placeholder only after checks.

- Parent: BDF 0.1 contract, fixtures, CLI, portability, integration, independent review and publication. Baseline: no existing tests.
- Contract 029843f passed the schema test. Parallel worktrees dispatched from this baseline: tooling (`tools/{validate,export}.ts`, format tests), reader (`apps/web`), research (`data`, `research`). Workers commit locally only; root scripts and progress stay with parent.
- CLI fixture lookup passed in a standalone temporary directory. Study collection: five draft accounts from three papers (b44cac6); independent recheck pending. Production build and CLI checks await reviewed data. Node 22.23.4 and Astro 7.5.3, npm audit clean with CSS selector overrides.
- Integrated tooling, reader and draft sources at a44c31b. Independent code and two editorial reviews dispatched. Added missing Śītalī and Bhrāmarī candidates. Initial fixture tests passed but a sample-mode test overwrote the production folder; replaced it with a read-only byte check. Stricter preferred-language checks exposed draft labeling gaps.
- Release gates: editorial recheck against originals; code review; deterministic reviewed export; isolated Node lookup; mobile and desktop web checks under `/breathing/`; verify exact commit, live navigation and JSON.
