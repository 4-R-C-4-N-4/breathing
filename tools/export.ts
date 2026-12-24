import { checkAuthoredRecords, checkData, validateBundle, ValidationFailure, DATA_DIR } from './validate.js';
import { load } from './lib/load.js';
import { canonical } from './lib/schema.js';
import { guidesFor } from './lib/practice.js';
import type { AuthoredRecord, Bundle } from './lib/types.js';
import { RECORD_KINDS } from './lib/types.js';
import { prescriptionRefs } from './lib/refs.js';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

function sortById<T extends { id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Builds the portable edition from authored records: keep only reviewed
 * records reachable from a reviewed prescription (and findings reachable
 * from those), strip review metadata, sort deterministically by ID.
 * Throws ValidationFailure if the authoring set itself is invalid, or if
 * the resulting bundle fails validateBundle.
 */
export function buildPortableEdition(records: AuthoredRecord[], edition: string): Bundle {
  const authoringIssues = checkAuthoredRecords(records);
  if (authoringIssues.length > 0) throw new ValidationFailure(authoringIssues);

  const byId = new Map(records.map((r) => [r.id, r]));
  const reviewed = (id: string | null | undefined) => {
    if (!id) return false;
    const r = byId.get(id);
    return !!r && r.review.status === 'reviewed';
  };

  const keep = new Set<string>();

  // A prescription is reachable only when reviewed, and only when its own
  // dependencies (technique, pattern, passage) are also reviewed.
  for (const r of records) {
    if (r.kind !== 'prescriptions' || r.review.status !== 'reviewed') continue;
    const refs = prescriptionRefs(r.record).map((ref) => ref.id);
    if (!refs.every(reviewed)) continue;
    keep.add(r.id);
    for (const id of refs) keep.add(id);
  }

  // Techniques bring in every passage/prescription their kept names cite.
  for (const r of records) {
    if (r.kind !== 'techniques' || !keep.has(r.id)) continue;
    const rec = r.record as Record<string, unknown>;
    for (const n of (rec.names as Record<string, unknown>[]) ?? []) {
      if (n.passageId && reviewed(n.passageId as string)) keep.add(n.passageId as string);
      if (n.prescriptionId && keep.has(n.prescriptionId as string)) {
        /* already reachable via its own prescription reachability */
      }
    }
  }

  // Findings reachable from a kept, reviewed prescription, with a reviewed passage.
  for (const r of records) {
    if (r.kind !== 'findings' || r.review.status !== 'reviewed') continue;
    const rec = r.record as Record<string, unknown>;
    if (keep.has(rec.prescriptionId as string) && reviewed(rec.passageId as string)) {
      keep.add(r.id);
      keep.add(rec.passageId as string);
    }
  }

  // Passages bring in their reviewed source.
  for (const r of records) {
    if (r.kind !== 'passages' || !keep.has(r.id)) continue;
    const rec = r.record as Record<string, unknown>;
    if (reviewed(rec.sourceId as string)) keep.add(rec.sourceId as string);
  }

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
  for (const kind of RECORD_KINDS) {
    const items = records.filter((r) => r.kind === kind && keep.has(r.id)).map((r) => canonical(kind, r.record));
    const sorted = sortById(items as Array<Record<string, unknown> & { id: string }>);
    bundle[kind] = sorted;
  }

  validateBundle(bundle);
  return bundle;
}

/** An edition id that changes exactly when the content does, for releases nobody has named. */
export function contentEdition({ edition: _, ...content }: Bundle, guides: unknown): string {
  return `catalog-${createHash('sha256').update(JSON.stringify([content, guides])).digest('hex').slice(0, 10)}`;
}

function parseArgs(argv: string[]): { edition: string | null } {
  const idx = argv.indexOf('--edition');
  if (idx === -1) return { edition: null };
  if (!argv[idx + 1]) throw new Error('Usage: data:export [-- --edition <name>]');
  return { edition: argv[idx + 1] };
}

function main() {
  const { edition } = parseArgs(process.argv.slice(2));
  const loaded = load(DATA_DIR);
  const issues = checkData(loaded);
  if (issues.length) throw new ValidationFailure(issues);
  const bundle = buildPortableEdition(loaded.records, edition ?? 'unnamed');
  const guides = guidesFor(loaded.practices, new Set(bundle.techniques.map((t) => t.id as string)));
  if (!edition) bundle.edition = contentEdition(bundle, guides);
  const outDir = path.resolve(DATA_DIR, '../dist');
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'breathmark.json');
  writeFileSync(outPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  writeFileSync(path.join(outDir, 'guides.json'), `${JSON.stringify(guides, null, 1)}\n`, 'utf8');
  console.log(
    `Wrote ${outPath} (${bundle.edition}): ${bundle.sources.length} sources, ${bundle.passages.length} passages, ` +
      `${bundle.techniques.length} techniques, ${bundle.patterns.length} patterns, ` +
      `${bundle.prescriptions.length} prescriptions, ${bundle.findings.length} findings, ${guides.guides.length} guides.`
  );
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  try {
    main();
  } catch (e) {
    if (e instanceof ValidationFailure) {
      console.error(e.message);
      process.exitCode = 1;
    } else {
      throw e;
    }
  }
}
