import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  validateBundle,
  ValidationFailure,
  readAuthoredRecords,
  checkAuthoredRecords,
  toCatalogBundle,
  revisionOf,
} from '../tools/validate.js';
import { buildPortableEdition } from '../tools/export.js';

type TestBundle = {
  formatVersion: string;
  edition: string;
  mode: string;
  sources: Record<string, unknown>[];
  passages: Record<string, unknown>[];
  techniques: Record<string, unknown>[];
  patterns: Record<string, unknown>[];
  prescriptions: Record<string, unknown>[];
  findings: Record<string, unknown>[];
};

test('rejects repeated mechanics, invalid phase counts and missing primary labels',()=>{
 const b=fullValidBundle();
 b.patterns.push(pattern('pat-y'));
 assert.throws(()=>validateBundle(b),ValidationFailure);
 b.patterns.pop();
 b.prescriptions[0].timing={kind:'ratio',values:[1,1],passageIds:['pass-x','pass-x']};
 assert.throws(()=>validateBundle(b),ValidationFailure);
 b.prescriptions[0].timing={kind:'unspecified'};
 b.techniques[0].names=[{role:'alias',lang:'en',text:'A',passageId:'pass-x'}];
 assert.throws(()=>validateBundle(b),ValidationFailure);
});

function emptyBundle(overrides: Partial<TestBundle> = {}): TestBundle {
  return {
    formatVersion: '0.3',
    edition: 'test-edition',
    mode: 'catalog',
    sources: [],
    passages: [],
    techniques: [],
    patterns: [],
    prescriptions: [],
    findings: [],
    ...overrides,
  };
}

const source = (id: string) => ({
  id,
  kind: 'text',
  title: 'A title',
  creators: ['Someone'],
  edition: 'First',
  language: 'en',
  url: 'https://example.org/x',
  accessed: '2026-01-01',
  rights: 'Test only',
});

const passage = (id: string, sourceId: string) => ({
  id,
  sourceId,
  locator: 'p. 1',
  summary: 'Says something.',
});

const pattern = (id: string) => ({
  id,
  phases: [{ action: 'inhale', route: 'unspecified', sound: 'unspecified' }],
});

const technique = (id: string, passageId: string) => ({
  id,
  names: [{ text: 'Name', lang: 'en', role: 'preferred', passageId }],
  lineages: [],
  settings: [],
});

const prescription = (id: string, techniqueId: string, patternId: string, passageId: string) => ({
  id,
  techniqueId,
  patternId,
  passageId,
  timing: { kind: 'unspecified' },
  session: { duration: null, repetitions: null },
  notes: 'n',
});

function fullValidBundle() {
  return emptyBundle({
    sources: [source('src-x')],
    passages: [passage('pass-x', 'src-x')],
    patterns: [pattern('pat-x')],
    techniques: [technique('tech-x', 'pass-x')],
    prescriptions: [prescription('rx-x', 'tech-x', 'pat-x', 'pass-x')],
  });
}

test('validateBundle: accepts a minimal well-formed bundle', () => {
  assert.doesNotThrow(() => validateBundle(fullValidBundle()));
});

test('validateBundle: rejects unsupported formatVersion', () => {
  const bundle = fullValidBundle();
  (bundle as { formatVersion: string }).formatVersion = '9.9';
  assert.throws(() => validateBundle(bundle), ValidationFailure);
});

test('validateBundle: rejects a dangling passageId reference', () => {
  const bundle = fullValidBundle();
  (bundle.prescriptions[0] as { passageId: string }).passageId = 'pass-missing';
  assert.throws(() => validateBundle(bundle), ValidationFailure);
});

test('validateBundle: rejects a wrong-kind reference (sourceId points to a passage)', () => {
  const bundle = fullValidBundle();
  (bundle.passages[0] as { sourceId: string }).sourceId = 'pass-x';
  assert.throws(() => validateBundle(bundle), ValidationFailure);
});

test('validateBundle: rejects duplicate IDs across different record kinds', () => {
  const bundle = fullValidBundle();
  (bundle.patterns[0] as { id: string }).id = 'src-x';
  assert.throws(() => validateBundle(bundle), ValidationFailure);
});

test('validateBundle: null patternId requires a non-empty unmappedReason', () => {
  const bundle = fullValidBundle();
  const rx = bundle.prescriptions[0] as Record<string, unknown>;
  rx.patternId = null;
  assert.throws(() => validateBundle(bundle), ValidationFailure);
  rx.unmappedReason = 'Cannot represent faithfully';
  assert.doesNotThrow(() => validateBundle(bundle));
});

test('validateBundle: timing values and passageIds must align one-to-one', () => {
  const bundle = fullValidBundle();
  const rx = bundle.prescriptions[0] as Record<string, unknown>;
  rx.timing = { kind: 'ratio', values: [1, 1, 1], passageIds: ['pass-x', 'pass-x'] };
  assert.throws(() => validateBundle(bundle), ValidationFailure);
});

test('validateBundle: a scoped name pointing to another technique is rejected', () => {
  const bundle = fullValidBundle();
  bundle.techniques.push(technique('tech-other', 'pass-x'));
  bundle.prescriptions.push(prescription('rx-other', 'tech-other', 'pat-x', 'pass-x'));
  (bundle.techniques[0] as Record<string, unknown>).names = [
    { text: 'Name', lang: 'en', role: 'preferred', passageId: 'pass-x' },
    // tech-x's name scoped to rx-other, which belongs to tech-other, not tech-x
    { text: 'Scoped', lang: 'en', role: 'alias', editorialReason: 'test', prescriptionId: 'rx-other' },
  ];
  assert.throws(() => validateBundle(bundle), ValidationFailure);
});

test('toCatalogBundle + readAuthoredRecords: round-trips authoring wrappers', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'sources'));
    const record = source('src-y');
    writeFileSync(
      path.join(dir, 'sources', 'src-y.json'),
      JSON.stringify({ record, review: { status: 'draft', collector: 'alice' } })
    );
    const records = readAuthoredRecords(dir);
    assert.equal(records.length, 1);
    assert.equal(records[0].id, 'src-y');
    assert.equal(records[0].kind, 'sources');
    const bundle = toCatalogBundle(records);
    assert.equal(bundle.sources.length, 1);
    assert.equal(bundle.mode, 'catalog');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkAuthoredRecords: rejects reserved fixture IDs', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'patterns'));
    writeFileSync(
      path.join(dir, 'patterns', 'pat-four.json'),
      JSON.stringify({ record: pattern('pat-four'), review: { status: 'draft', collector: 'alice' } })
    );
    const issues = checkAuthoredRecords(readAuthoredRecords(dir));
    assert.ok(issues.some((i) => /reserved/.test(i.reason)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkAuthoredRecords: filename must match record.id', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'patterns'));
    writeFileSync(
      path.join(dir, 'patterns', 'pat-mismatch.json'),
      JSON.stringify({ record: pattern('pat-other'), review: { status: 'draft', collector: 'alice' } })
    );
    const issues = checkAuthoredRecords(readAuthoredRecords(dir));
    assert.ok(issues.some((i) => /does not match/.test(i.reason)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkAuthoredRecords: reviewed record requires a correct sha256 revision', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'patterns'));
    const record = pattern('pat-rev');
    writeFileSync(
      path.join(dir, 'patterns', 'pat-rev.json'),
      JSON.stringify({
        record,
        review: {
          status: 'reviewed',
          collector: 'alice',
          reviewer: 'bob',
          date: '2026-01-01',
          revision: 'deadbeef',
        },
      })
    );
    let issues = checkAuthoredRecords(readAuthoredRecords(dir));
    assert.ok(issues.some((i) => /revision/.test(i.field)));

    writeFileSync(
      path.join(dir, 'patterns', 'pat-rev.json'),
      JSON.stringify({
        record,
        review: {
          status: 'reviewed',
          collector: 'alice',
          reviewer: 'bob',
          date: '2026-01-01',
          revision: revisionOf(record),
        },
      })
    );
    issues = checkAuthoredRecords(readAuthoredRecords(dir));
    assert.equal(issues.filter((i) => /revision/.test(i.field)).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkAuthoredRecords: collector cannot review their own extraction', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'patterns'));
    const record = pattern('pat-self');
    writeFileSync(
      path.join(dir, 'patterns', 'pat-self.json'),
      JSON.stringify({
        record,
        review: {
          status: 'reviewed',
          collector: 'alice',
          reviewer: 'alice',
          date: '2026-01-01',
          revision: revisionOf(record),
        },
      })
    );
    const issues = checkAuthoredRecords(readAuthoredRecords(dir));
    assert.ok(issues.some((i) => /own extraction/.test(i.reason)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checkAuthoredRecords: reviewed record may not depend on a draft record', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'sources'));
    mkdirSync(path.join(dir, 'passages'));
    const src = source('src-draft');
    writeFileSync(
      path.join(dir, 'sources', 'src-draft.json'),
      JSON.stringify({ record: src, review: { status: 'draft', collector: 'alice' } })
    );
    const pass = passage('pass-reviewed', 'src-draft');
    writeFileSync(
      path.join(dir, 'passages', 'pass-reviewed.json'),
      JSON.stringify({
        record: pass,
        review: {
          status: 'reviewed',
          collector: 'alice',
          reviewer: 'bob',
          date: '2026-01-01',
          revision: revisionOf(pass),
        },
      })
    );
    const issues = checkAuthoredRecords(readAuthoredRecords(dir));
    assert.ok(issues.some((i) => /depends on draft/.test(i.reason)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function writeRecord(
  dir: string,
  kind: string,
  id: string,
  record: Record<string, unknown>,
  reviewed: boolean,
  reviewer = 'bob'
) {
  mkdirSync(path.join(dir, kind), { recursive: true });
  const review = reviewed
    ? {
        status: 'reviewed',
        collector: 'alice',
        reviewer,
        date: '2026-01-01',
        revision: revisionOf(record),
      }
    : { status: 'draft', collector: 'alice' };
  writeFileSync(path.join(dir, kind, `${id}.json`), JSON.stringify({ record, review }));
}

test('buildPortableEdition: exports only reviewed, reachable records; strips review metadata', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    writeRecord(dir, 'sources', 'src-e', source('src-e'), true);
    writeRecord(dir, 'passages', 'pass-e', passage('pass-e', 'src-e'), true);
    writeRecord(dir, 'patterns', 'pat-e', pattern('pat-e'), true);
    writeRecord(dir, 'techniques', 'tech-e', technique('tech-e', 'pass-e'), true);
    writeRecord(dir, 'prescriptions', 'rx-e', prescription('rx-e', 'tech-e', 'pat-e', 'pass-e'), true);
    // an orphan draft source that must not leak into the export
    writeRecord(dir, 'sources', 'src-orphan', source('src-orphan'), false);

    const records = readAuthoredRecords(dir);
    const bundle = buildPortableEdition(records, 'pilot-1');
    assert.equal(bundle.edition, 'pilot-1');
    assert.deepEqual(
      bundle.sources.map((s) => (s as { id: string }).id),
      ['src-e']
    );
    assert.equal((bundle.prescriptions[0] as Record<string, unknown>).review, undefined);
    assert.doesNotThrow(() => validateBundle(bundle));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildPortableEdition: rejects a reviewed prescription depending on a draft technique', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    writeRecord(dir, 'sources', 'src-f', source('src-f'), true);
    writeRecord(dir, 'passages', 'pass-f', passage('pass-f', 'src-f'), true);
    writeRecord(dir, 'patterns', 'pat-f', pattern('pat-f'), true);
    writeRecord(dir, 'techniques', 'tech-f', technique('tech-f', 'pass-f'), false); // draft!
    writeRecord(dir, 'prescriptions', 'rx-f', prescription('rx-f', 'tech-f', 'pat-f', 'pass-f'), true);

    assert.throws(() => buildPortableEdition(readAuthoredRecords(dir), 'pilot-1'), ValidationFailure);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildPortableEdition: deterministic bytes for identical input and edition', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    writeRecord(dir, 'sources', 'src-g', source('src-g'), true);
    writeRecord(dir, 'passages', 'pass-g', passage('pass-g', 'src-g'), true);
    writeRecord(dir, 'patterns', 'pat-g', pattern('pat-g'), true);
    writeRecord(dir, 'techniques', 'tech-g', technique('tech-g', 'pass-g'), true);
    writeRecord(dir, 'prescriptions', 'rx-g', prescription('rx-g', 'tech-g', 'pat-g', 'pass-g'), true);

    const records = readAuthoredRecords(dir);
    const a = JSON.stringify(buildPortableEdition(records, 'pilot-1'));
    const b = JSON.stringify(buildPortableEdition(readAuthoredRecords(dir), 'pilot-1'));
    assert.equal(a, b);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildPortableEdition: refuses when the authoring set itself is invalid', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    mkdirSync(path.join(dir, 'patterns'));
    writeFileSync(
      path.join(dir, 'patterns', 'pat-h.json'),
      JSON.stringify({ record: pattern('pat-h'), review: { status: 'draft' } }) // missing collector
    );
    assert.throws(() => buildPortableEdition(readAuthoredRecords(dir), 'pilot-1'), ValidationFailure);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const example = () => JSON.parse(readFileSync('fixtures/0.3/example.json', 'utf8'));

test('0.3: the example passes, and 0.1 and 0.2 bundles migrate by version number alone', () => {
  assert.doesNotThrow(() => validateBundle(example()));
  for (const version of ['0.1', '0.2']) {
    const old = JSON.parse(readFileSync(`fixtures/${version}/example.json`, 'utf8'));
    assert.throws(() => validateBundle(old), ValidationFailure);
    assert.doesNotThrow(() => validateBundle({ ...old, formatVersion: '0.3' }));
  }
});

test('stages, partial drawings, ratios and observed breath are checked', () => {
  const broken: Record<string, (rx: (id: string) => any) => void> = {
    'stage points nowhere': (rx) => { rx('rx-rounds').stages[0].patternId = 'pat-missing'; },
    'stage timing length': (rx) => { rx('rx-rounds').stages[1].timing.values = [1, 2]; },
    'stages plus patternId': (rx) => { rx('rx-rounds').patternId = 'pat-flow'; },
    'stages plus unmappedReason': (rx) => { rx('rx-rounds').unmappedReason = 'x'; },
    'omission cites nothing real': (rx) => { rx('rx-rounds').omissions[0].passageId = 'pass-missing'; },
    'omission without a drawing': (rx) => { rx('rx-blank').omissions = rx('rx-rounds').omissions; },
    'ratio length': (rx) => { rx('rx-a').timing.ratio.values = [1, 1]; },
    'details for another number of phases': (rx) => { rx('rx-steps').phaseDetails.pop(); },
    'per-phase timing for another number of phases': (rx) => { rx('rx-steps').timing.phases.pop(); },
    'a range that runs backwards': (rx) => { rx('rx-steps').session.duration.max = 1; },
    'observed but timed': (rx) => { rx('rx-watch').timing = { kind: 'ratio', values: [1, 1], passageIds: ['pass-b', 'pass-b'] }; },
  };
  for (const [name, breakIt] of Object.entries(broken)) {
    const b = example();
    breakIt((id) => b.prescriptions.find((r: any) => r.id === id));
    assert.throws(() => validateBundle(b), ValidationFailure, name);
  }
});

test('a draft pattern inside a stage blocks the export', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bdf-'));
  try {
    const rx: any = { ...prescription('rx-s', 'tech-s', 'x', 'pass-s'), patternId: null,
      stages: ['pat-s', 'pat-t'].map((patternId) => ({ patternId, timing: { kind: 'unspecified' }, repetitions: null })) };
    const second = { id: 'pat-t', phases: [{ action: 'exhale', route: 'unspecified', sound: 'unspecified' }] };
    writeRecord(dir, 'sources', 'src-s', source('src-s'), true);
    writeRecord(dir, 'passages', 'pass-s', passage('pass-s', 'src-s'), true);
    writeRecord(dir, 'techniques', 'tech-s', technique('tech-s', 'pass-s'), true);
    writeRecord(dir, 'patterns', 'pat-s', pattern('pat-s'), true);
    writeRecord(dir, 'patterns', 'pat-t', second, false);
    writeRecord(dir, 'prescriptions', 'rx-s', rx, true);
    assert.throws(() => buildPortableEdition(readAuthoredRecords(dir), 'e'), /depends on draft/);
    writeRecord(dir, 'patterns', 'pat-t', second, true);
    assert.equal(buildPortableEdition(readAuthoredRecords(dir), 'e').patterns.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
