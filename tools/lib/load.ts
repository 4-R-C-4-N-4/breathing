// Reads data/: one file per practice, plus the linked records that practices share.
import type { AuthoredRecord, Review, ValidationIssue } from './types.js';
import { RECORD_KINDS, ValidationFailure } from './types.js';
import { canonical } from './schema.js';
import { checkPractice, expandPractice, mechanicsKey } from './practice.js';
import { prescriptionRefs } from './refs.js';
import type { PracticeFile } from './practice.js';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/** One reviewer's approval of exact texts. `npm run review` writes these. */
export interface Stamp { collector: string; reviewer: string; date: string; records: Record<string, string> }
export interface Loaded { records: AuthoredRecord[]; practices: PracticeFile[]; stamps: Map<string, Stamp[]>; issues: ValidationIssue[] }

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);

/** Identifies the content a reviewer read. Reordering keys does not change it. */
export const revisionOf = (record: Record<string, unknown>) => sha256(JSON.stringify(sorted(record)));

/** Stamps made before 0.3 hashed the record in the key order it was written in. They still count. */
export const matchesRevision = (record: Record<string, unknown>, revision: string) =>
  revision === revisionOf(record) || revision === sha256(JSON.stringify(record));

const relative = (file: string) => path.relative(process.cwd(), file) || file;
const jsonFiles = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(dir, f)) : []);

export function load(dataDir: string): Loaded {
  const issues: ValidationIssue[] = [];
  const records: AuthoredRecord[] = [];
  const practices: PracticeFile[] = [];
  const stamps = new Map<string, Stamp[]>();
  const read = (file: string): any => {
    try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) {
      issues.push({ file: relative(file), field: 'JSON', reason: (e as Error).message });
      return null;
    }
  };

  for (const kind of RECORD_KINDS) {
    for (const filePath of jsonFiles(path.join(dataDir, kind))) {
      const parsed = read(filePath);
      if (parsed) records.push({ kind, id: path.basename(filePath, '.json'), filePath, record: parsed.record, review: parsed.review });
    }
  }

  // Guides had their own files before 0.3. Refuse them, so one from an older branch is moved and not dropped.
  for (const file of jsonFiles(path.join(dataDir, 'guides'))) {
    issues.push({ file: relative(file), field: 'guide', reason: 'a guide now lives in its practice file. Move this into data/practices/ under "guide", as docs/add-a-practice.md shows.' });
  }

  const known = new Map(records.filter((r) => r.kind === 'patterns' && Array.isArray(r.record?.phases)).map((r) => [mechanicsKey(r.record.phases as any[]), r.id]));
  const generated = new Map<string, AuthoredRecord>();
  for (const filePath of jsonFiles(path.join(dataDir, 'practices'))) {
    const slug = path.basename(filePath, '.json');
    const data = read(filePath);
    if (!data) continue;
    const practice: PracticeFile = { slug, file: relative(filePath), data };
    practices.push(practice);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) issues.push({ file: practice.file, field: 'file name', reason: 'use lowercase letters, digits and hyphens. It becomes the permanent id.' });
    const found = checkPractice(practice);
    issues.push(...found);
    if (found.length) continue;

    const reviewFile = path.join(dataDir, 'reviews', `${slug}.json`);
    const own: Stamp[] = (existsSync(reviewFile) && read(reviewFile)?.stamps) || [];
    stamps.set(slug, own);
    const expanded = expandPractice(practice, known);
    const reviewOf = (id: string, record: Record<string, unknown>): Review => {
      const mine = own.filter((s) => s.records[id]);
      const stamp = mine.find((s) => matchesRevision(record, s.records[id])) ?? mine.at(-1);
      return stamp
        ? { status: 'reviewed', collector: stamp.collector, reviewer: stamp.reviewer, date: stamp.date, revision: stamp.records[id] }
        : { status: 'draft', collector: data.collectors.join(', ') };
    };
    // A generated pattern only repeats a version's phases, and its id spells them out. Whoever approved the version has read it.
    const reviewOfPattern = (id: string, record: Record<string, unknown>): Review => {
      const users = expanded.filter((r) => r.kind === 'prescriptions' && prescriptionRefs(r.record).some((ref) => ref.id === id)).map((r) => reviewOf(r.id, r.record));
      const read = users.find((r) => r.status === 'reviewed');
      return read ? { ...read, revision: revisionOf(record) } as Review : users[0];
    };
    for (const { kind, id, at, record } of expanded) {
      const review = kind === 'patterns' ? reviewOfPattern(id, record) : reviewOf(id, record);
      const entry: AuthoredRecord = { kind, id, filePath, at, practice: slug, record: canonical(kind, record), review };
      const twin = kind === 'patterns' ? generated.get(id) : undefined;
      if (twin) { if (twin.review.status === 'draft') twin.review = review; continue; }
      if (kind === 'patterns') generated.set(id, entry);
      records.push(entry);
    }
    const ids = new Set(expanded.map((r) => r.id));
    for (const id of new Set(own.flatMap((s) => Object.keys(s.records)))) {
      if (!ids.has(id)) issues.push({ file: practice.file, field: 'id', reason: `"${id}" was reviewed and is now gone. Ids are permanent, so bring it back. If you mean to remove it, take it out of ${relative(reviewFile)} too.` });
    }
  }
  // A review without its practice means a published file was renamed or deleted. Its links would stop working unnoticed.
  for (const file of jsonFiles(path.join(dataDir, 'reviews'))) {
    const name = path.basename(file);
    if (existsSync(path.join(dataDir, 'practices', name))) continue;
    issues.push({ file: relative(file), field: 'file name', reason: `data/practices/${name} was reviewed and is now gone. The file name is a permanent id, so bring it back. If you mean to remove the practice, delete this file too.` });
  }
  return { records, practices, stamps, issues };
}

/** Everything in data/ as linked records. Refuses to continue past a file it can't read. */
export function readAuthoredRecords(dataDir: string): AuthoredRecord[] {
  const { records, issues } = load(dataDir);
  if (issues.length) throw new ValidationFailure(issues);
  return records;
}
