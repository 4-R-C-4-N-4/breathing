# Breathmark · Phase 1 — a dataset and its first reader

**Ivy Darling · breathing · Development specification · Draft 0.1 · 2026-12-23**

[Goals](../GOALS.md) · [Product design](design.md) · [Format](#breathmark-data-format-01) · [Collection round](#collection-round) · [Development plan](#development-plan)

## What this phase proves

Can someone download the data, ask **“What names have people given this pattern?”** and trace each answer to a passage without installing the website? Can a reader follow the same trail on a phone?

The repository is the dataset. The **Breathmark Data Format (BDF)** defines what it means. The static site is its first reader. A second, deliberately small command-line reader proves that the format works outside Astro. A future phone app should be able to bundle the same file.

At `8c16556`, `dev` contains design documents and a static placeholder. There is no schema, corpus, app toolchain or test suite yet. This spec governs Phase 1 and replaces the Markdown-per-technique authoring choice in [Editorial model](design.md#editorial-model) with linked JSON records. (Revised 2026-12-23: a practice is now written as one JSON file and expanded into those linked records. See [Add a practice](add-a-practice.md).) Keep the design's distinctions between source, interpretation, finding and guidance. The [full catalog](design.md#catalog) remains a research backlog.

**Finish line:** a locally built, phone-sized library with name search, cited detail pages, static rhythm diagrams and links between related records. A visitor can see why two names match or why a comparison is uncertain. No timed guidance, safety clearance, accounts, service worker, native packaging or deployment in this phase. The website need not wait for the full catalog.

## Repository boundary

```text
format/0.1/                 JSON Schema 2020-12, vocabulary and compatibility notes
fixtures/0.1/               synthetic example bundle and rejected cases
research/leads/             open questions and blocked sources; never exported
data/practices/             one JSON document per practice: names, guide, versions and findings
data/reviews/               who read which text of a practice; written by `npm run review`
data/sources/               one per work edition or paper
data/passages/              only passages that several practices cite
data/patterns/              ids published before 0.3; new patterns get theirs from the mechanics
data/vocabulary.json        what the open words mean
tools/                      validate, export and inspect without a web framework
apps/web/                   Astro reader, presentation assets and browser tests
dist/breathmark.json        generated portable edition; never edited by hand
dist/guides.json            generated player instructions for the same techniques
```

`data/` and `format/` are authoritative. No HTML, MDX, component names, CSS, animation coordinates or app routes in records. Use plain text and typed links. The exporter cannot import the site. The site takes one bundle path and cannot read `data/`, scrape articles or maintain its own name-to-pattern table. Delete `apps/web/` and validation, export and lookup must still work.

## Breathmark Data Format 0.1

> The current format is [BDF 0.3](../format/0.3/README.md), which extends the model below. 0.1 and 0.2 stay frozen for existing editions. This section describes the published records. Nobody writes them by hand: [a practice file](add-a-practice.md) is expanded into them.

### Identity and joins

```text
name → technique ← prescription → pattern
                        ↓
                     passage → source
finding → tested prescription + results passage
```

A **pattern** describes mechanics. A **technique** is the human identity in a context. A **prescription** is the assertion that a particular source describes a version of that technique in that way. It is the join, not a medical recommendation. A future **practice** will be a separately reviewed executable interpretation. There is no executable record in 0.1.

| Record | Required information | Rules |
| --- | --- | --- |
| Source | `id`, `kind`, `title`, `creators`, `edition`, `language`, `url`, `accessed`, `rights` | Distinguish editions and translations. Add translator when applicable; require DOI for trial papers or document why none exists. |
| Passage | `id`, `sourceId`, `locator`, `summary` | Human-readable chapter/verse, section or methods/table location. Paraphrase by default. Optional licensed excerpt and verified `guruLinks`. |
| Technique | `id`, `names`, `lineages`, `settings` | Keep clinical setting independent of tradition. Names carry `text`, BCP 47 `lang`, `role` and `passageId` or an explicit `editorialReason`. A name specific to one version also carries `prescriptionId`. |
| Pattern | `id`, ordered `phases` | Each phase has `action`, `route`, `sound`. No implied pace, claims, lineage or approval. |
| Prescription | `id`, `techniqueId`, `patternId`, `passageId`, `timing`, `session`, `notes` | The passage supports the sequence. `patternId: null` requires `unmappedReason`; do not invent mechanics. Preserve distinctions between study arms or levels. |
| Finding | `id`, `prescriptionId`, `passageId`, `population`, `sampleSize`, `comparator`, `outcome`, `timepoint`, `result`, `limitations` | Link to the tested version and results passage only. Explicit null comparator for uncontrolled observations. Absence of a finding means unassessed here. |

Use immutable, globally unique lowercase ASCII IDs (`^[a-z][a-z0-9-]*$`), matching the practice's filename where one exists. Never derive identity from display spelling or a computed rhythm. Never recycle IDs. Resolve references by kind and reject cycles in replacement links if introduced. Corrected labels keep IDs; a materially different sequence gets a new pattern and an explicit editorial correction. Do not silently change what existing links denote.

Each technique has one preferred display name per represented language. Other roles: `alias`, `translation`, `transliteration`, `source-term`. Keep original scripts, diacritics and punctuation. For lookup only: Unicode case-fold, decompose, remove combining marks and collapse whitespace. Store explicit transliterations across scripts. Return all matches with context; never merge records on a normalized string. Only return a version-specific name for its own prescription.

### Mechanics and timing

Start with `inhale`, `exhale`, `hold-after-inhale`, `hold-after-exhale`. Keep consecutive inhales separate. Routes: `nose`, `left-nostril`, `right-nostril`, `mouth`, `unspecified`. Sound: `hum`, `audible`, `silent`, `unspecified`. Unknown is not silent. Preserve the source's starting phase; do not rotate or reverse sequences. If the vocabulary cannot faithfully represent a material action, say how the phase is done in its detail, name it as an omission, or leave the prescription unmapped and record the gap.

Timing belongs to the sourced version. `timing.kind` is `ratio` (positive integer parts), `fixed-ms` (positive integer milliseconds), `variable` (retain the source rule as text) or `unspecified`. For the first two, `values` aligns one-to-one with phases. Cite each value by aligned `passageIds`; repeated citations are fine. For variable timing supply `rule` and `passageId`. No values for unspecified timing. Unmapped versions use unspecified timing and retain source details in notes. Record session duration and repetitions separately in `session`, each as `{value, unit, passageId}` or `null` when unknown. Never convert counts to seconds without evidence. No editorial timing defaults in prescriptions.

**Worked join.** Synthetic excerpt, not independent source verification. The names are research leads. The passage IDs below are test doubles, not citations. The contract task supplies the full fixture including sources and passages.

```json
{
  "patterns": [{"id":"pat-four","phases":[
    {"action":"inhale","route":"unspecified","sound":"unspecified"},
    {"action":"hold-after-inhale","route":"unspecified","sound":"unspecified"},
    {"action":"exhale","route":"unspecified","sound":"unspecified"},
    {"action":"hold-after-exhale","route":"unspecified","sound":"unspecified"}
  ]}],
  "techniques": [
    {"id":"tech-box","names":[{"text":"Box breathing","lang":"en","role":"preferred","passageId":"pass-a"}],"lineages":[],"settings":["clinical"]},
    {"id":"tech-fourfold","names":[{"text":"Fourfold Breath","lang":"en","role":"preferred","passageId":"pass-b"}],"lineages":["western-occult"],"settings":[]}
  ],
  "prescriptions": [
    {"id":"rx-a","techniqueId":"tech-box","patternId":"pat-four","passageId":"pass-a","timing":{"kind":"ratio","values":[2,2,2,2],"passageIds":["pass-a","pass-a","pass-a","pass-a"]},"session":{"duration":null,"repetitions":null},"notes":"Synthetic A"},
    {"id":"rx-b","techniqueId":"tech-fourfold","patternId":"pat-four","passageId":"pass-b","timing":{"kind":"ratio","values":[3,3,3,3],"passageIds":["pass-b","pass-b","pass-b","pass-b"]},"session":{"duration":null,"repetitions":null},"notes":"Synthetic B"}
  ]
}
```

**Expected lookup:** `pat-four` returns both names, each with its own context, prescription and locator. Both vectors reduce to `1:1:1:1`. No seconds, shared origin or shared outcome follow from this match. Change only B's last part and it still belongs to the same pattern but no longer matches the rhythm. Change only its route and it needs a separate pattern even if the rhythm still matches.

```text
patternKey = ordered tuples of (action, route, sound)
rhythmKey  = ordered actions + values divided by their greatest common divisor
             only for fixed-ms or ratio; otherwise absent
sameRhythm = both keys present and equal (compare rhythmKey only)
samePace   = both fixed-ms and identical ordered actions and millisecond vectors
```

Reuse an existing pattern for an identical `patternKey`. This means identical **recorded** mechanics, not proof that missing details agree. Show route, sound and gaps next to matches. Unknown rhythm never matches unknown rhythm. A variable rule may have a plainly stated ratio; retain it in notes rather than guessing a computable vector in this first version.

### Portable edition

One UTF-8 JSON object: `formatVersion: "0.1"`, `edition` (immutable release identifier), `mode` (`fixture` or `catalog`) and arrays `sources`, `passages`, `techniques`, `patterns`, `prescriptions`, `findings`. Empty collections are arrays. Practice files contain collectors and working notes, and reviews sit beside them; the exporter strips workflow metadata, not provenance. An edition nobody names gets an id from its content, so changed content can never keep an old id. Sort records by ID, preserve meaningful array order, fix key ordering and omit build timestamps. Identical inputs and edition must produce identical bytes. Commit the schema and fixtures, not generated output.

Use a strict schema and a second pass for graph checks. Refuse unsupported versions, duplicate IDs or patterns, dangling or wrong-kind links, a scoped name pointing to another technique, missing provenance, invalid timing lengths and unknown actions. Report file, field and reason. Fail before replacing a valid bundle. Never load a fixture implicitly if the catalog fails. A format change requires a new schema version, an example migration and reader tests; correcting content increments the edition, not the format.

## Collection round

Begin source discovery immediately, in parallel with the contract. These are questions to check, not accepted records.

| Lead | Primary material to obtain | Question for the collector |
| --- | --- | --- |
| Clinical | Balban et al. 2023, full methods and supplements | What names, calibration, phase relations and study arms are actually documented? |
| Western occult | Open Source Order of the Golden Dawn, complete Fourfold Breath instruction | Is the proposed equal-part comparison supported? Which unit, if any, is stated? |
| Western occult fallback | *Liber E*, section IV, identified edition | Which instructions belong to each level? Keep the source duration distinct from adaptations. |
| Hatha yoga | *Haṭha Yoga Pradīpikā* II.7–10, named edition and translator | Which names are in the text versus later usage? Which timing details are absent? |

[Add a practice](add-a-practice.md) is the working instruction. These are the rules behind it.

1. **Look first.** Check DOI or work + edition + translator for an existing source, and the names for an existing practice. The check reports a repeated DOI and a repeated name. Split work by source, not by website page. Open a lead in `research/leads/` with the question, candidate work, URL and next action only when the work can't be finished in one go.
2. **Read.** Follow bibliographies, indexes or Guru to the primary material. Read the relevant section in context, including qualifications, tables and supplements. Record exact locators, alternate spellings and contradictions. An abstract, snippet or unverified translation stays a blocked lead with a reason. Do not commit restricted scans, full copyrighted texts, credentials or private notes to this public repo.
3. **Write what the source says.** Separate names, mechanics, timing, stated purpose and measured outcomes. Preserve source units. Leave out what the source leaves out, and explain a hard call in `workingNotes`. Never copy a nearby tradition's count to complete a pattern. Record competing editions as separate versions. For a study, distinguish protocol from result; if extracting outcomes, include comparator and null results, not just favorable changes.
4. **Review.** A second reader reopens the locator and checks names, units, order, rights and omissions against the original, then records their approval with `npm run review`. A collector cannot approve their own extraction. Return disagreements to the collector or preserve independently supported alternatives. Guru links follow [Read in Guru](design.md#read-in-guru); they never replace citations.
5. **Export.** An approval covers the exact text that was read, part by part, so an edit cancels it for the part that changed. Export only reviewed records reachable from reviewed prescriptions and their reviewed findings. Reject a reviewed record depending on a draft. Exclude orphaned records, test IDs and lead files. Editorial review never enables playback.

**Round exit:** disposition for every lead, plus at least one independently reviewed clinical and one independently reviewed traditional prescription with complete citation trails. An unavailable Fourfold text does not block the reader: use another reviewed entry and keep the cross-lineage match synthetic. Do not require the real data to exhibit the hoped-for relationship.

## Development plan

Use Node 22, TypeScript, JSON Schema validation and Astro's static output. The following paths, commands and tests are implementation targets, not existing software. Effort is relative: S = isolated change, M = several cooperating parts, L = variable research or review time.

| Order / owner | Work and files | Acceptance test |
| --- | --- | --- |
| 0 · Integrator (S) | Freeze `format/0.1/bundle.schema.json`, `fixtures/0.1/example.json`, rejected examples, root scripts and dependency lock. Include a shared name collision, multiple versions and missing timing. | Both teams can read the same complete fixture. Reject a missing passage. Commit the common baseline before parallel code changes. |
| A · Data tooling (M) | `tools/validate.ts`, `tools/export.ts`, `tests/format.test.ts`. Define author record wrappers, verify review revisions and references, compute comparison keys and build the portable edition. | Mutate one field per negative case. Check deterministic exports, no drafts, no fixtures and no web dependency. |
| B · Sources (L) | `research/leads/`, `data/`. Collect independently from day one; map after step 0. One owner reconciles duplicate IDs and patterns. | Round exit above. Report blocked leads separately from reviewed records. |
| C · Web (M) | `apps/web/astro.config.mjs`, `apps/web/src/pages/index.astro`, `apps/web/src/pages/techniques/[id].astro`, `apps/web/src/pages/patterns/[id].astro`, `apps/web/tests/reader.spec.ts`. Develop against the frozen fixture, visibly marked **Sample data**. | On a narrow phone viewport search an alias, choose a context, inspect a citation, follow the pattern to another name, then go Back. Text and links work without JS. |
| D · Integration (M) | `tools/inspect.mjs`, `tests/portable.test.mjs`, root README. Swap the fixture for the exported catalog by path only. Test the built site under `/breathing/`. | Plain Node using only the bundle and built-ins returns the same names and locators as the website. A new reviewed alias appears in both without a UI change. |

**Parallel handoff:** A, B and C own disjoint paths after step 0. The integrator owns root configuration, fixtures and schema changes. A new field request starts with a failing fixture, then schema and consumer updates together. No private web-only extensions. Keep the production placeholder and Pages settings unchanged.

### Reader behaviour

Make the index a readable list before adding search. Index names, works and authors locally. Disambiguate collisions with setting, lineage and source. Each technique page groups versions by passage; each pattern page lists the names attached through prescriptions. Offer a static, labelled diagram with a text equivalent. Draw every mapped version as a breath line: up on inhale, level on a hold, down on exhale. Known proportions are solid and to scale. When timing is unknown, draw it dashed, label it **Order only** and state that widths carry no meaning; never present equal widths as a rhythm (revised after pilot-1, which showed words alone). Every technique has a figure, including one that says **Sequence not stated**. Draw stages in order and not to scale, name anything a drawing leaves out, and draw an observed breath as a light curve. Group and filter the index by labels derived from recorded fields, with counts, and keep filters in the URL. An unmapped entry still has a source page. A missing search result offers **Clear search**. Lead every technique page with its guide and **Begin** (see [GOALS](../GOALS.md)).

### Verification commands to implement

```sh
npm ci
npm run test:format
npm run web:fixture
npm run data:check
npm run data:export
node tools/inspect.mjs fixtures/0.1/example.json --pattern pat-four
npm run web:build -- --bundle dist/breathmark.json
npm run test:portable
npm run test:web
```

`web:fixture` builds a separate preview, never release output. `test:portable` copies only the inspector and JSON into an empty directory, exercises both name → versions and pattern → names with no network, and compares against expected IDs. `test:web` checks direct nested loads, accented names, unknown timing, citation navigation, no horizontal overflow at 360 CSS pixels and no fixture content in catalog mode. A passing fixture proves compatibility, not scholarship. A passing catalog proves neither clinical suitability nor permission to deploy.

## Open decisions and defaults

- **Dataset license:** decide before redistribution. Until then use original summaries and rights-cleared material only; do not assume a software license covers translations or excerpts.
- **Unrepresentable mechanics:** BDF 0.2 added stages, partial drawings, ratios at a personal pace and observed breath. [BDF 0.3](../format/0.3/README.md) adds rests, ranges, per-phase timing and details in words, and closes a list only where a reader has to act on the word. Where the source states no sequence, keep a cited entry with `unmappedReason`. Extend the vocabulary only after collecting a real counterexample and a regression fixture.
- **Partial coverage:** if the review minimum is missed, report the reader as fixture-ready and the collection as incomplete. Never manufacture a comparison to meet the milestone.
