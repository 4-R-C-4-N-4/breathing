// What the structure can do, tried on real practices. `node proposal/tools.mjs`
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Ajv from 'ajv/dist/2020.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
export const words = read('words.json');
export const verbs = read('verbs.json');
export const practices = Object.fromEntries(readdirSync(path.join(dir, 'practices')).map((f) => [f.slice(0, -5), read(`practices/${f}`)]));
export const hard = read('hard-cases.json');
const track = Object.fromEntries(Object.entries(verbs).flatMap(([t, vs]) => Object.keys(vs).map((v) => [v, t])));
export const trackOf = (act) => track[act.do];
const list = (x) => (x === undefined ? [] : [x].flat());

/** Every moment of a practice: the acts that are going on together. */
export const moments = (stages) => stages.flatMap((s) => (s.beats ?? [[]]).map((b) => [...(s.throughout ?? []), ...b])).filter((m) => m.length);
const acts = (stages) => moments(stages).flat();

/** Does act `a` do at least what `e` asks? A noun also matches a noun it is near to. */
const does = (a, e) => (a.do === e.do || (e.do === 'say' && track[a.do] === 'voice')) // however it is voiced, it is said
  && (e.on === undefined || a.on === e.on || words[a.on]?.near === e.on || words[e.on]?.near === a.on)
  && (e.via === undefined || list(a.via).includes(list(e.via)[0]))
  && (e.until === undefined || a.until === e.until)
  && (e.words === undefined || a.words === e.words)
  && list(e.how).every((h) => list(a.how).includes(h));
const size = (a) => a && (a.seconds ?? a.count);

/** What a version leaves out of the essence. Empty means it is all there, in order. */
export function lacks(essence, stages) {
  const have = moments(stages), out = [], met = [];
  let at = 0;
  if (!have.length) return acts(essence);
  for (const m of moments(essence)) {
    let best = -1, most = -1;
    for (let i = 0; i < have.length; i += 1) {
      const j = (at + i) % have.length, n = m.filter((e) => have[j].some((a) => does(a, e))).length;
      if (n > most) { most = n; best = j; }
    }
    out.push(...m.filter((e) => !have[best].some((a) => does(a, e))));
    const e = m.find((x) => size(x)), a = have[best].find((x) => e && does(x, e));
    if (e && size(a)) met.push([list(size(e))[0], list(size(a))[0]]);
    at = best + 1;
  }
  if (met.some(([e, a]) => Math.abs(a / e - met[0][1] / met[0][0]) > 0.01)) out.push('its proportions');
  return out;
}

/** Everything wrong with a practice, one line each. */
const ajv = new Ajv({ allErrors: true, strict: false, discriminator: false });
const valid = ajv.compile(read('practice.schema.json'));
const validStages = ajv.compile({ ...read('practice.schema.json'), $ref: '#/$defs/stages', properties: undefined, required: undefined, type: undefined, additionalProperties: undefined });
const nouns = (stages) => stages.flatMap((s) => [s.until, ...[...(s.throughout ?? []), ...(s.beats ?? []).flat()].flatMap((a) => [a.on, a.from, a.to, a.with, a.until])]).filter(Boolean);
export function problems(p) {
  if (!valid(p)) return valid.errors.filter((e) => e.keyword !== 'oneOf').map((e) => `${e.instancePath} ${e.message} ${JSON.stringify(e.params)}`);
  const out = [];
  const all = [p.essence, p.guide?.stages ?? [], ...p.versions.map((v) => v.stages ?? [])];
  for (const n of new Set([...all.flatMap(nouns), ...p.versions.flatMap((v) => [...list(v.aims), ...list(v.uses), ...list(v.countedIn)])])) if (!words[n]) out.push(`"${n}" is not in words.json`);
  const missed = p.versions.map((v) => lacks(p.essence, v.stages ?? []));
  for (const e of missed[0]) if (missed.every((m) => m.some((x) => JSON.stringify(x) === JSON.stringify(e)))) out.push(`no source backs this part of the essence: ${JSON.stringify(e)}`);
  if (p.guide) for (const e of lacks(p.essence, p.guide.stages)) out.push(`the guide leaves out part of the essence: ${JSON.stringify(e)}`);
  return out;
}
export const stagesProblems = (stages) => (validStages(stages) ? [] : validStages.errors.map((e) => `${e.instancePath} ${e.message}`));

/** The steps on the page and the cue in the player, written from the data. */
const VIA = { nose: 'through your nose', mouth: 'through your mouth', 'pursed-lips': 'through pursed lips', 'left-nostril': 'through your left nostril', 'right-nostril': 'through your right nostril', closed: 'against a closed throat' };
const HOW = { slow: 'slowly', fast: 'quickly', soft: 'softly', strong: 'hard', smooth: 'evenly', broken: 'in short puffs', deep: 'deeply', shallow: 'lightly', silent: 'without a sound', audible: 'out loud', long: 'for longer than the breath in', short: 'briefly' };
const range = (n) => list(n).join(' to ');
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
export function phrase(a) {
  const noun = (n) => words[n]?.say ?? n;
  const on = a.words ? `“${a.words}”` : a.on ? noun(a.on) : '';
  let s = verbs[track[a.do]][a.do].replace('{on}', on).replace('{from}', a.from ? noun(a.from) : '').replace('{to}', a.to ? noun(a.to) : '').trim();
  if (a.do === 'count' && a.count) s += ` from 1 to ${a.count}`;
  if (track[a.do] === 'body' && a.to) s += ` to ${noun(a.to)}`;
  if (a.with) s += ` with ${noun(a.with)}`;
  if (a.how) s += ` ${and(a.how.map((h) => HOW[h]))}`;
  if (a.via) s += `${a.via === 'closed' ? ',' : ''} ${list(a.via).map((v) => VIA[v]).join(' or ')}`;
  if (a.seconds) s += ` for ${range(a.seconds)} seconds`;
  if (track[a.do] === 'breath' && a.count) s += ` for a count of ${range(a.count)}`;
  if (a.until) s += `${a.seconds || a.count ? ', or' : ''} until ${noun(a.until)}`;
  return s;
}
const lower = (s) => s[0].toLowerCase() + s.slice(1);
const joined = (as) => {
  // "Tense your belly. Tense your trunk." reads better as one.
  const out = [];
  for (const a of as) {
    const last = out.at(-1);
    if (last && last.do === a.do && track[a.do] === 'body' && a.on && !a.with && !a.to) last.ons.push(a); else out.push({ do: a.do, ons: [a] });
  }
  return out.map(({ ons: [a, ...more] }) => (more.length ? phrase({ ...a, on: undefined, words: undefined }).replace(/\s*$/, '') + ' ' + and([a, ...more].map((x) => words[x.on].say)) : phrase(a)));
};
export function steps(stages) {
  return stages.flatMap((s) => {
    const out = [];
    if (s.throughout) out.push(and(joined(s.throughout).map((x, i) => (i ? lower(x) : x))));
    for (const b of s.beats ?? []) out.push(and(joined(b).map((x, i) => (i ? lower(x) : x))));
    const end = [s.repeat && `Do this ${range(s.repeat)} times`, s.minutes && !s.beats ? `Stay with this for ${range(s.minutes)} ${range(s.minutes) === '1' ? 'minute' : 'minutes'}` : null, s.seconds && `Stay for ${range(s.seconds)} seconds`, s.until && `Go on until ${words[s.until].say}`].filter(Boolean);
    return [...out, ...end].map((x) => `${x}.`);
  });
}

/** Comparing by essence: what two practices have in common, and how much of each that is. */
export function core(essence) {
  const out = new Set();
  for (const m of moments(essence)) {
    const breath = m.find((a) => ['in', 'out', 'hold'].includes(a.do))?.do;
    for (const a of m) {
      const on = words[a.on]?.near ?? a.on;
      if (track[a.do] === 'breath') { out.add(a.do); for (const h of list(a.how)) out.add(`${a.do} ${h}`); if (a.via && a.via !== 'nose') out.add(`${a.do} via ${list(a.via)[0]}`); } else {
        out.add([track[a.do], on].filter(Boolean).join(' '));
        out.add([a.do, on].filter(Boolean).join(' '));
        if (breath) out.add(`${a.do} on ${breath}`);
      }
    }
  }
  return out;
}
export function alike(a, b, weight) {
  const w = (xs) => [...xs].reduce((t, x) => t + weight(x), 0);
  const both = [...a].filter((x) => b.has(x));
  return { score: w(both) / w(new Set([...a, ...b])), both };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [slug, p] of Object.entries(practices)) {
    console.log(`\n## ${slug}`, problems(p).length ? problems(p) : 'ok');
    p.versions.forEach((v) => console.log('  source leaves out:', lacks(p.essence, v.stages).map((x) => (x.do ? phrase(x) : x)).join('; ') || 'nothing'));
    for (const s of steps(p.guide.stages)) console.log('  -', s);
  }
  const bad = Object.entries(hard).map(([k, h]) => [k, stagesProblems(h.stages), stagesProblems(h.essence), nouns(h.stages).filter((n) => !words[n])]).filter(([, a, b, c]) => a.length + b.length + c.length);
  console.log(`\nhard cases: ${Object.keys(hard).length}, with problems:`, bad.length, JSON.stringify(bad).slice(0, 1500));
}
