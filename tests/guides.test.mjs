import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { loadGuides } from '../tools/guides.mjs';
import { buildSession, endOpenHold, stateAt } from '../apps/web/src/lib/player-core.mjs';
const { guides } = loadGuides();
const READING_ONLY = ['tech-hyp-plavini']; // the verse gives a result, not something to follow

test('every technique can be practised', () => {
  const ids = readdirSync('data/techniques').map((f) => f.replace('.json', ''));
  assert.deepEqual([...guides.map((g) => g.techniqueId), ...READING_ONLY].sort(), ids.sort());
  for (const g of guides) {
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

test('an open hold waits for a tap, then the session continues from there', () => {
  const g = { rounds: 2, stages: [{ phases: [{ do: 'in', seconds: 4 }, { do: 'hold', seconds: 30, open: true }, { do: 'out', seconds: 6 }] }] };
  const s = buildSession(g, { pace: 1.5 });
  assert.equal(s.steps[1].seconds, 30, 'pace never stretches an open hold');
  assert.equal(stateAt(s, 6 + 100, 1).step.do, 'hold', 'still holding past the suggested time');
  assert.equal(stateAt(s, 6 + 100, 1).held, 100);
  endOpenHold(s, 1, 106);
  assert.equal(stateAt(s, 106.1).step.do, 'out');
  assert.equal(s.total, 2 * (6 + 30 + 9) + 70);
});
