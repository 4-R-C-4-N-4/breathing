import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildSession, stateAt } from '../apps/web/src/lib/player-core.mjs';
const { guides } = JSON.parse(readFileSync('data/guides.json'));
const READING_ONLY = ['tech-hyp-plavini']; // the verse gives a result, not something to follow

test('every technique can be practised', () => {
  const ids = readdirSync('data/techniques').map((f) => f.replace('.json', ''));
  assert.deepEqual([...guides.map((g) => g.techniqueId), ...READING_ONLY].sort(), ids.sort());
  for (const g of guides) {
    assert(g.summary && g.steps.length >= 2 && g.for.length && (g.minutes || g.rounds), g.techniqueId);
    assert(g.for.every((x) => ['calm', 'focus', 'energy', 'sleep', 'meditation'].includes(x)), g.techniqueId);
    for (const s of g.stages) for (const p of s.phases) assert(['in', 'out', 'hold', 'rest'].includes(p.do) && p.seconds > 0, g.techniqueId);
    for (const pace of [0.7, 1, 1.5]) {
      const s = buildSession(g, { pace });
      assert(s.steps.every((p) => p.from >= 0 && p.from <= 1 && p.to >= 0 && p.to <= 1), g.techniqueId);
      assert(stateAt(s, s.total).done && !stateAt(s, s.total - 0.01).done, g.techniqueId);
    }
  }
});

test('sessions run whole cycles, share a double inhale and count repeats', () => {
  const by = (id) => guides.find((g) => g.techniqueId === id);
  const box = buildSession(by('tech-box-breathing'), { minutes: 5 });
  assert.equal(box.rounds, 19); assert.equal(box.total, 304);
  assert.equal(stateAt(box, 5).step.do, 'hold'); assert.equal(stateAt(box, 4).left, 4);
  const sigh = buildSession(by('tech-cyclic-sighing')).steps;
  assert(sigh[0].to < 1 && sigh[1].from === sigh[0].to && Math.abs(sigh[1].to - 1) < 1e-9);
  const hv = buildSession(by('tech-cyclic-hyperventilation'));
  assert.equal(hv.rounds, 3); assert.equal(hv.steps[58].breath, 30); assert.equal(hv.steps.filter((s) => s.do === 'hold').length, 3);
});
