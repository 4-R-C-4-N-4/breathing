import { readAuthoredRecords, checkAuthoredRecords, validateBundle, ValidationFailure } from './validate.js';
import type { AuthoredRecord, Bundle } from './lib/types.js';
import { RECORD_KINDS } from './lib/types.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STRIPPED_KEYS = ['record', 'review']; // authoring wrapper keys stripped from the export

/** Strips review workflow metadata, keeping only the bare BDF record. */
function toExportRecord(r: AuthoredRecord): Record<string, unknown> {
  void STRIPPED_KEYS;
  return r.record;
}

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
    const rec = r.record as Record<string, unknown>;
    const techOk = reviewed(rec.techniqueId as string);
    const patternOk = rec.patternId === null || reviewed(rec.patternId as string);
    const passageOk = reviewed(rec.passageId as string);
    if (!techOk || !patternOk || !passageOk) continue;
    keep.add(r.id);
    keep.add(rec.techniqueId as string);
    if (rec.patternId) keep.add(rec.patternId as string);
    const {timing,session}=rec as {timing:{passageId?:string,passageIds?:string[]},session:Record<string,{passageId:string}|null>};
    for(const ref of [timing?.passageId,...(timing?.passageIds??[]), session?.duration?.passageId,session?.repetitions?.passageId]){
      if(ref) keep.add(ref);
    }
    keep.add(rec.passageId as string);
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
  for (const kind of RECORD_KINDS) {
    const items = records.filter((r) => r.kind === kind && keep.has(r.id)).map(toExportRecord);
    const sorted = sortById(items as Array<Record<string, unknown> & { id: string }>);
    bundle[kind] = sorted;
  }

  validateBundle(bundle);
  return bundle;
}

function parseArgs(argv: string[]): { edition: string } {
  const idx = argv.indexOf('--edition');
  if (idx === -1 || !argv[idx + 1]) {
    throw new Error('Usage: data:export -- --edition <immutable-id>');
  }
  return { edition: argv[idx + 1] };
}

function stableStringify(bundle: Bundle): string {
  // Key order matches the schema's declared property order; array order is
  // already sorted by ID. json stringify with explicit key order per object.
  const order: (keyof Bundle)[] = [
    'formatVersion',
    'edition',
    'mode',
    'sources',
    'passages',
    'techniques',
    'patterns',
    'prescriptions',
    'findings',
  ];
  const ordered: Record<string, unknown> = {};
  for (const key of order) ordered[key] = bundle[key];
  return JSON.stringify(ordered, null, 2) + '\n';
}

function main() {
  const { edition } = parseArgs(process.argv.slice(2));
  const toolsDir = path.dirname(fileURLToPath(import.meta.url));
  const dataDir = path.resolve(toolsDir, '../data');
  const records = readAuthoredRecords(dataDir);
  const bundle = buildPortableEdition(records, edition);
  const outDir = path.resolve(toolsDir, '../dist');
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'breathmark.json');
  writeFileSync(outPath, stableStringify(bundle), 'utf8');
  console.log(
    `Wrote ${outPath}: ${bundle.sources.length} sources, ${bundle.passages.length} passages, ` +
      `${bundle.techniques.length} techniques, ${bundle.patterns.length} patterns, ` +
      `${bundle.prescriptions.length} prescriptions, ${bundle.findings.length} findings.`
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
