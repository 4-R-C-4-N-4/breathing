import Ajv2020Ctor from 'ajv/dist/2020.js';
import addFormatsFn from 'ajv-formats';
import { readFileSync } from 'node:fs';

// ajv's ESM/CJS interop types are inconsistent across versions; the runtime
// default export is always the constructor/function, so cast once here.
const Ajv2020 = Ajv2020Ctor as unknown as new (opts?: object) => import('ajv').default;
const addFormats = addFormatsFn as unknown as (ajv: import('ajv').default) => void;

type Validator = ((data: unknown) => boolean) & { errors?: unknown };
type Schema = Record<string, any>;

const cache = new Map<string, unknown>();
function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

const load = (name: string): Schema => once(name, () => JSON.parse(readFileSync(new URL(`../../format/0.3/${name}`, import.meta.url), 'utf8')));

function compile(name: string): Validator {
  return once(`compiled ${name}`, () => {
    const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true, verbose: true });
    addFormats(ajv);
    return ajv.compile(load(name)) as unknown as Validator;
  });
}

/** Compiles (once, lazily) and returns the validator for the full portable bundle. */
export const getBundleValidator = () => compile('bundle.schema.json');

/** The validator for one file in data/practices. */
export const getPracticeValidator = () => compile('practice.schema.json');

/** Puts a record's keys in the order the schema declares them, so equal records give equal bytes. */
export function canonical<T>(kind: string, record: T): T {
  const defs = load('bundle.schema.json').$defs;
  const order = (schema: Schema | undefined, value: any): any => {
    const at = schema?.$ref ? defs[schema.$ref.split('/').at(-1)!] : schema;
    if (Array.isArray(value)) return value.map((v) => order(at?.items, v));
    if (!value || typeof value !== 'object') return value;
    const options: Schema[] = at?.oneOf?.every((o: Schema) => o.properties?.kind) || at?.anyOf ? (at.oneOf ?? at.anyOf) : [at ?? {}];
    const fit = options.find((o) => o.properties && Object.keys(value).every((k) => k in o.properties)
      && (!o.properties.kind?.enum || o.properties.kind.enum.includes(value.kind))) ?? options[0];
    const keys = Object.keys(fit?.properties ?? {});
    const rank = (k: string) => (keys.includes(k) ? keys.indexOf(k) : keys.length);
    return Object.fromEntries(Object.keys(value).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))
      .map((k) => [k, order(fit?.properties?.[k], value[k])]));
  };
  return order(defs[kind], record);
}
