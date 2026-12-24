import { getBundleValidator } from './lib/schema.js';
import { checkGraph } from './lib/graph.js';
import { prescriptionRefs } from './lib/refs.js';
import { explain, nearest } from './lib/explain.js';
import { load, matchesRevision } from './lib/load.js';
import type { Loaded } from './lib/load.js';
import type { Bundle, ValidationIssue, AuthoredRecord, Review } from './lib/types.js';
import { ValidationFailure, RECORD_KINDS } from './lib/types.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export { ValidationFailure } from './lib/types.js';
export { readAuthoredRecords, revisionOf } from './lib/load.js';
export type { Bundle, AuthoredRecord, Review } from './lib/types.js';

/**
 * Validates a complete portable-edition-shaped bundle: JSON Schema conformance
 * plus graph-level checks (duplicate IDs, dangling or wrong-kind references,
 * unmapped-pattern provenance). Pure and side-effect free; throws
 * ValidationFailure on any violation, otherwise returns silently.
 */
export function validateBundle(bundle: unknown): asserts bundle is Bundle {
  const issues: ValidationIssue[] = [];
  const check = getBundleValidator();
  if (!check(bundle)) {
    for (const { field, reason } of explain(check.errors)) {
      // Name the record, not its position in the bundle.
      const [, kind, index, rest] = /^(\w+)\[(\d+)\]\.?(.*)$/.exec(field) ?? [];
      const id = kind && (bundle as any)?.[kind]?.[index]?.id;
      issues.push(id ? { file: `${kind}/${id}`, field: rest || '(root)', reason } : { file: 'bundle', field, reason });
    }
  } else {
    issues.push(...checkGraph(bundle as Bundle));
  }
  if (issues.length > 0) throw new ValidationFailure(issues);
}

const FIXTURES_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/0.3/example.json'
);

/** IDs reserved by the frozen fixture; authored records must never reuse them. */
export function reservedFixtureIds(): Set<string> {
  const fixture = JSON.parse(readFileSync(FIXTURES_PATH, 'utf8'));
  const ids = new Set<string>();
  for (const kind of RECORD_KINDS) {
    for (const record of fixture[kind] ?? []) ids.add(record.id as string);
  }
  return ids;
}

/**
 * Authoring-level checks on top of validateBundle: wrapper shape, review
 * revision correctness, no reviewed record depending on a draft, and no
 * reuse of IDs reserved by the frozen fixture. Returns every issue found
 * instead of throwing on the first, so `npm run data:check` reports fully.
 */
export function checkAuthoredRecords(records: AuthoredRecord[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const reserved = reservedFixtureIds();
  const reviewById = new Map<string, Review>();
  const kindById = new Map<string, AuthoredRecord['kind']>();

  for (const r of records) {
    const file = path.relative(process.cwd(), r.filePath);
    if (r.id !== r.record?.id) {
      issues.push({
        file,
        field: 'record.id',
        reason: `filename ID '${r.id}' does not match record.id '${r.record?.id}'`,
      });
    }
    if (reserved.has(r.id)) {
      issues.push({ file, field: 'id', reason: `'${r.id}' is reserved by the frozen fixture` });
    }
    const review = r.review as Review | undefined;
    if (!review || typeof review !== 'object') {
      issues.push({ file, field: 'review', reason: 'missing review metadata' });
      continue;
    }
    if (review.status === 'draft') {
      if (!review.collector) {
        issues.push({ file, field: 'review.collector', reason: 'draft requires a collector' });
      }
    } else if (review.status === 'reviewed') {
      if (!review.collector || !review.reviewer || !review.date) {
        issues.push({
          file,
          field: 'review',
          reason: 'reviewed record requires collector, reviewer and date',
        });
      }
      if (review.collector && review.reviewer && review.collector === review.reviewer) {
        issues.push({
          file,
          field: 'review.reviewer',
          reason: 'a collector cannot review their own extraction',
        });
      }
      if (!matchesRevision(r.record, review.revision)) {
        issues.push({
          file,
          field: r.at ?? 'review.revision',
          reason: `changed since ${review.reviewer} reviewed it, so that review no longer counts. Another reader can check it and run: npm run review -- ${r.practice ?? r.id} --as <name>`,
          awaitingReview: true,
        });
      }
    } else {
      issues.push({ file, field: 'review.status', reason: `unknown status '${(review as { status?: unknown }).status}'` });
    }
    reviewById.set(r.id, review);
    kindById.set(r.id, r.kind);
  }

  // Reviewed records may not depend on a draft record they reference.
  const byId = new Map(records.map((r) => [r.id, r]));
  function dependsOnDraft(r: AuthoredRecord): string | null {
    const deps: string[] = [];
    const rec = r.record as Record<string, unknown>;
    if (r.kind === 'passages') deps.push(rec.sourceId as string);
    if (r.kind === 'techniques') {
      for (const n of (rec.names as Record<string, unknown>[]) ?? []) {
        if (n.passageId) deps.push(n.passageId as string);
        if (n.prescriptionId) deps.push(n.prescriptionId as string);
      }
    }
    if (r.kind === 'prescriptions') deps.push(...prescriptionRefs(rec).map((ref) => ref.id));
    if (r.kind === 'findings') {
      deps.push(rec.prescriptionId as string, rec.passageId as string);
    }
    for (const depId of deps) {
      const dep = byId.get(depId);
      if (dep && dep.review.status === 'draft') return depId;
    }
    return null;
  }
  for (const r of records) {
    if (r.review?.status !== 'reviewed') continue;
    const draftDep = dependsOnDraft(r);
    if (draftDep) {
      issues.push({
        file: path.relative(process.cwd(), r.filePath),
        field: 'review',
        reason: `reviewed record depends on draft record '${draftDep}'`,
        awaitingReview: true,
      });
    }
  }

  return issues;
}

/** Builds a catalog-mode bundle (all authored records) for whole-dataset checks. */
export function toCatalogBundle(records: AuthoredRecord[], edition = 'dev'): Bundle {
  const bundle: Bundle = {
    formatVersion: '0.3',
    edition,
    mode: 'catalog',
    sources: [],
    passages: [],
    techniques: [],
    patterns: [],
    prescriptions: [],
    findings: [],
  };
  for (const r of records) (bundle[r.kind] as Record<string, unknown>[]).push(r.record);
  return bundle;
}

/** Points an issue about a record at the file and place where it was written. */
function locate(issue: ValidationIssue, records: AuthoredRecord[]): ValidationIssue {
  const [kind, id] = issue.file.split('/');
  const r = records.find((x) => x.kind === kind && x.id === id);
  if (!r) return issue;
  return { ...issue, file: path.relative(process.cwd(), r.filePath), field: [r.at, issue.field].filter(Boolean).join(' · ') };
}

/** Everything wrong with data/, in the author's terms. Empty means it can be exported. */
export function checkData({ records, issues }: Loaded): ValidationIssue[] {
  const all = [...issues, ...checkAuthoredRecords(records)];
  const dois = new Map<string, string>();
  for (const { record, kind, id, filePath } of records) {
    if (kind !== 'sources' || !record.doi) continue;
    const doi = String(record.doi).toLowerCase();
    if (dois.has(doi)) all.push({ file: path.relative(process.cwd(), filePath), field: 'doi', reason: `"${dois.get(doi)}" is already this paper. Cite that one.` });
    else dois.set(doi, id);
  }
  try {
    validateBundle(toCatalogBundle(records));
  } catch (e) {
    if (!(e instanceof ValidationFailure)) throw e;
    // A practice that could not be read leaves dangling links behind. Report the cause, not the echo.
    all.push(...e.issues.filter((i) => !issues.length || !/^no such/.test(i.reason)).map((i) => locate(i, records)));
  }
  return all;
}

/** Hints that never block: words nobody has used before, and names that may already be here. */
export function hints({ practices, records }: Loaded, vocabulary: Record<string, Record<string, string>>): string[] {
  const out: string[] = [];
  const unknown = (file: string, list: string, word: string) => {
    if (vocabulary[list][word]) return;
    const close = nearest(word, Object.keys(vocabulary[list]));
    out.push(`${file}: "${word}" is new in ${list}.${close ? ` Did you mean "${close}"?` : ''} If you mean it, add a line for it to data/vocabulary.json.`);
  };
  for (const p of practices) {
    for (const l of p.data.lineages ?? []) unknown(p.file, 'lineages', l);
    for (const s of p.data.settings ?? []) unknown(p.file, 'settings', s);
    for (const v of p.data.versions ?? []) for (const o of v.omissions ?? []) unknown(p.file, 'omissions', o.kind);
  }
  for (const r of records) if (r.kind === 'sources') unknown(path.relative(process.cwd(), r.filePath), 'sourceKinds', String(r.record.kind));

  const address = (r: AuthoredRecord) => String(r.record.url).replace(/\/+$/, '').toLowerCase();
  const sources = records.filter((r) => r.kind === 'sources');
  for (const r of sources.filter((x) => x.review?.status === 'draft')) {
    const twin = sources.find((o) => o !== r && address(o) === address(r));
    if (twin) out.push(`${path.relative(process.cwd(), r.filePath)}: "${twin.id}" has the same address. If it is the same source, cite that one.`);
  }

  const fold = (t: string) => t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const waiting = new Set(waitingForReview(records));
  for (const p of practices.filter((x) => waiting.has(x.slug))) {
    for (const n of p.data.names) {
      const twin = practices.find((o) => o !== p && o.data.names.some((m: { text: string }) => fold(m.text) === fold(n.text)));
      if (twin) out.push(`${p.file}: "${n.text}" is also a name in ${twin.file}. If it is the same practice from another source, add a version there instead.`);
    }
  }
  return out;
}

/** Practices with something a second reader has not approved yet. */
export const waitingForReview = (records: AuthoredRecord[]) =>
  [...new Set(records.filter((r) => r.practice && r.review.status === 'draft').map((r) => r.practice!))];

export const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');

function main() {
  const loaded = load(DATA_DIR);
  const issues = checkData(loaded);
  const vocabulary = JSON.parse(readFileSync(path.join(DATA_DIR, 'vocabulary.json'), 'utf8'));
  for (const i of issues) console.error(`${i.file} [${i.field}]: ${i.reason}`);
  for (const h of hints(loaded, vocabulary)) console.log(`note: ${h}`);
  if (issues.length > 0) {
    console.error(`\n${issues.length} issue(s) found.`);
    process.exitCode = 1;
    return;
  }
  const waiting = waitingForReview(loaded.records);
  console.log(`OK: ${loaded.practices.length} practices, ${loaded.records.length} records, no issues.`);
  for (const slug of waiting) console.log(`Waiting for a second reader, not published yet: ${slug} (npm run review -- ${slug})`);
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) main();
