# Phase 1 · dev

Spec committed first (73ed260). Authorized release: tested dev → main → GitHub Actions Pages, replacing the placeholder only after checks.

- Parent: BDF 0.1 contract, fixtures, CLI, portability, integration, independent review and publication. Baseline: no existing tests.
- Contract 029843f passed the schema test. Parallel worktrees dispatched from this baseline: tooling (`tools/{validate,export}.ts`, format tests), reader (`apps/web`), research (`data`, `research`). Workers commit locally only; root scripts and progress stay with parent.
- CLI fixture lookup passed in a standalone temporary directory. Study collection: five draft accounts from three papers (b44cac6); independent recheck pending. Production build and CLI checks await reviewed data. Node 22.23.4 and Astro 7.5.3, npm audit clean with CSS selector overrides.
- Integrated tooling, reader and draft sources at a44c31b. Independent code and two editorial reviews dispatched. Added missing Śītalī and Bhrāmarī candidates. Initial fixture tests passed but a sample-mode test overwrote the production folder; replaced it with a read-only byte check. Stricter preferred-language checks exposed draft labeling gaps.
- Release gates: editorial recheck against originals; code review; deterministic reviewed export; isolated Node lookup; mobile and desktop web checks under `/breathing/`; verify exact commit, live navigation and JSON.
