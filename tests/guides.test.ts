import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSession, endOpenHold, stateAt } from '../apps/web/src/lib/player-core.mjs';
import { GOALS, figureOfGuide, layoutFigure } from '../apps/web/src/lib/model.mjs';
import { load } from '../tools/lib/load.js';
import { guidesFor } from '../tools/lib/practice.js';

const { practices } = load('data');
const { guides } = guidesFor(practices, new Set(practices.map((p) => `tech-${p.slug}`)));

test('every guide runs from start to finish', () => {
  assert(guides.length > 0);
  for (const g of guides) {
    for (const pace of [0.7, 1, 1.5]) {
      const s = buildSession(g, { pace });
      assert(s.steps.every((p) => p.from >= 0 && p.from <= 1 && p.to >= 0 && p.to <= 1), g.techniqueId);
      assert(stateAt(s, s.total).done && !stateAt(s, s.total - 0.01).done, g.techniqueId);
    }
  }
});

test('the home page has a shelf for every purpose a guide can name', () => {
  const schema = JSON.parse(readFileSync('format/0.3/practice.schema.json', 'utf8'));
  assert.deepEqual(GOALS.map((g) => g.id), schema.$defs.guide.properties.for.items.enum);
});

test('a rest before a breath in is drawn low, so a table of holds keeps its shape', () => {
  const phases = [{ do: 'rest', seconds: 9 }, { do: 'in', seconds: 2 }, { do: 'hold', seconds: 9 }];
  const { segments } = layoutFigure(figureOfGuide({ stages: [{ phases }, { phases }] }), 60, 10);
  assert.deepEqual(segments.map((s: { y2: number }) => s.y2), [10, 0, 0, 10, 0, 0]);
});

test('a breath taken in sips fills the lungs once', () => {
  const phases = ['in', 'hold', 'in', 'hold', 'in', 'out'].map((d) => ({ do: d, seconds: 2 }));
  const levels = buildSession({ minutes: 1, stages: [{ phases }] }).steps.slice(0, 6).map((s) => Number(s.to.toFixed(2)));
  assert.deepEqual(levels, [0.33, 0.33, 0.67, 0.67, 1, 0]);
  const hold = { phases: [{ do: 'in', seconds: 2 }, { do: 'hold', seconds: 9 }] };
  const apart = buildSession({ rounds: 1, stages: [hold, { phases: [{ do: 'in', seconds: 2 }, { do: 'out', seconds: 2 }] }] }).steps;
  assert.equal(apart[1].to, 1, 'a hold that ends its own stage is a full one');
});

test('sessions run whole cycles, share a double inhale and count repeats', () => {
  const by = (id: string) => guides.find((g) => g.techniqueId === id);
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
