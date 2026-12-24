import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkData, hints, toCatalogBundle, validateBundle, waitingForReview } from '../tools/validate.js';
import { load } from '../tools/lib/load.js';
import { checkPractice, expandPractice } from '../tools/lib/practice.js';
import { approve, toReview } from '../tools/review.js';
import { buildPortableEdition, contentEdition } from '../tools/export.js';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const guide = { for: ['calm'], summary: 'In and out.', steps: ['In.', 'Out.'], minutes: 1, stages: [{ phases: [{ do: 'in', seconds: 4 }, { do: 'out', seconds: 4 }] }] };
const passage = { source: 'src-sample', locator: 'p. 1', summary: 'Synthetic test only.' };
const practice = (over: Record<string, unknown> = {}): any => structuredClone({
  collectors: ['alice'], names: [{ text: 'Sample breath', lang: 'en' }], lineages: ['hatha-yoga'], guide,
  versions: [{ passage, phases: [{ do: 'in', via: 'nose', count: 4 }, { do: 'hold', count: 2 }, { do: 'out', via: 'nose', count: 4 }] }], ...over,
});
const check = (data: unknown) => checkPractice({ slug: 'sample', file: 'sample.json', data: data as any }).map((i) => `${i.field}: ${i.reason}`);

function folder(t: TestContext) {
  const dir = mkdtempSync(path.join(tmpdir(), 'practice-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'practices'));
  mkdirSync(path.join(dir, 'sources'));
  const save = (name: string, data: unknown) => writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(data));
  save('sources/src-sample', {
    record: { id: 'src-sample', kind: 'text', title: 'Sample', creators: ['Someone'], edition: 'First', language: 'en', url: 'https://example.org/', accessed: '2026-01-01', rights: 'Test only' },
    review: { status: 'draft', collector: 'alice' },
  });
  const issues = () => checkData(load(dir)).map((i) => `${i.field}: ${i.reason}`);
  const publish = () => buildPortableEdition(load(dir).records, 'e');
  return { dir, save, issues, publish };
}

test('one file becomes a complete set of linked records', (t) => {
  const { dir, save, issues } = folder(t);
  save('practices/sample', practice());
  assert.deepEqual(issues(), []);
  const bundle = toCatalogBundle(load(dir).records);
  assert.doesNotThrow(() => validateBundle(bundle));
  assert.deepEqual([bundle.techniques, bundle.prescriptions, bundle.passages, bundle.patterns].map(([r]) => r.id),
    ['tech-sample', 'rx-sample', 'pass-sample', 'pat-in-nose-hold-full-out-nose']);
  assert.deepEqual((bundle.techniques[0].names as unknown[])[0], { text: 'Sample breath', lang: 'en', role: 'preferred', passageId: 'pass-sample' });
});

test('the example in the instructions is a valid practice', () => {
  const [, json] = /```json\n([\s\S]+?)```/.exec(readFileSync('docs/add-a-practice.md', 'utf8'))!;
  assert.deepEqual(check(JSON.parse(json)), []);
});

test('awkward practices fit without losing a word', (t) => {
  const { save, issues } = folder(t);
  for (const [name, version] of Object.entries<any>(read('fixtures/0.3/awkward-versions.json'))) {
    const data = practice({ versions: [version] });
    assert.deepEqual(check(data), [], name);
    save('practices/sample', data);
    assert.deepEqual(issues(), [], `${name}: data:check`);
    const records = expandPractice({ slug: 'sample', file: '', data }, new Map());
    const source = read('fixtures/0.3/example.json').sources[0];
    const bundle: any = { formatVersion: '0.3', edition: 'e', mode: 'catalog', sources: [{ ...source, id: 'src-sample' }], passages: [], techniques: [], patterns: [], prescriptions: [], findings: [] };
    for (const r of records) bundle[r.kind].push(r.record);
    assert.doesNotThrow(() => validateBundle(bundle), name);
    const text = JSON.stringify(bundle);
    const words = (v: any): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object'
      ? Object.entries(v).flatMap(([k, x]) => (['do', 'via', 'sound'].includes(k) ? [] : words(x))) : []);
    for (const w of words(version)) assert(text.includes(JSON.stringify(w).slice(1, -1)), `${name}: lost "${w}"`);
  }
});

test('timing uses the plainest form that keeps every number', () => {
  const timing = (phases: unknown[], over = {}) => {
    const data = practice({ versions: [{ passage, phases, ...over }] });
    assert.deepEqual(check(data), []);
    return expandPractice({ slug: 'sample', file: '', data }, new Map()).find((r) => r.kind === 'prescriptions')!.record.timing;
  };
  const cite = ['pass-sample', 'pass-sample'];
  assert.deepEqual(timing([{ do: 'in' }, { do: 'out' }]), { kind: 'unspecified' });
  assert.deepEqual(timing([{ do: 'in', seconds: 5.5 }, { do: 'out', seconds: 5.5 }]), { kind: 'fixed-ms', values: [5500, 5500], passageIds: cite });
  assert.deepEqual(timing([{ do: 'in', count: 6 }, { do: 'out', count: 6 }], { countedIn: 'pulse beats' }), { kind: 'ratio', values: [6, 6], passageIds: cite, countedIn: 'pulse beats' });
  assert.deepEqual(timing([{ do: 'in', count: 1 }, { do: 'out', count: 2 }], { timing: 'At ease.' }), { kind: 'variable', rule: 'At ease.', passageId: 'pass-sample', ratio: { values: [1, 2], passageIds: cite } });
  assert.deepEqual(timing([{ do: 'in', seconds: [2, 3] }, { do: 'out' }]), { kind: 'by-phase', phases: [{ unit: 'ms', value: 2000, max: 3000 }, null], passageId: 'pass-sample' });
});

test('a slip gets one line that says where it is and what to write', () => {
  const cases: [string, (p: any) => void, string][] = [
    ['route', (p) => { p.versions[0].phases[0].via = 'left-nostril'; }, 'versions[0].phases[0].via: "left-nostril" is not one of: nose, mouth, left nostril, right nostril. Did you mean "left nostril"?'],
    ['action', (p) => { p.versions[0].phases[0].do = 'inhale'; }, 'versions[0].phases[0].do: "inhale" is not one of: in, out, hold, rest. Did you mean "in"?'],
    ['guide field', (p) => { p.guide.minuets = 3; }, 'guide: unknown field "minuets". Did you mean "minutes"?'],
    ['range as text', (p) => { p.versions[0].phases[0] = { do: 'in', seconds: '4-6' }; }, 'versions[0].phases[0].seconds: "4-6" should be a number, or [from, to] for a range.'],
    ['nothing drawn', (p) => { delete p.versions[0].phases; }, 'versions[0]: use one of phases, stages or unmappedReason.'],
    ['lone hold', (p) => { p.versions[0].phases = [{ do: 'hold' }]; }, 'versions[0].phases[0]: nothing before this hold shows whether the lungs are full or empty. Add "lungs": "full" or "lungs": "empty".'],
    ['open breath', (p) => { p.guide.stages[0].phases[0].open = true; }, 'guide.stages[0].phases[0]: only a hold can be open.'],
    ['no guide', (p) => { delete p.guide; }, 'guide: give either a guide, or readingOnly with the reason there is nothing to follow.'],
    ['second version', (p) => { p.versions.push(structuredClone(p.versions[0])); }, 'versions[1].key: only one version may go without a key. Add a short word such as the text it comes from.'],
  ];
  for (const [name, breakIt, expected] of cases) {
    const p = practice();
    breakIt(p);
    assert.deepEqual(check(p), [expected], name);
  }
});

test('a missing source and a broken file are reported where they are', (t) => {
  const { save, issues, dir } = folder(t);
  save('practices/sample', practice({ versions: [{ passage: { ...passage, source: 'src-smaple' }, phases: [{ do: 'in' }, { do: 'out' }] }] }));
  assert.deepEqual(issues(), ["versions[0].passage · sourceId: no such source: 'src-smaple'. Did you mean \"src-sample\"?"]);
  writeFileSync(path.join(dir, 'practices', 'sample.json'), '{');
  assert.match(issues().join(), /^JSON: /);
});

test('a guide in its old place is refused, not dropped', (t) => {
  const { dir, save, issues } = folder(t);
  save('practices/sample', practice());
  mkdirSync(path.join(dir, 'guides'));
  save('guides/tech-late', { techniqueId: 'tech-late', ...guide });
  assert.match(issues().join(), /^guide: a guide now lives in its practice file/);
});

test('a source that is already here under another name gets a hint', (t) => {
  const { dir, save } = folder(t);
  save('practices/sample', practice());
  const { record, review } = read(path.join(dir, 'sources/src-sample.json'));
  save('sources/src-again', { record: { ...record, id: 'src-again', url: 'https://example.org' }, review });
  assert.match(hints(load(dir), read('data/vocabulary.json')).join(), /src-again\.json: "src-sample" has the same address/);
});

test('new words pass, with a hint when one looks like a slip', (t) => {
  const { dir, save, issues } = folder(t);
  save('practices/sample', practice({ lineages: ['hatha', 'seidr'] }));
  assert.deepEqual(issues(), []);
  const said = hints(load(dir), read('data/vocabulary.json')).join('\n');
  assert.match(said, /"hatha" is new in lineages\. Did you mean "hatha-yoga"\?/);
  assert.match(said, /"seidr" is new in lineages\. If you mean it/);
});

test('same mechanics share a pattern, whoever wrote them first', (t) => {
  const { dir, save } = folder(t);
  save('practices/b-sample', practice());
  const before = load(dir).records.filter((r) => r.kind === 'patterns').map((r) => r.id);
  save('practices/a-sample', practice({ names: [{ text: 'Another', lang: 'en' }] }));
  assert.deepEqual(load(dir).records.filter((r) => r.kind === 'patterns').map((r) => r.id), before);
});

test('nothing goes out unread: draft, approve, edit, approve again', (t) => {
  const { dir, save, issues, publish } = folder(t);
  save('practices/sample', practice());
  assert.deepEqual(waitingForReview(load(dir).records), ['sample']);
  assert.equal(publish().prescriptions.length, 0, 'a draft does not block or join the export');
  assert.throws(() => approve(dir, 'sample', 'alice', '2026-01-02'), /someone else has to check it/);
  assert(approve(dir, 'sample', 'bob', '2026-01-02').includes('src-sample'), 'the new source is checked with it');
  assert.deepEqual(waitingForReview(load(dir).records), []);
  assert.equal(publish().prescriptions.length, 1);

  const { versions, ...rest } = practice();
  save('practices/sample', { versions, ...rest });
  assert.deepEqual(issues(), [], 'moving keys around is not an edit');

  const edited = practice();
  edited.versions[0].phases[1].count = 3;
  edited.guide.summary = 'Our own words need no second reader.';
  save('practices/sample', edited);
  assert.deepEqual(issues(), ['versions[0]: changed since bob reviewed it, so that review no longer counts. Another reader can check it and run: npm run review -- sample --as <name>']);
  assert.throws(publish);
  assert.deepEqual(toReview(load(dir), 'sample').map((r) => r.id), ['rx-sample'], 'only the changed part needs reading again');
  approve(dir, 'sample', 'carol', '2026-01-03');
  assert.deepEqual(issues(), []);

  edited.versions[0].key = 'renamed';
  save('practices/sample', edited);
  assert(issues().some((i) => /"rx-sample" was reviewed and is now gone\. Ids are permanent/.test(i)));
});

const newOrder = [{ do: 'in', via: 'mouth', sound: 'audible' }, { do: 'hold' }, { do: 'out', via: 'nose', sound: 'hum' }];

test('a reviewed practice cannot be renamed or deleted unnoticed', (t) => {
  const { dir, save, issues } = folder(t);
  save('practices/sample', practice());
  approve(dir, 'sample', 'bob', '2026-01-02');
  const gone = ['file name: data/practices/sample.json was reviewed and is now gone. The file name is a permanent id, so bring it back. If you mean to remove the practice, delete this file too.'];
  rmSync(path.join(dir, 'practices/sample.json'));
  assert.deepEqual(issues(), gone, 'deleted');
  save('practices/simple', practice());
  assert.deepEqual(issues(), gone, 'renamed');
  rmSync(path.join(dir, 'reviews/sample.json'));
  assert.deepEqual(issues(), [], 'a practice nobody has reviewed can go');
});

test('practices that share a new sequence are approved in any order', (t) => {
  const { dir, save, issues, publish } = folder(t);
  for (const name of ['a-sample', 'z-sample']) save(`practices/${name}`, practice({ names: [{ text: name, lang: 'en' }], versions: [{ passage, phases: newOrder }] }));
  approve(dir, 'z-sample', 'bob', '2026-01-02');
  assert.deepEqual(issues(), []);
  assert.deepEqual(waitingForReview(load(dir).records), ['a-sample']);
  assert.deepEqual(publish().prescriptions.map((r) => r.id), ['rx-z-sample']);
  assert.equal(publish().patterns.length, 1);
});

test('a sequence can be corrected after it was approved', (t) => {
  const { dir, save, issues, publish } = folder(t);
  save('practices/sample', practice({ versions: [{ passage, phases: newOrder }] }));
  approve(dir, 'sample', 'bob', '2026-01-02');
  save('practices/sample', practice({ versions: [{ passage, phases: [{ ...newOrder[0], via: 'nose' }, ...newOrder.slice(1)] }] }));
  assert.deepEqual(issues(), ['versions[0]: changed since bob reviewed it, so that review no longer counts. Another reader can check it and run: npm run review -- sample --as <name>']);
  assert.throws(publish);
  approve(dir, 'sample', 'carol', '2026-01-03');
  assert.deepEqual(issues(), []);
  assert.deepEqual(publish().patterns.map((r) => r.id), ['pat-in-nose-audible-hold-full-out-nose-hum']);
});

test('a passage written in another unreviewed practice is read along with the one that cites it', (t) => {
  const { dir, save, issues, publish } = folder(t);
  save('practices/a-sample', practice({ names: [{ text: 'First', lang: 'en' }] }));
  save('practices/b-sample', practice({ collectors: ['dan'], names: [{ text: 'Second', lang: 'en' }], versions: [{ passage: 'pass-a-sample', phases: newOrder }] }));
  assert.deepEqual(toReview(load(dir), 'b-sample').map((r) => r.id), ['rx-b-sample', 'tech-b-sample', 'pass-a-sample', 'src-sample']);
  assert.throws(() => approve(dir, 'b-sample', 'alice', '2026-01-02'), /someone else has to check it/, 'alice wrote the passage');
  assert.throws(() => approve(dir, 'b-sample', 'dan', '2026-01-02'), /someone else has to check it/);
  approve(dir, 'b-sample', 'bob', '2026-01-02');
  assert.deepEqual(issues(), []);
  assert.deepEqual(waitingForReview(load(dir).records), ['a-sample']);
  assert.deepEqual([publish().prescriptions, publish().passages].map(([r]) => r.id), ['rx-b-sample', 'pass-a-sample']);

  approve(dir, 'a-sample', 'carol', '2026-01-03');
  assert.deepEqual(issues(), []);
  assert.equal(publish().prescriptions.length, 2);
  assert.deepEqual(read(path.join(dir, 'reviews/a-sample.json')).stamps.map((s: { reviewer: string }) => s.reviewer), ['bob', 'carol'], 'both approvals are kept');
});

test('an unnamed edition gets a new id exactly when the content changes', (t) => {
  const { dir, save, publish } = folder(t);
  save('practices/sample', practice());
  approve(dir, 'sample', 'bob', '2026-01-02');
  const first = contentEdition(publish(), []);
  assert.match(first, /^catalog-[0-9a-f]{10}$/);
  assert.equal(contentEdition(publish(), []), first);
  assert.notEqual(contentEdition(publish(), ['guide']), first);
});
