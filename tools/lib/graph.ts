import type { Bundle, ValidationIssue } from './types.js';

type Kind = keyof Pick<
  Bundle,
  'sources' | 'passages' | 'techniques' | 'patterns' | 'prescriptions' | 'findings'
>;

const KINDS: Kind[] = ['sources', 'passages', 'techniques', 'patterns', 'prescriptions', 'findings'];

/**
 * Structural graph checks beyond JSON Schema: global ID uniqueness, referential
 * integrity (dangling or wrong-kind links) and null-pattern provenance.
 * Pure function of the bundle; no file I/O, no side effects.
 */
export function checkGraph(bundle: Bundle): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const idToKind = new Map<string, Kind>();
  const byKindById = new Map<Kind, Map<string, Record<string, unknown>>>();

  for (const kind of KINDS) {
    const map = new Map<string, Record<string, unknown>>();
    byKindById.set(kind, map);
    for (const record of bundle[kind] ?? []) {
      const id = record.id as string;
      if (idToKind.has(id)) {
        issues.push({
          file: `${kind}/${id}`,
          field: 'id',
          reason: `duplicate ID also used by ${idToKind.get(id)}/${id}`,
        });
      } else {
        idToKind.set(id, kind);
      }
      map.set(id, record);
    }
  }

  function checkRef(fromFile: string, field: string, refId: unknown, wantKind: Kind) {
    if (typeof refId !== 'string') return;
    const actualKind = idToKind.get(refId);
    if (!actualKind) {
      issues.push({ file: fromFile, field, reason: `dangling reference to '${refId}'` });
    } else if (actualKind !== wantKind) {
      issues.push({
        file: fromFile,
        field,
        reason: `reference '${refId}' resolves to ${actualKind}, expected ${wantKind}`,
      });
    }
  }

  for (const passage of bundle.passages ?? []) {
    checkRef(`passages/${passage.id}`, 'sourceId', passage.sourceId, 'sources');
  }

  for (const technique of bundle.techniques ?? []) {
    const names = (technique.names as Record<string, unknown>[]) ?? [];
    for (const [i, name] of names.entries()) {
      const file = `techniques/${technique.id}`;
      if (name.passageId !== undefined) {
        checkRef(file, `names[${i}].passageId`, name.passageId, 'passages');
      }
      if (name.prescriptionId !== undefined) {
        checkRef(file, `names[${i}].prescriptionId`, name.prescriptionId, 'prescriptions');
        const rx = byKindById.get('prescriptions')?.get(name.prescriptionId as string);
        if (rx && rx.techniqueId !== technique.id) {
          issues.push({
            file,
            field: `names[${i}].prescriptionId`,
            reason: `scoped name points to a prescription belonging to a different technique ('${rx.techniqueId}')`,
          });
        }
      }
    }
  }

  for (const rx of bundle.prescriptions ?? []) {
    const file = `prescriptions/${rx.id}`;
    checkRef(file, 'techniqueId', rx.techniqueId, 'techniques');
    checkRef(file, 'passageId', rx.passageId, 'passages');
    if (rx.patternId === null) {
      if (typeof rx.unmappedReason !== 'string' || rx.unmappedReason.trim() === '') {
        issues.push({
          file,
          field: 'unmappedReason',
          reason: 'patternId is null and requires a non-empty unmappedReason',
        });
      }
    } else {
      checkRef(file, 'patternId', rx.patternId, 'patterns');
    }
    const timing = rx.timing as Record<string, unknown> | undefined;
    if (timing && (timing.kind === 'fixed-ms' || timing.kind === 'ratio')) {
      const values = (timing.values as unknown[]) ?? [];
      const passageIds = (timing.passageIds as unknown[]) ?? [];
      if (values.length !== passageIds.length) {
        issues.push({
          file,
          field: 'timing',
          reason: `timing.values (${values.length}) and timing.passageIds (${passageIds.length}) must align one-to-one`,
        });
      }
      for (const [i, pid] of passageIds.entries()) {
        checkRef(file, `timing.passageIds[${i}]`, pid, 'passages');
      }
    } else if (timing && timing.kind === 'variable') {
      checkRef(file, 'timing.passageId', timing.passageId, 'passages');
    }
    const session = rx.session as Record<string, unknown> | undefined;
    for (const part of ['duration', 'repetitions'] as const) {
      const value = session?.[part] as Record<string, unknown> | null | undefined;
      if (value && value.passageId !== undefined) {
        checkRef(file, `session.${part}.passageId`, value.passageId, 'passages');
      }
    }
  }

  for (const finding of bundle.findings ?? []) {
    const file = `findings/${finding.id}`;
    checkRef(file, 'prescriptionId', finding.prescriptionId, 'prescriptions');
    checkRef(file, 'passageId', finding.passageId, 'passages');
  }

  return issues;
}
