# Breathmark Data Format 0.3

[Add a practice](../../docs/add-a-practice.md) · [Schema](bundle.schema.json) · [Relationships and timing](../../docs/spec.md#breathmark-data-format-01) · [Synthetic example](../../fixtures/0.3/example.json)

This page is for reading the published file. To write a practice you need only the first link.

A bundle is UTF-8 JSON. Accept exactly `formatVersion: "0.3"`; distinguish `fixture` from `catalog`. Read `edition` as a snapshot ID, not a version negotiation mechanism. Changing a label does not change its record ID. Never interpret IDs, record order, or similar mechanics as evidence for lineage. A new format needs a separate directory, migration example and consumer tests.

## Reading a bundle

1. Index each collection by `id`. Filter a technique’s names by the selected prescription: names without `prescriptionId` apply to every version. Keep all matching techniques for ambiguous names.
2. Read `prescription.passageId → passage.sourceId` for provenance. Names can have their own citations. Follow `finding.prescriptionId` only for the tested version. An empty findings list is not a null study result.
3. A version has one `patternId`, or `stages`, or neither. Neither means the source does not state a sequence, or states one these fields cannot hold: show `unmappedReason`. Otherwise read the ordered phases as written. `unspecified` records a gap in the description; `silent` is a positive assertion. Repeated intakes are separate actions. Ratios have no unit unless `countedIn` names one, fixed durations are in milliseconds, and variable rules remain prose. Never derive a session, dosage or clinical recommendation from this file.
4. For quantities in `session`, preserve the stated unit, range and passage. Null means no value encoded; older records keep approximate durations in the notes. Optional Guru links point to other reading, not validation.

## New in 0.3

Every 0.1 and 0.2 record is valid in 0.3. To migrate a bundle, change `formatVersion`. Readers must handle:

| Field | Meaning | A reader must |
| --- | --- | --- |
| phase action `rest` | A gap the source leaves alone: breathe normally, or wait for the next round. | Not show it as a hold. |
| `phaseDetails[]` | How each phase is done, in words, lined up with the pattern's phases. `null` where there is nothing to add. Also on a stage. | Show it with its phase. Two versions can share a pattern and differ here. |
| `timing.kind: "by-phase"` | One entry for each phase: an amount in `ms` or `count`, words in `text`, or `null` when the source is silent. | Show each part as given. Never average a range or fill a `null`. |
| `timing.countedIn` | What the counts count, such as steps or pulse beats. | Show it. Never turn it into seconds. |
| `max`, `about` on an amount | The upper end of a range. The source calls the number approximate. | Show both ends, and the word about. |
| `session.schedule` | How often, and for how long, in words. | Show it as text. |

`notes` is optional. Source `kind`, omission `kind` and the unit of `repetitions` are open words, described in [vocabulary.json](../../data/vocabulary.json) and the glossary below. Print an unknown one as it stands.

## Added in 0.2

| Field | Meaning | A reader must |
| --- | --- | --- |
| `stages[]` | Ordered blocks, each with `patternId`, `timing` and `repetitions` (or null). `patternId` is null and the top-level timing is unspecified. `session.repetitions` counts the whole sequence. | Keep the order. Never flatten it into one repeating breath. |
| `omissions[]` | Cited parts of the instruction that phases cannot express, such as a movement, a contraction or an image. | Mark the drawing as partial and show each description. |
| `timing.ratio` | Known proportions alongside a `variable` rule, for example equal sides at a personal pace. | Compare and draw the proportions. Never turn them into seconds. |
| `regulation: "observed"` | The source has the reader watch a natural breath. | Not present it as an instruction to breathe in a set way. |

Use `stages` only when the source orders the blocks. Use `omissions` only when the remaining sequence is itself stated. If the source gives no sequence, use `unmappedReason`; never borrow one from another text.

## Findings

One record per outcome. `sampleSize` counts everyone in the reported comparison, across all the groups compared, and `population` says whether they were randomized, analysed or completers. Give the between-group result when the study has a comparison group. Check abstracts against the results tables; when they disagree, follow the table and say so in `limitations`.

## Glossary

| Word | Means |
| --- | --- |
| technique | One practice as people know it, with its names. The site calls it a practice. |
| prescription | What one source, or one arm of a study, describes. A practice file calls it a version. It isn't a recommendation. |
| pattern | The order of actions, airways and sounds, and nothing else. Sharing one says nothing about history, or about how a phase is done. |
| hold, rest | A hold is kept on purpose. A rest is a gap the source leaves alone. |
| breath, round, set | One pass in and out. One pass through everything a version describes. A group of rounds with a break between them. |
| cycle | Whatever that source calls a cycle. Older records use it for a breath and for a spell of breathing with its rest, so read the notes. New ones use breath, round or set. |
| `unspecified` | The source doesn't say. |
| `silent` | The source asks for silence. |
| omission | Something the source asks for that the drawing leaves out. It isn't something missing from the source. |

New pattern ids spell out the mechanics, as in `pat-in-nose-hold-full-out-mouth`. Older ids carry the name of the practice that came first, and that name means nothing.
