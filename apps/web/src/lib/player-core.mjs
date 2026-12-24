// Pure session engine: no DOM, clock or audio. Any client can run a guide with this.

/** Lung level (0 empty, 1 full) at both ends of each phase. Neighbouring in or out phases share the change, also with a hold between them in the same stage. */
function withLevels(phases, startLevel) {
  let level = startLevel;
  return phases.map((p, i) => {
    let to = level;
    if (p.do === 'in' || p.do === 'out') {
      const target = p.do === 'in' ? 1 : 0;
      let left = 0, own = p.seconds;
      for (let j = i, held = false; phases[j] && !(held && phases[j].stage !== p.stage); j += 1) {
        if (phases[j].do === p.do) left += phases[j].seconds;
        else if (phases[j].do === 'hold') held = true;
        else break;
      }
      to = level + (target - level) * (own / left);
    }
    if (p.do === 'rest') to = 0.35;
    const step = { ...p, from: level, to };
    level = to;
    return step;
  });
}

/** One full pass through every stage. */
export function expandCycle(guide) {
  return guide.stages.flatMap((stage, s) => Array.from({ length: stage.repeat ?? 1 }, (_, n) =>
    stage.phases.map((p, i) => ({ ...p, stage: s, ...(stage.repeat > 1 && { breath: n + 1, of: stage.repeat }), start: i === 0 }))).flat());
}

/**
 * Whole session. `pace` stretches time: 1.25 is slower. Time-based sessions always end on a complete cycle.
 */
export function buildSession(guide, { minutes = guide.minutes, rounds = guide.rounds, pace = 1 } = {}) {
  const cycle = expandCycle(guide);
  const stretch = (p) => p.seconds * (p.open ? 1 : pace);
  const cycleSeconds = cycle.reduce((a, p) => a + stretch(p), 0);
  const times = guide.rounds ? rounds : Math.max(1, Math.round((minutes * 60) / cycleSeconds));
  const first = cycle[0].do === 'out' ? 1 : 0;
  const flat = Array.from({ length: times }, (_, r) => cycle.map((p) => ({ ...p, round: r + 1 }))).flat();
  let at = 0;
  const steps = withLevels(flat, first).map((p) => {
    const step = { ...p, seconds: stretch(p), at };
    at += step.seconds;
    return step;
  });
  return { steps, total: at, rounds: times };
}

/** The person let go of an open-ended hold at `t`: shift everything after it. */
export function endOpenHold(session, index, t) {
  const step = session.steps[index];
  const shift = t - (step.at + step.seconds);
  step.seconds += shift;
  for (const later of session.steps.slice(index + 1)) later.at += shift;
  session.total += shift;
}

/**
 * What to show at `t` seconds. Computed from elapsed time, so a late frame never drifts.
 * `openAt` is the index of an open hold in progress; it lasts until endOpenHold is called.
 */
export function stateAt(session, t, openAt = -1) {
  if (openAt >= 0) {
    const step = session.steps[openAt];
    const held = t - step.at;
    return { done: false, index: openAt, step, next: session.steps[openAt + 1] ?? null, held,
      progress: Math.min(1, held / step.seconds), left: 0, level: step.to, remaining: session.total - Math.min(t, step.at + step.seconds) };
  }
  if (t >= session.total) return { done: true, index: session.steps.length, level: 0, remaining: 0 };
  let lo = 0, hi = session.steps.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (session.steps[mid].at <= t) lo = mid; else hi = mid - 1;
  }
  const step = session.steps[lo];
  const progress = Math.min(1, Math.max(0, (t - step.at) / step.seconds));
  const eased = 0.5 - Math.cos(progress * Math.PI) / 2;
  return { done: false, index: lo, step, next: session.steps[lo + 1] ?? null, progress,
    left: Math.max(1, Math.ceil(step.seconds - (t - step.at) - 1e-6)), level: step.from + (step.to - step.from) * eased, remaining: session.total - t };
}

export const WORD = { in: 'Breathe in', out: 'Breathe out', hold: 'Hold', rest: 'Rest' };
