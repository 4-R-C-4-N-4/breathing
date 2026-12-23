# Breathmark Data Format 0.1

[Schema](bundle.schema.json) · [Relationships and timing](../../docs/spec.md#breathmark-data-format-01) · [Synthetic example](../../fixtures/0.1/example.json)

A bundle is UTF-8 JSON. Accept exactly `formatVersion: "0.1"`; distinguish `fixture` from `catalog`. Read `edition` as a snapshot ID, not a version negotiation mechanism. Changing a label does not change its record ID. Never interpret IDs, record order, or similar mechanics as evidence for lineage. A new format needs a separate directory, migration example and consumer tests.

## Reading a bundle

1. Index each collection by `id`. Filter a technique’s names by the selected prescription: names without `prescriptionId` apply to every version. Keep all matching techniques for ambiguous names.
2. Read `prescription.passageId → passage.sourceId` for provenance. Names can have their own citations. Follow `finding.prescriptionId` only for the tested version. An empty findings list is not a null study result.
3. A null pattern means no faithful representation here. Otherwise read the ordered phases as written. `unspecified` records a gap in the description; `silent` is a positive assertion. Repeated intakes are separate actions. Ratios have no unit, fixed durations are in milliseconds, and variable rules remain prose. Never derive a session, dosage or clinical recommendation from this file.
4. For quantities in `session`, preserve the stated unit and passage. Null means no exact value encoded; read the notes for approximate durations. Optional Guru links point to other reading, not validation.

## Contributing

Follow the [collection protocol](../../docs/spec.md#collection-round). Store each record under `data/<collection>/<id>.json` alongside its review metadata, e.g. `{ "record": { … }, "review": { "status": "draft", "collector": "…" } }`. Never check in restricted source material. Independent review checks the actual passage and the mapping. Do not self-approve. An edit requires new review. The workflow is editorial, not medical certification or a digital signature.
