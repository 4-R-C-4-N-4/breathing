// Shows a second reader what to check in one practice, then records their approval.
//   npm run review -- box-breathing                 what still needs a reader, and where to look
//   npm run review -- box-breathing --as your-name  stamp all of it as checked
import { checkData, DATA_DIR } from './validate.js';
import { load, matchesRevision, revisionOf } from './lib/load.js';
import type { Loaded, Stamp } from './lib/load.js';
import type { AuthoredRecord } from './lib/types.js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const stale = (r: AuthoredRecord) => r.review.status === 'draft' || !matchesRevision(r.record, r.review.revision);

/** The practice's own unread records, and the ones it leans on: shared records, and passages written in another practice. */
export function toReview({ records }: Loaded, slug: string): AuthoredRecord[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  // Generated patterns are read as part of the version they come from.
  const generated = (r: AuthoredRecord) => r.kind === 'patterns' && !!r.practice;
  const own = records.filter((r) => r.practice === slug && !generated(r));
  const shared = new Set<AuthoredRecord>();
  const follow = (value: unknown): void => {
    if (typeof value === 'string') {
      const r = byId.get(value);
      if (r && r.practice !== slug && !generated(r) && !shared.has(r)) { shared.add(r); follow(r.record); }
    } else if (value && typeof value === 'object') Object.values(value).forEach(follow);
  };
  own.forEach((r) => follow(r.record));
  return [...own, ...shared].filter(stale);
}

/** Records one reader's approval of the exact text as it stands. Returns what was stamped. */
export function approve(dataDir: string, slug: string, reviewer: string, date: string): string[] {
  const loaded = load(dataDir);
  const practice = loaded.practices.find((p) => p.slug === slug);
  if (!practice) throw new Error(`There is no data/practices/${slug}.json.`);
  if (loaded.issues.length) throw new Error(loaded.issues.map((i) => `${i.file} [${i.field}]: ${i.reason}`).join('\n'));
  const pending = toReview(loaded, slug);
  const writers = (name: string): string[] => loaded.practices.find((p) => p.slug === name)!.data.collectors;
  const authors: string[] = [...writers(slug), ...pending.flatMap((r) => (r.practice ? writers(r.practice) : [r.review.collector]))];
  if (authors.includes(reviewer)) throw new Error(`${reviewer} wrote some of this, so someone else has to check it.`);
  if (!pending.length) return [];

  // Each part is stamped beside the practice it is written in.
  for (const home of new Set(pending.flatMap((r) => r.practice ?? []))) {
    const own = pending.filter((r) => r.practice === home);
    const ids = new Set(own.map((r) => r.id));
    const kept: Stamp[] = loaded.stamps.get(home)!
      .map((s) => ({ ...s, records: Object.fromEntries(Object.entries(s.records).filter(([id]) => !ids.has(id))) }))
      .filter((s) => Object.keys(s.records).length);
    const stamp: Stamp = { collector: writers(home).join(', '), reviewer, date, records: Object.fromEntries(own.map((r) => [r.id, revisionOf(r.record)])) };
    mkdirSync(path.join(dataDir, 'reviews'), { recursive: true });
    writeFileSync(path.join(dataDir, 'reviews', `${home}.json`), `${JSON.stringify({ stamps: [...kept, stamp] }, null, 2)}\n`);
  }
  for (const r of pending.filter((x) => !x.practice)) {
    const file = JSON.parse(readFileSync(r.filePath, 'utf8'));
    file.review = { status: 'reviewed', collector: r.review.collector, reviewer, date, revision: revisionOf(r.record) };
    writeFileSync(r.filePath, `${JSON.stringify(file, null, 2)}\n`);
  }
  return pending.map((r) => r.id);
}

function main() {
  const [slug, flag, reviewer] = process.argv.slice(2);
  if (!slug || (flag && (flag !== '--as' || !reviewer))) throw new Error('Usage: npm run review -- <practice> [--as <your name>]');
  const loaded = load(DATA_DIR);
  if (!flag) {
    const practice = loaded.practices.find((p) => p.slug === slug);
    if (!practice) throw new Error(`There is no data/practices/${slug}.json.`);
    const pending = toReview(loaded, slug);
    const source = (id: unknown) => loaded.records.find((r) => r.id === id)?.record;
    if (!pending.length) { console.log(`Nothing to check: every part of ${slug} has been read as it stands.`); return; }
    console.log(`${practice.file}: ${pending.length} part(s) to check against the source.\n`);
    for (const r of pending) {
      const file = path.relative(process.cwd(), r.filePath);
      console.log(`- ${r.practice === slug ? r.at : r.at ? `${file}, ${r.at}` : file} (${r.id})`);
      if (r.kind === 'passages') console.log(`  Open: ${source(r.record.sourceId)?.title}, ${r.record.locator}\n  ${source(r.record.sourceId)?.url}`);
      if (r.kind === 'sources') console.log(`  Check title, edition, translator and rights: ${r.record.url}`);
    }
    if (practice.data.workingNotes) console.log(`\nFrom the collector: ${practice.data.workingNotes}`);
    console.log(`\nRead each passage in context. Compare names, order, airway, sound, units and anything left out.\nWhen it all matches: npm run review -- ${slug} --as <your name>`);
    return;
  }
  const before = checkData(loaded).filter((i) => !i.awaitingReview);
  if (before.length) throw new Error(`Fix this first (npm run data:check):\n${before.map((i) => `${i.file} [${i.field}]: ${i.reason}`).join('\n')}`);
  const done = approve(DATA_DIR, slug, reviewer, new Date().toISOString().slice(0, 10));
  console.log(done.length ? `${reviewer} approved ${done.length} part(s) of ${slug}. It goes out with the next export.` : `Nothing to check: ${slug} has been read as it stands.`);
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  try { main(); } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
}
