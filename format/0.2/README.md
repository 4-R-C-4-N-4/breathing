# Breathmark Data Format 0.2

[Schema](bundle.schema.json) · [Relationships and timing](../../docs/spec.md#breathmark-data-format-01) · [Synthetic example](../../fixtures/0.2/example.json)

A bundle is UTF-8 JSON. Accept exactly `formatVersion: "0.2"`; distinguish `fixture` from `catalog`. Read `edition` as a snapshot ID, not a version negotiation mechanism. Changing a label does not change its record ID. Never interpret IDs, record order, or similar mechanics as evidence for lineage. A new format needs a separate directory, migration example and consumer tests.

## Reading a bundle

1. Index each collection by `id`. Filter a technique’s names by the selected prescription: names without `prescriptionId` apply to every version. Keep all matching techniques for ambiguous names.
2. Read `prescription.passageId → passage.sourceId` for provenance. Names can have their own citations. Follow `finding.prescriptionId` only for the tested version. An empty findings list is not a null study result.
3. A version has one `patternId`, or `stages`, or neither. Neither means the source does not state a sequence: show `unmappedReason`. Otherwise read the ordered phases as written. `unspecified` records a gap in the description; `silent` is a positive assertion. Repeated intakes are separate actions. Ratios have no unit, fixed durations are in milliseconds, and variable rules remain prose. Never derive a session, dosage or clinical recommendation from this file.
4. For quantities in `session`, preserve the stated unit and passage. Null means no exact value encoded; read the notes for approximate durations. Optional Guru links point to other reading, not validation.

## New in 0.2

Every 0.1 record is valid in 0.2. To migrate a 0.1 bundle, change `formatVersion`. Readers must handle these optional prescription fields:

| Field | Meaning | A reader must |
| --- | --- | --- |
| `stages[]` | Ordered blocks, each with `patternId`, `timing` and `repetitions` (or null). `patternId` is null and the top-level timing is unspecified. `session.repetitions` counts the whole sequence. | Keep the order. Never flatten it into one repeating breath. |
| `omissions[]` | Cited parts of the instruction that phases cannot express: `movement`, `muscular`, `visualisation`, `articulation`, `breath-volume` or `other`. | Mark the drawing as partial and show each description. |
| `timing.ratio` | Known proportions alongside a `variable` rule, for example equal sides at a personal pace. | Compare and draw the proportions. Never turn them into seconds. |
| `regulation: "observed"` | The source has the reader watch a natural breath. | Not present it as an instruction to breathe in a set way. |

Use `stages` only when the source orders the blocks. Use `omissions` only when the remaining sequence is itself stated. If the source gives no sequence, use `unmappedReason`; never borrow one from another text.

## Findings

One record per outcome. `sampleSize` counts everyone in the reported comparison, across all the groups compared, and `population` says whether they were randomized, analysed or completers. Give the between-group result when the study has a comparison group. Check abstracts against the results tables; when they disagree, follow the table and say so in `limitations`.

## Contributing

Follow the [collection protocol](../../docs/spec.md#collection-round). Store each record under `data/<collection>/<id>.json` alongside its review metadata, e.g. `{ "record": { … }, "review": { "status": "draft", "collector": "…" } }`. Never check in restricted source material. Independent review checks the actual passage and the mapping. Do not self-approve. An edit requires new review. The workflow is editorial, not medical certification or a digital signature.
