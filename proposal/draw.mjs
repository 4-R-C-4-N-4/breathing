// Draws the guide of a practice: the breath on top, then what the mind, voice and body do under it.
// `node proposal/draw.mjs` writes proposal/drawings/*.svg
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { practices, trackOf, words } from './tools.mjs';

const W = 360, PAD = 8, LINE = 46, ROW = 22;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const range = (n) => [n].flat().join('–');
const label = (a) => [a.do === 'attend' ? 'attention:' : a.do.replace('-', ' '), a.words ? `“${a.words}”` : a.on?.replaceAll('-', ' '), a.do === 'count' && a.count ? `1–${a.count}` : ''].filter(Boolean).join(' ');
const breathOf = (beat) => beat.find((a) => trackOf(a) === 'breath');

function strip(stage, y) {
  const inner = W - PAD * 2, out = [];
  const beats = stage.beats ?? [[]];
  const weigh = (b) => { const a = breathOf(b); return a ? [a.seconds ?? a.count ?? 1].flat()[0] : 0.6 * Math.max(1, ...beats.map((x) => [breathOf(x)?.seconds ?? 1].flat()[0])) * 0.75; };
  const total = beats.reduce((t, b) => t + weigh(b), 0);
  const through = stage.throughout ?? [];
  const still = !beats.some(breathOf);
  let x = PAD, level = ['out'].includes(breathOf(beats[0])?.do) ? 1 : 0;
  const cells = beats.map((b) => {
    const a = breathOf(b), w = (weigh(b) / total) * inner, from = level;
    if (a?.via !== 'closed') level = { in: 1, out: 0 }[a?.do] ?? level; // no air moves against a closed throat
    const c = { b, a, x, w, from, to: level };
    x += w;
    return c;
  });
  const top = y + 6, h = still ? 14 : LINE, at = (l) => (top + (1 - l) * h).toFixed(1);
  if (still) {
    const n = 7, step = inner / n;
    out.push(`<path class="let" d="M ${PAD} ${top + h / 2} ${Array.from({ length: n }, () => `q ${step / 4} -9 ${step / 2} 0 t ${step / 2} 0`).join(' ')}"/>`);
  } else {
    out.push(`<path class="area" d="M ${PAD} ${top + h} ${cells.map((c) => `L ${c.x.toFixed(1)} ${at(c.from)} L ${(c.x + c.w).toFixed(1)} ${at(c.to)}`).join(' ')} L ${W - PAD} ${top + h} Z"/>`);
    out.push(`<path class="line" d="M ${PAD} ${at(cells[0].from)} ${cells.map((c) => `L ${(c.x + c.w).toFixed(1)} ${at(c.to)}`).join(' ')}"/>`);
    for (const c of cells) if (c.a) out.push(`<text class="b" x="${(c.x + c.w / 2).toFixed(1)}" y="${top + h + 14}">${c.a.do}${c.a.seconds ? ` ${range(c.a.seconds)}s` : c.a.count ? ` ${range(c.a.count)}` : ''}${c.a.until ? ' · until ' + esc(c.a.until.replaceAll('-', ' ')) : ''}</text>`);
  }
  let row = top + h + (still ? 6 : 22);
  const bar = (acts, bx, bw, track) => {
    const text = [];
    for (const a of acts) { const l = text.at(-1); if (l && l.do === a.do && a.on) l.s += `, ${a.on.replaceAll('-', ' ')}`; else text.push({ do: a.do, s: label(a) }); }
    let s = text.map((t) => t.s).join(' · ');
    const fits = Math.floor((bw - 4) / 5.4);
    if (s.length > fits) s = `${s.slice(0, fits - 1).trimEnd()}…`;
    out.push(`<rect class="${track}" x="${(bx + 1).toFixed(1)}" y="${row}" width="${(bw - 2).toFixed(1)}" height="${ROW - 4}" rx="5"/><text class="t" x="${(bx + bw / 2).toFixed(1)}" y="${row + 13}">${esc(s)}</text>`);
  };
  for (const track of ['mind', 'voice', 'body']) {
    const all = through.filter((a) => trackOf(a) === track);
    if (all.length) { bar(all, PAD, inner, track); row += ROW; }
    const own = cells.map((c) => [c, c.b.filter((a) => trackOf(a) === track)]).filter(([, as]) => as.length);
    if (own.length) { for (const [c, as] of own) bar(as, c.x, c.w, track); row += ROW; }
  }
  const tail = [stage.repeat && `× ${range(stage.repeat)}`, stage.minutes && `${range(stage.minutes)} min`, stage.seconds && `${range(stage.seconds)} s`, stage.until && `until ${words[stage.until].say}`].filter(Boolean).join(' · ');
  if (tail) { out.push(`<text class="m" x="${W - PAD}" y="${row + 10}" text-anchor="end">${esc(tail)}</text>`); row += 15; }
  return { svg: out.join('\n'), y: row + 6 };
}

export function draw(stages, title) {
  let y = 0;
  const parts = stages.map((s, i) => { const r = strip(s, y); const rule = i ? `<line class="rule" x1="${PAD}" x2="${W - PAD}" y1="${y}" y2="${y}"/>\n` : ''; y = r.y; return rule + r.svg; });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}" role="img" aria-label="${esc(title)}">
<style>
text{font:500 11px system-ui,sans-serif;text-anchor:middle;fill:#163c38}.m{text-anchor:end;fill:#6b6454}.b{font-weight:600}.t{fill:#1b1b17}
.line{fill:none;stroke:#963e23;stroke-width:2.4;stroke-linejoin:round}.area{fill:#963e23;opacity:.1}.let{fill:none;stroke:#963e23;stroke-width:1.4;opacity:.7}.rule{stroke:#c9c0a6}
.mind{fill:#dfe6f5}.voice{fill:#efe0f3}.body{fill:#dcecdd}
@media (prefers-color-scheme:dark){text{fill:#dfe9e6}.m{fill:#b6ae9b}.t{fill:#f3f1ea}.line,.let{stroke:#e58a6c}.area{fill:#e58a6c}.rule{stroke:#4a4638}.mind{fill:#2b3a5c}.voice{fill:#4b2f55}.body{fill:#26472b}}
</style>
${parts.join('\n')}
</svg>
`;
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'drawings');
mkdirSync(dir, { recursive: true });
for (const [slug, p] of Object.entries(practices)) writeFileSync(path.join(dir, `${slug}.svg`), draw(p.guide.stages, `${p.names[0].text}: what the breath, mind, voice and body do together`));
