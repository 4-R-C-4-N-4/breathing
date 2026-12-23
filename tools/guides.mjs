// Reads, checks and assembles data/guides/<techniqueId>.json into one portable guides file.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GOALS = ['calm', 'sleep', 'focus', 'energy', 'meditation', 'pregnancy', 'heart', 'breath-hold', 'performance', 'lungs'];
const VIA = ['nose', 'mouth', 'left nostril', 'right nostril'];
const KEYS = ['techniqueId', 'for', 'summary', 'steps', 'minutes', 'rounds', 'natural', 'count', 'note', 'stages'];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function checkGuide(g) {
  const bad = [];
  const need = (ok, why) => { if (!ok) bad.push(`${g.techniqueId}: ${why}`); };
  need(Object.keys(g).every((k) => KEYS.includes(k)), `unknown field in ${Object.keys(g)}`);
  need(g.summary?.length > 0 && g.summary.length <= 130, 'summary must be 1–130 characters');
  need(g.steps?.length >= 2 && g.steps.length <= 6, 'needs 2–6 steps');
  need(g.for?.length && g.for.every((x) => GOALS.includes(x)), `unknown goal in ${g.for}`);
  need((g.minutes > 0) !== (g.rounds > 0), 'needs minutes or rounds, not both');
  need(g.stages?.length, 'needs stages');
  for (const s of g.stages ?? []) {
    need(s.phases?.length, 'stage needs phases');
    need(s.repeat === undefined || (Number.isInteger(s.repeat) && s.repeat > 0), 'repeat must be a whole number');
    for (const p of s.phases ?? []) {
      need(['in', 'out', 'hold', 'rest'].includes(p.do), `unknown action ${p.do}`);
      need(p.seconds > 0, 'seconds must be positive');
      need(!p.via || VIA.includes(p.via), `unknown airway ${p.via}`);
      need(!p.open || p.do === 'hold', 'only a hold can be open-ended');
    }
  }
  return bad;
}

export function loadGuides(dir = join(root, 'data', 'guides')) {
  const guides = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const g = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (`${g.techniqueId}.json` !== f) throw Error(`${f}: filename must match techniqueId`);
    return g;
  });
  const bad = guides.flatMap(checkGuide);
  if (bad.length) throw Error(bad.join('\n'));
  return { formatVersion: 'guides-0.1', guides };
}
