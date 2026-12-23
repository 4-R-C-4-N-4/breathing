// Pure data helpers for the Breathmark reader. No DOM, no network.
// Operates only on an already-validated portable bundle (see format/0.1).

export function gcd(a, b) {
  a = Math.abs(a); b = Math.abs(b);
  while (b) { [a, b] = [b, a % b]; }
  return a || 1;
}

export function gcdAll(values) {
  return values.reduce((acc, v) => gcd(acc, v), values[0] ?? 1);
}

/** Fold diacritics and case for lookup only; never used for display. */
export function foldName(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function indexBundle(bundle) {
  const byId = (arr) => new Map(arr.map((r) => [r.id, r]));
  return {
    bundle,
    sources: byId(bundle.sources),
    passages: byId(bundle.passages),
    techniques: byId(bundle.techniques),
    patterns: byId(bundle.patterns),
    prescriptions: byId(bundle.prescriptions),
    findings: byId(bundle.findings),
  };
}

/** Ordered tuples of (action, route, sound) identify a pattern's mechanics. */
export function patternKey(pattern) {
  return pattern.phases.map((p) => `${p.action}|${p.route}|${p.sound}`).join('>');
}

/**
 * rhythmKey: ordered actions + values divided by their gcd.
 * Only defined for fixed-ms or ratio timing; otherwise null (unknown never matches unknown).
 */
export function rhythmKey(prescription) {
  const timing = prescription.timing;
  if (!timing || (timing.kind !== 'ratio' && timing.kind !== 'fixed-ms')) return null;
  if (!timing.values || timing.values.length === 0) return null;
  const divisor = gcdAll(timing.values);
  const reduced = timing.values.map((v) => v / divisor);
  return reduced.join(':');
}

// Ratios alone cannot establish a match across different ordered actions.
export function sameRhythm(a, b, patterns) {
  const ka = rhythmKey(a);
  const left=patterns.get(a.patternId), right=patterns.get(b.patternId);
  return Boolean(left && right && ka && ka===rhythmKey(b) &&
    left.phases.every((p,i)=>p.action===right.phases[i]?.action));
}

export function samePace(a, b, patterns) {
  return a.timing.kind==='fixed-ms' && b.timing.kind==='fixed-ms' &&
    sameRhythm(a,b,patterns) && a.timing.values.every((v,i)=>v===b.timing.values[i]);
}

export function timingSummary(timing) {
  if (!timing) return 'Unspecified timing.';
  if (timing.kind === 'unspecified') return 'Timing not specified in the source.';
  if (timing.kind === 'ratio') return `Ratio ${timing.values.join(':')} (relative parts, not seconds).`;
  if (timing.kind === 'fixed-ms') {
    return `Fixed timing: ${timing.values.map((v) => `${v / 1000}s`).join(' · ')}.`;
  }
  if (timing.kind === 'variable') return `Variable: ${timing.rule}`;
  return 'Unspecified timing.';
}

const PHASE_WORD = {
  inhale: 'Inhale',
  exhale: 'Exhale',
  'hold-after-inhale': 'Hold (after inhale)',
  'hold-after-exhale': 'Hold (after exhale)',
};

export function phaseWord(action) {
  return PHASE_WORD[action] || action;
}

const ROUTE_WORD = {
  nose: 'through the nose',
  'left-nostril': 'through the left nostril',
  'right-nostril': 'through the right nostril',
  mouth: 'through the mouth',
  unspecified: 'route unspecified',
};

export function routeWord(route) {
  return ROUTE_WORD[route] || route;
}

const SOUND_WORD = {
  hum: 'humming',
  audible: 'audible',
  silent: 'silent',
  unspecified: 'sound unspecified',
};

export function soundWord(sound) {
  return SOUND_WORD[sound] || sound;
}

/** All lookup-able name entries across techniques, each carrying its own context. */
export function searchEntries(idx) {
  const entries = [];
  for (const technique of idx.bundle.techniques) {
    for (const name of technique.names) {
      entries.push({
        text: name.text,
        folded: foldName(name.text),
        lang: name.lang,
        role: name.role,
        techniqueId: technique.id,
        prescriptionId: name.prescriptionId || null,
        passageId: name.passageId || null,
      });
    }
  }
  return entries;
}

/** Group a technique's prescriptions by the passage that attests them. */
export function prescriptionsByPassage(idx, technique) {
  const groups = new Map();
  for (const rx of idx.bundle.prescriptions) {
    if (rx.techniqueId !== technique.id) continue;
    const list = groups.get(rx.passageId) || [];
    list.push(rx);
    groups.set(rx.passageId, list);
  }
  return groups;
}

/** Every name attached to a pattern through a prescription, with its technique context. */
export function namesForPattern(idx, patternId) {
  const results = [];
  for (const rx of idx.bundle.prescriptions) {
    if (rx.patternId !== patternId) continue;
    const technique = idx.techniques.get(rx.techniqueId);
    if (!technique) continue;
    const scopedName = technique.names.find((n) => n.prescriptionId === rx.id);
    const preferredName = technique.names.find((n) => n.role === 'preferred') || technique.names[0];
    results.push({
      prescription: rx,
      technique,
      displayName: scopedName || preferredName,
    });
  }
  return results;
}
