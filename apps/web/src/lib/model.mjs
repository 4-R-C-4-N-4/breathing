// Pure data helpers for the Breathmark reader. No DOM, no network.
// Operates only on an already-validated portable bundle (see format/0.3).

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

/** Recorded proportions: counted values, or the ratio that accompanies a variable pace. */
export function proportions(timing) {
  return timing?.values ?? timing?.ratio?.values ?? null;
}

/** The patterns a version uses: one, or one per stage. Each use has its own timing. */
export function usesOf(rx) {
  if (rx.stages) return rx.stages.map((s, i) => ({ ...s, stage: i + 1, rx }));
  return rx.patternId ? [{ patternId: rx.patternId, timing: rx.timing, phaseDetails: rx.phaseDetails, repetitions: null, stage: null, rx }] : [];
}

/**
 * rhythmKey: ordered actions + values divided by their gcd.
 * Only defined for fixed-ms or ratio timing; otherwise null (unknown never matches unknown).
 */
export function rhythmKey(prescription) {
  const values = proportions(prescription.timing);
  if (!values) return null;
  const divisor = gcdAll(values);
  const reduced = values.map((v) => v / divisor);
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

const plural = (n, unit) => (n === 1 || unit.endsWith('s') ? unit : `${unit}s`);

/** "3 rounds", "2–3 minutes", "about 10 minutes". Null when the source gives no amount. */
export function quantity(q) {
  if (!q) return null;
  return `${q.about ? 'about ' : ''}${q.value}${q.max ? `–${q.max}` : ''} ${plural(q.max ?? q.value, q.unit)}`;
}

/** The recorded length of one phase in words, or an empty string. */
export function amountText(timing, i) {
  if (timing?.kind === 'by-phase') {
    const a = timing.phases[i];
    if (!a) return '';
    if (a.text) return a.text;
    const scale = a.unit === 'ms' ? 1000 : 1;
    const unit = a.unit === 'ms' ? 'second' : timing.countedIn ?? 'count';
    return quantity({ ...a, value: a.value / scale, max: a.max && a.max / scale, unit });
  }
  const values = proportions(timing);
  if (!values) return '';
  if (timing.kind === 'fixed-ms') return `${values[i] / 1000} seconds`;
  return timing.countedIn ? `${values[i]} ${timing.countedIn}` : `${values[i]} ${plural(values[i], 'part')}`;
}

export function timingSummary(timing) {
  if (!timing) return 'Unspecified timing.';
  if (timing.kind === 'unspecified') return 'Timing not specified in the source.';
  if (timing.kind === 'by-phase') return timing.rule ?? 'Given for each part.';
  if (timing.kind === 'ratio') return timing.countedIn ? `${timing.values.join(':')}, counted in ${timing.countedIn}.` : `Ratio ${timing.values.join(':')} (relative parts, not seconds).`;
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
  rest: 'Rest or breathe normally',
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

/** Every use of a pattern, with its technique context. A staged version can use it for one stage only. */
export function namesForPattern(idx, patternId) {
  return idx.bundle.prescriptions.flatMap(usesOf).filter((u) => u.patternId === patternId).map((use) => {
    const technique = idx.techniques.get(use.rx.techniqueId);
    const scopedName = technique.names.find((n) => n.prescriptionId === use.rx.id);
    const preferredName = technique.names.find((n) => n.role === 'preferred') || technique.names[0];
    return { use, prescription: use.rx, technique, displayName: scopedName || preferredName };
  });
}

// ---------------------------------------------------------------------------
// Browsing labels. Everything below is derived from recorded fields, so a new
// record is organised without a UI change. Unknown slugs fall back to words.

const FAMILIES = [
  { id: 'clinical', label: 'Clinical studies', slugs: ['clinical'] },
  { id: 'hatha', label: 'Yoga & Indian traditions', slugs: ['hatha-yoga', 'yoga-darshana', 'tantra', 'sikh', 'jain'] },
  { id: 'buddhist', label: 'Buddhist', slugs: ['tibetan-buddhist', 'theravada-buddhist', 'zen-buddhist', 'chinese-buddhist', 'buddhist', 'bon'] },
  { id: 'taoist', label: 'Taoist & qigong', slugs: ['taoist', 'qigong'] },
  { id: 'birth', label: 'Pregnancy & birth', slugs: ['childbirth', 'midwifery'] },
  { id: 'freediving', label: 'Freediving & breath holding', slugs: ['freediving', 'ama-diving', 'sea-nomad'] },
  { id: 'martial', label: 'Martial arts', slugs: ['martial-arts', 'karate', 'aikido', 'systema'] },
  { id: 'performance', label: 'Voice, music & sport', slugs: ['singing', 'wind-music', 'throat-singing', 'sport', 'military'] },
  { id: 'therapy', label: 'Respiratory therapy', slugs: ['physiotherapy', 'respiratory-therapy'] },
  { id: 'breathwork', label: 'Modern breathwork', slugs: ['breathwork', 'somatic-education'] },
  { id: 'world', label: 'World traditions', slugs: ['jewish', 'shinto', 'aboriginal-australian', 'inuit', 'hawaiian', 'andean', 'west-african', 'siberian', 'native-american', 'maori'] },
  { id: 'christian', label: 'Christian', slugs: ['eastern-christian', 'hesychasm', 'catholic'] },
  { id: 'sufi', label: 'Sufi', slugs: ['sufi'] },
  { id: 'occult', label: 'Western occult', slugs: ['western-occult', 'thelema', 'golden-dawn'] },
  { id: 'modern', label: 'Modern yoga & New Thought', slugs: ['new-thought', 'modern-yoga'] },
];

const SHAPES = [
  { id: 'flow', label: 'No hold described' },
  { id: 'full', label: 'Hold after inhale' },
  { id: 'empty', label: 'Hold after exhale' },
  { id: 'both', label: 'Holds on both sides' },
  { id: 'unmapped', label: 'Sequence not stated' },
];

export const GOALS = [
  { id: 'calm', label: 'Calm down' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'focus', label: 'Focus' },
  { id: 'energy', label: 'Energy' },
  { id: 'meditation', label: 'Meditate' },
  { id: 'pregnancy', label: 'Pregnancy and birth' },
  { id: 'heart', label: 'Slow your heart' },
  { id: 'breath-hold', label: 'Breath holds' },
  { id: 'performance', label: 'Sport and voice' },
  { id: 'lungs', label: 'Lung strength and care' },
];

const FACETS = [
  { id: 'goal', label: 'Good for', options: [...GOALS, { id: 'reading', label: 'To read about' }] },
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
    { id: 'counted', label: 'Counted or in proportion' },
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

export function shapeOf(phases) {
  if (!phases.length) return 'unmapped';
  const has = (action) => phases.some((p) => p.action === action);
  if (has('hold-after-inhale') && has('hold-after-exhale')) return 'both';
  if (has('hold-after-inhale')) return 'full';
  if (has('hold-after-exhale')) return 'empty';
  return 'flow';
}

/** Facet values for a technique: the union over all of its recorded versions. */
export function facetsOf(idx, technique, guide) {
  const versions = idx.bundle.prescriptions.filter((r) => r.techniqueId === technique.id);
  const uses = versions.flatMap(usesOf);
  const patterns = uses.map((u) => idx.patterns.get(u.patternId));
  const phases = patterns.flatMap((p) => p?.phases ?? []);
  const uniq = (values) => [...new Set(values.filter(Boolean))];
  return {
    goal: guide?.for ?? ['reading'],
    tradition: [familyOf(technique)],
    shape: uniq(versions.map((r) => shapeOf(usesOf(r).flatMap((u) => idx.patterns.get(u.patternId).phases)))),
    route: uniq(phases.map((p) => (p.route.endsWith('-nostril') ? 'one-nostril' : p.route === 'unspecified' ? null : p.route))),
    sound: uniq(phases.map((p) => (['hum', 'audible'].includes(p.sound) ? p.sound : null))),
    timing: uniq(versions.map((r) => (usesOf(r).some((u) => proportions(u.timing) || u.timing.kind === 'by-phase') ? 'counted' : r.timing.kind === 'variable' ? 'rule' : 'none'))),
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

const REPEATS_DRAWN = 4;

/**
 * Everything a figure needs, taken only from the record.
 * mode: scaled (source gives the proportions), order (sequence only),
 * staged (blocks in order, not to scale), observed (natural breath being watched), blank.
 */
export function figureOf(idx, rx) {
  const uses = usesOf(rx);
  const notShown = (rx.omissions ?? []).map((o) => o.description);
  if (!uses.length) return { mode: 'blank', parts: [], notShown, reason: rx.unmappedReason };
  const parts = uses.map((u) => ({
    phases: idx.patterns.get(u.patternId).phases,
    values: proportions(u.timing),
    timing: u.timing,
    details: u.phaseDetails ?? [],
    unit: u.timing.kind === 'fixed-ms' ? 'ms' : 'part',
    repeat: u.repetitions,
    rule: u.timing.rule ?? null,
  }));
  const mode = rx.stages ? 'staged' : rx.regulation === 'observed' ? 'observed' : parts[0].values ? 'scaled' : 'order';
  return { mode, parts, notShown, reason: null };
}

/** A pattern on its own, as shown on pattern pages. */
export function figureOfPattern(pattern, timing) {
  const values = proportions(timing);
  return { mode: values ? 'scaled' : 'order', notShown: [], reason: null,
    parts: [{ phases: pattern.phases, values, timing, details: [], unit: timing?.kind === 'fixed-ms' ? 'ms' : 'part', repeat: null }] };
}

/** The figure for a guide: always timed, because the guide sets the pace. */
export function figureOfGuide(guide) {
  const action = (phases, i) => {
    const { do: what } = phases[i];
    if (what === 'in') return 'inhale';
    if (what === 'out') return 'exhale';
    // The next breath in shows that the lungs emptied during a rest.
    if (what === 'rest' && [...phases.slice(i), ...phases].find((p) => p.do === 'in' || p.do === 'out')?.do === 'in') return 'hold-after-exhale';
    for (let j = i - 1 + phases.length; j > i - 1; j -= 1) {
      const before = phases[j % phases.length].do;
      if (before === 'in') return 'hold-after-inhale';
      if (before === 'out') return 'hold-after-exhale';
    }
    return 'hold-after-exhale';
  };
  const all = guide.stages.flatMap((s) => s.phases);
  let offset = 0;
  const parts = guide.stages.map((s) => {
    const phases = s.phases.map((p, i) => ({ action: action(all, offset + i), rest: p.do === 'rest', sound: 'unspecified',
      route: { 'left nostril': 'left-nostril', 'right nostril': 'right-nostril', nose: 'nose', mouth: 'mouth' }[p.via] ?? 'unspecified' }));
    offset += s.phases.length;
    return { phases, values: s.phases.map((p) => p.seconds * 1000), unit: 'ms', repeat: s.repeat > 1 ? { value: s.repeat, unit: 'breath' } : null, rule: null };
  });
  const long = guide.stages.some((s) => s.repeat > 1);
  const merged = [{ ...parts[0], phases: parts.flatMap((p) => p.phases), values: parts.flatMap((p) => p.values) }];
  return { mode: long ? 'staged' : guide.natural ? 'observed' : 'scaled', parts: long ? parts : guide.natural ? parts : merged, notShown: [], reason: null, guided: true };
}

/** Rank for choosing the picture on a card: the version that tells you most. */
export function figureRank(figure) {
  return ['scaled', 'staged', 'order', 'observed', 'blank'].indexOf(figure.mode) + (figure.notShown.length ? 0.5 : 0);
}

/**
 * Line geometry: rises on inhale, level on a hold, falls on exhale.
 * Only `scaled` figures use recorded values for width. Neighbouring phases with
 * the same action share the climb or the fall. Long repeats are shortened.
 */
export function layoutFigure(figure, width, height) {
  const steps = figure.parts.flatMap((part, stage) => {
    const repeat = figure.mode === 'staged' && part.repeat ? Math.min(part.repeat.value, REPEATS_DRAWN)
      : figure.mode === 'observed' ? 3 : 1;
    return Array.from({ length: repeat }, () => part.phases.map((phase, i) => ({
      phase, stage, value: part.values?.[i] ?? null, unit: part.unit,
      weight: figure.mode === 'scaled' ? part.values[i] : figure.mode === 'staged' && repeat === 1 ? 3 : 1,
    }))).flat();
  });
  if (!steps.length) return { segments: [], stages: [] };
  const total = steps.reduce((a, s) => a + s.weight, 0);
  let level = ['exhale', 'hold-after-inhale'].includes(steps[0].phase.action) ? 1 : 0;
  let x = 0;
  // Sips with holds between them in one stage are one climb, so the line keeps its level on those holds.
  const still = (s) => s?.phase.action.startsWith('hold') && !s.phase.rest;
  const nextMove = (i) => { let at = i + 1; while (still(steps[at])) at += 1; return at; };
  const goesOn = (i, at) => steps[at]?.phase.action === steps[i].phase.action && (at === i + 1 || steps[at].stage === steps[i].stage);
  const segments = steps.map((step, i) => {
    const { action } = step.phase;
    const target = action === 'inhale' || action === 'hold-after-inhale' ? 1 : 0;
    let next = target;
    if (still(step)) {
      const before = steps.slice(0, i).findLastIndex((s) => !still(s));
      if (before >= 0 && goesOn(before, nextMove(i))) next = level;
    } else {
      let left = 1;
      for (let from = i, at = nextMove(i); goesOn(from, at); from = at, at = nextMove(at)) left += 1;
      next = level + (target - level) / left;
    }
    const w = (step.weight / total) * width;
    const seg = { ...step, x1: x, x2: x + w, y1: height * (1 - level), y2: height * (1 - next) };
    x += w;
    level = next;
    return seg;
  });
  const stages = figure.mode !== 'staged' ? [] : figure.parts.map((part, i) => {
    const own = segments.filter((s) => s.stage === i);
    return { x1: own[0].x1, x2: own.at(-1).x2, label: part.repeat ? `× ${part.repeat.value} ${part.repeat.unit}s` : '' };
  });
  return { segments, stages };
}

export const FIGURE_NOTE = {
  scaled: 'Drawn to the proportions in the source.',
  order: 'Order only. No fixed proportions are recorded here, so the widths carry no meaning.',
  staged: 'Stages in order, not to scale. Long repeats are shortened.',
  observed: 'A natural breath being watched. The source does not ask you to change or time it.',
  blank: 'The source does not state a breathing sequence, so there is nothing to draw.',
};
