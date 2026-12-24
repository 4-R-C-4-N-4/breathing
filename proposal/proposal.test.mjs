import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alike, core, hard, lacks, practices, problems, stagesProblems, steps, verbs } from './tools.mjs';

const text = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

test('the six practices hold together: known words, an essence some source backs, a guide that keeps it', () => {
  assert.equal(Object.keys(practices).length, 6);
  for (const [slug, p] of Object.entries(practices)) assert.deepEqual(problems(p), [], slug);
});

test('the hard cases fit the structure', () => {
  for (const [slug, h] of Object.entries(hard)) {
    assert.deepEqual([...stagesProblems(h.stages), ...stagesProblems(h.essence)], [], slug);
    assert.deepEqual(lacks(h.essence, h.stages), [], slug);
  }
});

test('an invented essence, a lost essence and an unknown word are refused', () => {
  const p = structuredClone(practices['golden-thread-breath']);
  p.essence[0].beats[0].push({ do: 'hum', on: 'bee' });
  assert.match(problems(p).join(), /no source backs this part.*bee/);
  const q = structuredClone(practices['golden-thread-breath']);
  q.guide.stages[0].beats[1].pop();
  assert.match(problems(q).join(), /the guide leaves out.*golden-thread/);
  const r = structuredClone(practices['golden-thread-breath']);
  r.versions[0].stages[0].beats[1][1].on = 'silver-thread';
  assert.match(problems(r).join(), /"silver-thread" is not in words\.json/);
  const s = structuredClone(practices['golden-thread-breath']);
  s.guide.stages[0].beats[0][0].do = 'inhale';
  assert.notEqual(problems(s).length, 0);
});

test('the same proportions count as the same, whatever the unit', () => {
  const box = practices['box-breathing'];
  assert.deepEqual(box.versions.map((v) => lacks(box.essence, v.stages)), [[], []]);
  const uneven = structuredClone(box.versions[1].stages);
  uneven[0].beats[1][0].seconds = 2;
  assert.deepEqual(lacks(box.essence, uneven), ['its proportions']);
});

test('the prayer is nearer to a Sufi dhikr than to running, though all three breathe in and out', () => {
  const by = (h) => core(h.essence), one = () => 1;
  const prayer = by(practices['hesychast-jesus-prayer-breath']);
  assert(alike(prayer, by(hard['sufi-pas-i-anfas']), one).score > 2 * alike(prayer, by(hard['32-rhythmic-running']), one).score);
});

test('steps are written from the data', () => {
  assert.equal(steps(practices['golden-thread-breath'].guide.stages)[0], 'Kneel, close your eyes and relax your face.');
});

test('the schema knows exactly the verbs in verbs.json, and the page shows the real files', () => {
  const { $defs } = JSON.parse(text('./practice.schema.json'));
  for (const [track, vs] of Object.entries(verbs)) assert.deepEqual($defs[track].properties.do.enum, Object.keys(vs), track);
  const page = text('./README.md');
  for (const [, slug, json] of page.matchAll(/practices\/([a-z-]+)\.json\)[\s\S]*?```json\n([\s\S]*?)```/g)) assert.deepEqual(JSON.parse(json), practices[slug].essence, slug);
});
