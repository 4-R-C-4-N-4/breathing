import Ajv2020Ctor from 'ajv/dist/2020.js';
import addFormatsFn from 'ajv-formats';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// ajv's ESM/CJS interop types are inconsistent across versions; the runtime
// default export is always the constructor/function, so cast once here.
const Ajv2020 = Ajv2020Ctor as unknown as new (opts?: object) => import('ajv').default;
const addFormats = addFormatsFn as unknown as (ajv: import('ajv').default) => void;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../../format/0.2/bundle.schema.json');

let bundleValidatorCache: ((data: unknown) => boolean) & { errors?: unknown } | null = null;
let ajvInstance: InstanceType<typeof Ajv2020> | null = null;

function getAjv() {
  if (!ajvInstance) {
    ajvInstance = new Ajv2020({ allErrors: true, strict: true });
    addFormats(ajvInstance);
  }
  return ajvInstance;
}

export function loadSchema(): Record<string, unknown> {
  return JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
}

/** Compiles (once, lazily) and returns the validator for the full portable bundle. */
export function getBundleValidator() {
  if (!bundleValidatorCache) {
    const ajv = getAjv();
    bundleValidatorCache = ajv.compile(loadSchema()) as never;
  }
  return bundleValidatorCache!;
}

const recordValidatorCache = new Map<string, (data: unknown) => boolean>();
const BUNDLE_URI = 'urn:breathmark:0.2:bundle';

/** Compiles (once, lazily) and returns a validator for a single record of the given kind. */
export function getRecordValidator(kind: string) {
  const cached = recordValidatorCache.get(kind);
  if (cached) return cached;
  const schema = loadSchema();
  const defs = (schema as { $defs: Record<string, unknown> }).$defs;
  if (!defs[kind]) throw new Error(`Unknown record kind: ${kind}`);
  const ajv = getAjv();
  if (!ajv.getSchema(BUNDLE_URI)) {
    ajv.addSchema(schema, BUNDLE_URI);
  }
  const validator = ajv.getSchema(`${BUNDLE_URI}#/$defs/${kind}`);
  if (!validator) throw new Error(`Could not resolve validator for kind: ${kind}`);
  const wrapped = (data: unknown) => {
    const ok = validator(data);
    (wrapped as { errors?: unknown }).errors = validator.errors;
    return ok as boolean;
  };
  recordValidatorCache.set(kind, wrapped);
  return wrapped;
}
