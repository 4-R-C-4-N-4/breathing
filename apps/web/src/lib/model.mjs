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

// ---------------------------------------------------------------------------
// Browsing labels. Everything below is derived from recorded fields, so a new
// record is organised without a UI change. Unknown slugs fall back to words.

const FAMILIES = [
  { id: 'clinical', label: 'Clinical studies', slugs: ['clinical'] },
  { id: 'hatha', label: 'Haṭha & classical yoga', slugs: ['hatha-yoga', 'yoga-darshana'] },
  { id: 'buddhist', label: 'Buddhist', slugs: ['tibetan-buddhist', 'theravada-buddhist', 'zen-buddhist', 'buddhist'] },
  { id: 'taoist', label: 'Taoist', slugs: ['taoist'] },
  { id: 'christian', label: 'Eastern Christian', slugs: ['eastern-christian', 'hesychasm'] },
  { id: 'sufi', label: 'Sufi', slugs: ['sufi'] },
  { id: 'occult', label: 'Western occult', slugs: ['western-occult', 'thelema', 'golden-dawn'] },
  { id: 'modern', label: 'Modern yoga & New Thought', slugs: ['new-thought', 'modern-yoga'] },
];

const SHAPES = [
  { id: 'flow', label: 'No hold described' },
  { id: 'full', label: 'Hold after inhale' },
  { id: 'empty', label: 'Hold after exhale' },
  { id: 'both', label: 'Holds on both sides' },
  { id: 'unmapped', label: 'Not mapped' },
];

const FACETS = [
  { id: 'tradition', label: 'Tradition', options: FAMILIES },
  { id: 'shape', label: 'Breath shape', options: SHAPES },
  { id: 'route', label: 'Airway', options: [
    { id: 'one-nostril', label: 'One nostril at a time' },
    { id: 'nose', label: 'Nose' },
    { id: 'mouth', label: 'Mouth' },
  ] },
  { id: 'sound', label: 'Sound', options: [
    { id: 'hum', label: 'Humming' },
    { id: 'audible', label: 'Audible breath' },
  ] },
  { id: 'timing', label: 'Timing in the source', options: [
    { id: 'counted', label: 'Counted' },
    { id: 'rule', label: 'Described by a rule' },
    { id: 'none', label: 'Not given' },
  ] },
  { id: 'evidence', label: 'Research', options: [
    { id: 'finding', label: 'Has a study result' },
  ] },
];

export function slugLabel(slug) {
  const words = slug.replaceAll('-', ' ');
  return words[0].toUpperCase() + words.slice(1);
}

/** One home family per technique: a studied protocol is clinical, whatever inspired it. */
export function familyOf(technique) {
  const slugs = [...technique.settings.filter((s) => s === 'clinical'), ...technique.lineages, ...technique.settings];
  for (const slug of slugs) {
    const family = FAMILIES.find((f) => f.slugs.includes(slug));
    if (family) return family.id;
  }
  return slugs[0] ?? 'other';
}

export function shapeOf(pattern) {
  if (!pattern) return 'unmapped';
  const has = (action) => pattern.phases.some((p) => p.action === action);
  if (has('hold-after-inhale') && has('hold-after-exhale')) return 'both';
  if (has('hold-after-inhale')) return 'full';
  if (has('hold-after-exhale')) return 'empty';
  return 'flow';
}

/** Facet values for a technique: the union over all of its recorded versions. */
export function facetsOf(idx, technique) {
  const versions = idx.bundle.prescriptions.filter((r) => r.techniqueId === technique.id);
  const patterns = versions.map((r) => idx.patterns.get(r.patternId));
  const phases = patterns.flatMap((p) => p?.phases ?? []);
  const uniq = (values) => [...new Set(values.filter(Boolean))];
  return {
    tradition: [familyOf(technique)],
    shape: uniq(patterns.map(shapeOf)),
    route: uniq(phases.map((p) => (p.route.endsWith('-nostril') ? 'one-nostril' : p.route === 'unspecified' ? null : p.route))),
    sound: uniq(phases.map((p) => (['hum', 'audible'].includes(p.sound) ? p.sound : null))),
    timing: uniq(versions.map((r) => ({ ratio: 'counted', 'fixed-ms': 'counted', variable: 'rule' })[r.timing.kind] ?? 'none')),
    evidence: versions.some((r) => idx.bundle.findings.some((f) => f.prescriptionId === r.id)) ? ['finding'] : [],
  };
}

/** Facets with counts. Options nothing uses are dropped; unknown families are appended. */
export function facetIndex(facetSets) {
  return FACETS.map((facet) => {
    const counts = new Map();
    for (const set of facetSets) for (const v of set[facet.id]) counts.set(v, (counts.get(v) ?? 0) + 1);
    const known = facet.options.map(({ id, label }) => ({ id, label }));
    const extra = [...counts.keys()].filter((v) => !known.some((o) => o.id === v)).map((v) => ({ id: v, label: slugLabel(v) }));
    return { ...facet, options: [...known, ...extra].filter((o) => counts.has(o.id)).map((o) => ({ ...o, count: counts.get(o.id) })) };
  }).filter((facet) => facet.options.length);
}

export function traditionLabel(id) {
  return FAMILIES.find((f) => f.id === id)?.label ?? slugLabel(id);
}

/**
 * Breath line geometry: rises on inhale, level on a hold, falls on exhale.
 * Widths are proportional only when every phase has a recorded value.
 * Consecutive phases of the same action share the climb or the fall.
 */
export function breathLine(phases, values, width, height) {
  const known = Array.isArray(values) && values.length === phases.length;
  const weights = known ? values : phases.map(() => 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const startsFull = ['exhale', 'hold-after-inhale'].includes(phases[0].action);
  let level = startsFull ? 1 : 0;
  let x = 0;
  const segments = phases.map((phase, i) => {
    const target = phase.action === 'inhale' ? 1 : phase.action === 'exhale' ? 0 : phase.action === 'hold-after-inhale' ? 1 : 0;
    let left = 1;
    while (phases[i + left]?.action === phase.action) left += 1;
    const next = phase.action.startsWith('hold') ? target : level + (target - level) / left;
    const w = (weights[i] / total) * width;
    const seg = { phase, value: known ? values[i] : null, x1: x, x2: x + w, y1: height * (1 - level), y2: height * (1 - next) };
    x += w;
    level = next;
    return seg;
  });
  return { known, segments };
}
