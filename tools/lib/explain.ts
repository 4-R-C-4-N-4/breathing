// Turns schema errors into one line an author can act on.
type AjvError = { keyword: string; instancePath: string; message?: string; params: any; data?: unknown; parentSchema?: any };

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const SYNONYMS: Record<string, string> = { inhale: 'in', exhale: 'out', retain: 'hold', pause: 'hold', note: 'detail', cue: 'detail', duration: 'seconds' };

/** The closest known word, when it is close enough to be a slip. */
export function nearest(word: string, known: Iterable<string>): string | null {
  const all = [...known];
  if (all.includes(SYNONYMS[word])) return SYNONYMS[word];
  const plain = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, ' ');
  let best: string | null = null;
  let least = Math.max(1, Math.floor(word.length / 3)) + 1;
  for (const k of all) {
    const starts = word.length > 3 && (plain(k).startsWith(`${plain(word)} `) || plain(word).startsWith(`${plain(k)} `));
    const d = starts ? 1 : distance(plain(word), plain(k));
    if (d < least) { best = k; least = d; }
  }
  return best;
}

export const didYouMean = (word: string, known: Iterable<string>) => {
  const k = nearest(word, known);
  return k ? ` Did you mean "${k}"?` : '';
};

/** `/versions/0/phases/1/via` reads better as `versions[0].phases[1].via`. */
export function fieldPath(pointer: string): string {
  return pointer.split('/').slice(1).map((p) => (/^\d+$/.test(p) ? `[${p}]` : `.${p}`)).join('').replace(/^\./, '') || '(root)';
}

function reason(e: AjvError): string {
  const { keyword, params, data, parentSchema } = e;
  if (keyword === 'additionalProperties') {
    const key = params.additionalProperty;
    const known = Object.keys(parentSchema?.properties ?? {}).filter((k) => k !== '$schema');
    return `unknown field "${key}".${didYouMean(key, known) || ` Known fields: ${known.join(', ')}.`}`;
  }
  if (keyword === 'enum') return `${JSON.stringify(data)} is not one of: ${params.allowedValues.join(', ')}.${typeof data === 'string' ? didYouMean(data, params.allowedValues) : ''}`;
  if (keyword === 'required') return `"${params.missingProperty}" is missing.`;
  if (keyword === 'type' && [params.type].flat().includes('array') && /number|integer/.test(String(params.type))) return `${JSON.stringify(data)} should be a number, or [from, to] for a range.`;
  if (keyword === 'type') return `${JSON.stringify(data)} should be ${[params.type].flat().join(' or ')}.`;
  if (keyword === 'pattern' && params.pattern === '\\S') return 'should not be empty.';
  if (keyword === 'pattern' && params.pattern.startsWith('^[a-z][a-z0-9-]*')) return `"${data}" should be lowercase letters, digits and hyphens.`;
  return `${e.message ?? 'does not fit the schema'}.`;
}

export function explain(errors: unknown): { field: string; reason: string }[] {
  return ((errors as AjvError[]) ?? [])
    .filter((e) => !['oneOf', 'anyOf', 'if'].includes(e.keyword))
    .map((e) => ({ field: fieldPath(e.instancePath), reason: reason(e) }));
}
