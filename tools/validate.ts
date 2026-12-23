import { getBundleValidator } from './lib/schema.js';
import { checkGraph } from './lib/graph.js';
import type { Bundle, ValidationIssue, AuthoredRecord, Review } from './lib/types.js';
import { ValidationFailure, RECORD_KINDS } from './lib/types.js';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export { ValidationFailure } from './lib/types.js';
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
    for (const err of (check.errors as Array<{ instancePath: string; message?: string }>) ?? []) {
      issues.push({
        file: 'bundle',
        field: err.instancePath || '(root)',
        reason: err.message ?? 'schema violation',
      });
    }
  } else {
    issues.push(...checkGraph(bundle as Bundle));
  }
  if (issues.length > 0) throw new ValidationFailure(issues);
}

export function revisionOf(record: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(record), 'utf8').digest('hex');
}

/** Reads every `data/<kind>/<id>.json` authoring file into a flat list. */
export function readAuthoredRecords(dataDir: string): AuthoredRecord[] {
  const out: AuthoredRecord[] = [];
  for (const kind of RECORD_KINDS) {
    const dir = path.join(dataDir, kind);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir).sort()) {
      if (!entry.endsWith('.json')) continue;
      const filePath = path.join(dir, entry);
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      const id = entry.slice(0, -'.json'.length);
      out.push({ kind, id, filePath, record: parsed.record, review: parsed.review });
    }
  }
  return out;
}

const FIXTURES_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/0.1/example.json'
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
      const expected = revisionOf(r.record);
      if (review.revision !== expected) {
        issues.push({
          file,
          field: 'review.revision',
          reason: `revision '${review.revision}' does not match sha256 of the current record ('${expected}'); re-review after edits`,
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
    if (r.kind === 'prescriptions') {
      deps.push(rec.techniqueId as string, rec.passageId as string);
      if (rec.patternId) deps.push(rec.patternId as string);
      const {timing,session}=rec as {timing:{passageId?:string,passageIds?:string[]},session:Record<string,{passageId:string}|null>};
      for(const ref of [timing?.passageId,...(timing?.passageIds??[]), session?.duration?.passageId,session?.repetitions?.passageId]){
        if(ref) deps.push(ref);
      }
    }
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
      });
    }
  }

  return issues;
}

/** Builds a catalog-mode bundle (all authored records) for whole-dataset checks. */
export function toCatalogBundle(records: AuthoredRecord[], edition = 'dev'): Bundle {
  const bundle: Bundle = {
    formatVersion: '0.1',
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

function main() {
  const dataDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../data'
  );
  const records = readAuthoredRecords(dataDir);
  const issues = checkAuthoredRecords(records);
  const bundle = toCatalogBundle(records);
  try {
    validateBundle(bundle);
  } catch (e) {
    if (e instanceof ValidationFailure) issues.push(...e.issues);
    else throw e;
  }
  if (issues.length > 0) {
    for (const i of issues) console.error(`${i.file} [${i.field}]: ${i.reason}`);
    console.error(`\n${issues.length} issue(s) found.`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${records.length} authored record(s), no issues.`);
  }
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) main();
