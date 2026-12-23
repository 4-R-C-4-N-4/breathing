# Phase 1 · dev

Spec committed first (73ed260). Authorized release: tested dev → main → GitHub Actions Pages, replacing the placeholder only after checks.

- Parent: BDF 0.1 contract, fixtures, CLI, portability, integration, independent review and publication. Baseline: no existing tests.
- Contract 029843f passed the schema test. Parallel worktrees dispatched from this baseline: tooling (`tools/{validate,export}.ts`, format tests), reader (`apps/web`), research (`data`, `research`). Workers commit locally only; root scripts and progress stay with parent.
- Release gates: editorial recheck against originals; code review; deterministic reviewed export; isolated Node lookup; mobile and desktop web checks under `/breathing/`; verify exact commit, live navigation and JSON.
