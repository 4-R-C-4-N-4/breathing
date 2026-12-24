// A practice is written as one file. This turns it into the linked records of the portable format.
import type { RecordKind, ValidationIssue } from './types.js';
import { getPracticeValidator } from './schema.js';
import { explain } from './explain.js';
import { createHash } from 'node:crypto';

type Rec = Record<string, any>;
export interface Expanded { kind: RecordKind; id: string; record: Rec; at: string }
export interface PracticeFile { slug: string; file: string; data: Rec }

const ROUTES: Rec = { nose: 'nose', mouth: 'mouth', 'left nostril': 'left-nostril', 'right nostril': 'right-nostril' };
const DURATIONS: Rec = { seconds: 'second', minutes: 'minute', hours: 'hour' };
const REPEATS: Rec = { rounds: 'round', breaths: 'breath', sets: 'set', cycles: 'cycle' };

/** The recorded mechanics, and nothing else, decide whether two patterns are the same one. */
export const mechanicsKey = (phases: Rec[]) => JSON.stringify(phases.map((p) => [p.action, p.route, p.sound]));

/** A new pattern is named after its own mechanics, so nobody has to pick a name or look for a double. */
export function patternId(phases: Rec[]): string {
  const word: Rec = { inhale: 'in', exhale: 'out', 'hold-after-inhale': 'hold-full', 'hold-after-exhale': 'hold-empty', rest: 'rest' };
  const id = ['pat', ...phases.flatMap((p) => [word[p.action], p.route.replace('-nostril', ''), p.sound].filter((w) => w !== 'unspecified'))].join('-');
  return id.length <= 80 ? id : `${id.slice(0, 64).replace(/-[^-]*$/, '')}-${createHash('sha256').update(mechanicsKey(phases)).digest('hex').slice(0, 10)}`;
}

/** Names a hold by what came before it. The sequence repeats, so a first hold looks at the end. */
function actions(phases: Rec[]): (string | null)[] {
  return phases.map((p, i) => {
    if (p.do === 'in') return 'inhale';
    if (p.do === 'out') return 'exhale';
    if (p.do === 'rest') return 'rest';
    if (p.lungs) return p.lungs === 'full' ? 'hold-after-inhale' : 'hold-after-exhale';
    for (let back = 1; back < phases.length; back += 1) {
      const before = phases[(i - back + phases.length) % phases.length].do;
      if (before === 'in') return 'hold-after-inhale';
      if (before === 'out') return 'hold-after-exhale';
      if (before === 'rest') return null;
    }
    return null;
  });
}

const range = (n: number | number[], scale = 1) => {
  const [value, max] = [n].flat().map((x) => Math.round(x * scale));
  return max === undefined || max === value ? { value } : { value, max };
};

function amountOf(p: Rec): Rec | null {
  const about = p.about ? { about: true } : {};
  if (p.seconds !== undefined) return { unit: 'ms', ...range(p.seconds, 1000), ...about };
  if (p.count !== undefined) return { unit: 'count', ...range(p.count), ...about };
  return p.lasting ? { text: p.lasting } : null;
}

/** Uses the plainest kind of timing that keeps everything the author wrote. */
function timingOf(phases: Rec[], rule: string | undefined, countedIn: string | undefined, passageId: string): Rec {
  const amounts = phases.map(amountOf);
  const words = rule ? { rule } : {};
  if (amounts.every((a) => a === null)) return rule ? { kind: 'variable', ...words, passageId } : { kind: 'unspecified' };
  const exact = (unit: string) => amounts.every((a) => a?.unit === unit && a.max === undefined && !a.about);
  const vector = () => ({ values: amounts.map((a) => a!.value), passageIds: amounts.map(() => passageId) });
  const counted = countedIn ? { countedIn } : {};
  if (exact('count')) return rule ? { kind: 'variable', ...words, passageId, ratio: vector(), ...counted } : { kind: 'ratio', ...vector(), ...counted };
  if (exact('ms') && !rule) return { kind: 'fixed-ms', ...vector() };
  return { kind: 'by-phase', phases: amounts, ...words, ...counted, passageId };
}

function sessionOf(session: Rec = {}, passageId: string): Rec {
  const pick = (units: Rec, extra: Rec = {}) => {
    const key = Object.keys(units).find((k) => session[k] !== undefined);
    return key ? { ...range(session[key]), ...extra, unit: units[key], passageId } : null;
  };
  return {
    duration: pick(DURATIONS, session.about ? { about: true } : {}),
    repetitions: pick(REPEATS),
    ...(session.schedule && { schedule: { text: session.schedule, passageId } }),
  };
}

/** Rules a schema can't state clearly. Each message says what to change. */
function rules(d: Rec): { field: string; reason: string }[] {
  const out: { field: string; reason: string }[] = [];
  const fail = (field: string, reason: string) => out.push({ field, reason });
  if (!d.guide === !d.readingOnly) fail('guide', 'give either a guide, or readingOnly with the reason there is nothing to follow.');
  if (d.guide && !d.guide.minutes === !d.guide.rounds) fail('guide', 'give either minutes or rounds.');
  d.guide?.stages.forEach((s: Rec, i: number) => s.phases.forEach((p: Rec, n: number) => {
    if (p.open && p.do !== 'hold') fail(`guide.stages[${i}].phases[${n}]`, 'only a hold can be open.');
  }));
  const keys = d.versions.map((v: Rec) => v.key ?? v.id ?? '');
  const checkPhases = (at: string, phases: Rec[], resolved: (string | null)[]) => phases.forEach((p, i) => {
    const here = `${at}.phases[${i}]`;
    if (['seconds', 'count', 'lasting'].filter((k) => p[k] !== undefined).length > 1) fail(here, 'use only one of seconds, count or lasting. Put the rest in detail.');
    for (const k of ['seconds', 'count']) if (Array.isArray(p[k]) && p[k][0] >= p[k][1]) fail(`${here}.${k}`, 'a range goes from low to high.');
    if (p.do === 'hold' && !resolved[i]) fail(here, 'nothing before this hold shows whether the lungs are full or empty. Add "lungs": "full" or "lungs": "empty".');
  });
  d.versions.forEach((v: Rec, i: number) => {
    const at = `versions[${i}]`;
    if (keys.indexOf(keys[i]) !== i) fail(`${at}.key`, keys[i] ? `"${keys[i]}" is already used by another version.` : 'only one version may go without a key. Add a short word such as the text it comes from.');
    const shapes = ['phases', 'stages', 'unmappedReason'].filter((k) => v[k] !== undefined);
    if (shapes.length !== 1) fail(at, `use one of phases, stages or unmappedReason${shapes.length ? `, not ${shapes.join(' and ')}` : ''}.`);
    if (v.unmappedReason) for (const k of ['timing', 'countedIn', 'numbersFrom', 'omissions']) if (v[k]) fail(`${at}.${k}`, 'there is no sequence to attach this to. Put it in notes.');
    if (v.phases) checkPhases(at, v.phases, actions(v.phases));
    if (v.stages) {
      const all = actions(v.stages.flatMap((s: Rec) => s.phases));
      let from = 0;
      v.stages.forEach((s: Rec, n: number) => { checkPhases(`${at}.stages[${n}]`, s.phases, all.slice(from, from + s.phases.length)); from += s.phases.length; });
      if (v.timing) fail(`${at}.timing`, 'put the rule on the stage it belongs to.');
    }
    for (const units of [DURATIONS, REPEATS]) {
      const used = Object.keys(units).filter((k) => v.session?.[k] !== undefined);
      if (used.length > 1) fail(`${at}.session`, `use only one of ${Object.keys(units).join(', ')}. Put the rest in schedule.`);
      for (const k of used) if (Array.isArray(v.session[k]) && v.session[k][0] >= v.session[k][1]) fail(`${at}.session.${k}`, 'a range goes from low to high.');
    }
    v.findings?.forEach((f: Rec, n: number) => {
      const here = `${at}.findings[${n}]`;
      if (typeof f.passage === 'object' && !f.passage.id && !f.key) fail(here, 'add a key, a short word for this study.');
      f.outcomes.forEach((o: Rec, m: number) => {
        if (!o.id && !(o.key && f.key)) fail(`${here}.outcomes[${m}]`, 'add a key here and on the study, so the outcome gets a lasting id.');
        for (const k of ['population', 'sampleSize', 'comparator', 'timepoint', 'limitations']) {
          if (o[k] === undefined && f[k] === undefined) fail(`${here}.outcomes[${m}]`, `"${k}" is missing. Write it on the study, or here if it is different.`);
        }
      });
    });
  });
  d.names.forEach((n: Rec, i: number) => {
    if (n.editorialReason && n.passage) fail(`names[${i}]`, 'use passage or editorialReason, not both.');
    if (n.onlyVersion && !d.versions.some((v: Rec) => [v.key, v.id].includes(n.onlyVersion))) fail(`names[${i}].onlyVersion`, `no version has the key "${n.onlyVersion}".`);
  });
  return out;
}

export function checkPractice(p: PracticeFile): ValidationIssue[] {
  const check = getPracticeValidator();
  const found = check(p.data) ? rules(p.data) : explain(check.errors);
  return found.map((f) => ({ file: p.file, ...f }));
}

/** Expands a checked practice. `known` maps mechanics to pattern ids that are already published. */
export function expandPractice({ slug, data: d }: PracticeFile, known: Map<string, string>): Expanded[] {
  const out: Expanded[] = [];
  const add = (kind: RecordKind, id: string, at: string, record: Rec) => { out.push({ kind, id, at, record: { id, ...record } }); return id; };
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join('-');
  const techniqueId = `tech-${slug}`;

  const passage = (p: string | Rec, fallback: string, at: string, field = 'passage') => (typeof p === 'string' ? p : add('passages', p.id ?? fallback, `${at}.${field}`, {
    sourceId: p.source, locator: p.locator, summary: p.summary, ...(p.guruLinks?.length && { guruLinks: p.guruLinks }),
  }));

  const block = (phases: Rec[], resolved: (string | null)[], at: string, passageId: string, rule?: string, countedIn?: string) => {
    const mechanics = phases.map((p, i) => ({ action: resolved[i], route: ROUTES[p.via] ?? 'unspecified', sound: p.sound ?? 'unspecified' }));
    const id = known.get(mechanicsKey(mechanics)) ?? patternId(mechanics);
    if (![...known.values()].includes(id) && !out.some((r) => r.id === id)) add('patterns', id, `${at}.phases`, { phases: mechanics });
    return {
      patternId: id,
      timing: timingOf(phases, rule, countedIn, passageId),
      ...(phases.some((p) => p.detail) && { phaseDetails: phases.map((p) => p.detail ?? null) }),
    };
  };

  const versions = d.versions.map((v: Rec, i: number) => {
    const at = `versions[${i}]`;
    const id = v.id ?? join('rx', slug, v.key);
    const passageId = passage(v.passage, join('pass', slug, v.key), at);
    const numbersId = v.numbersFrom ? passage(v.numbersFrom, join('pass', slug, v.key, 'numbers'), at, 'numbersFrom') : passageId;
    let drawn: Rec = { patternId: null, timing: { kind: 'unspecified' } };
    if (v.phases) drawn = block(v.phases, actions(v.phases), at, numbersId, v.timing, v.countedIn);
    if (v.stages) {
      const all = actions(v.stages.flatMap((s: Rec) => s.phases));
      let from = 0;
      drawn.stages = v.stages.map((s: Rec, n: number) => {
        const part = block(s.phases, all.slice(from, from += s.phases.length), `${at}.stages[${n}]`, numbersId, s.timing, v.countedIn);
        return { ...part, repetitions: s.repeat ? { ...range(s.repeat), unit: 'breath', passageId: numbersId } : null };
      });
    }
    add('prescriptions', id, at, {
      techniqueId, ...drawn, passageId, session: sessionOf(v.session, passageId),
      ...(v.unmappedReason && { unmappedReason: v.unmappedReason }),
      ...(v.notes && { notes: v.notes }),
      ...(v.regulation && { regulation: v.regulation }),
      ...(v.omissions && { omissions: v.omissions.map((o: Rec) => ({ ...o, passageId })) }),
    });
    v.findings?.forEach((f: Rec, n: number) => {
      const here = `${at}.findings[${n}]`;
      const resultId = passage(f.passage, join('pass', slug, f.key), here);
      const { key: study, passage: _, outcomes, ...shared } = f;
      outcomes.forEach(({ id: own, key, ...o }: Rec, m: number) => add('findings', own ?? join('find', slug, study, key), `${here}.outcomes[${m}]`,
        { prescriptionId: id, passageId: resultId, ...shared, ...o }));
    });
    return { key: v.key, id, passageId };
  });

  const seen = new Set<string>();
  add('techniques', techniqueId, 'names', {
    names: d.names.map((n: Rec) => {
      const only = versions.find((v: Rec) => n.onlyVersion && [v.key, v.id].includes(n.onlyVersion));
      const role = n.role ?? (seen.has(n.lang) ? 'alias' : 'preferred');
      if (role === 'preferred') seen.add(n.lang);
      return {
        text: n.text, lang: n.lang, role,
        ...(n.editorialReason ? { editorialReason: n.editorialReason } : { passageId: n.passage ?? (only ?? versions[0]).passageId }),
        ...(only && { prescriptionId: only.id }),
      };
    }),
    lineages: d.lineages ?? [],
    settings: d.settings ?? [],
  });
  return out;
}

/** The player's instructions for the practices in an edition. */
export function guidesFor(practices: PracticeFile[], techniqueIds: Set<string>) {
  const guides = practices.map((p) => ({ techniqueId: `tech-${p.slug}`, ...p.data.guide }))
    .filter((g) => g.stages && techniqueIds.has(g.techniqueId))
    .sort((a, b) => (a.techniqueId < b.techniqueId ? -1 : 1));
  return { formatVersion: 'guides-0.1', guides };
}
