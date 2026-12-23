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

  const mechanics = new Set<string>();
  for(const p of bundle.patterns){
    const key=JSON.stringify((p.phases as Record<string, unknown>[]).map(x=>[x.action,x.route,x.sound]));
    if(mechanics.has(key)) issues.push({file:`patterns/${p.id}`,field:'phases',reason:'duplicate pattern'});
    mechanics.add(key);
  }
  for(const s of bundle.sources){
    if(s.kind==='paper'&&!s.doi&&!s.doiReason) issues.push({file:`sources/${s.id}`,field:'doi',reason:'paper requires DOI or explanation'});
  }
  for (const passage of bundle.passages ?? []) {
    checkRef(`passages/${passage.id}`, 'sourceId', passage.sourceId, 'sources');
  }

  for (const technique of bundle.techniques ?? []) {
    const names = (technique.names as Record<string, unknown>[]) ?? [];
    for(const lang of new Set(names.map(n=>n.lang))){
      if(names.filter(n=>n.lang===lang&&n.role==='preferred').length!==1)
        issues.push({file:`techniques/${technique.id}`,field:'names',reason:`expected one preferred label for ${lang}`});
    }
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
    const pattern=byKindById.get('patterns')?.get(rx.patternId as string);
    if(rx.patternId===null && timing?.kind!=='unspecified') issues.push({file,field:'timing',reason:'unmapped timing must be unspecified'});
    if (timing && (timing.kind === 'fixed-ms' || timing.kind === 'ratio')) {
      const values = (timing.values as unknown[]) ?? [];
      const passageIds = (timing.passageIds as unknown[]) ?? [];
      if (values.length !== passageIds.length || values.length !== (pattern?.phases as unknown[])?.length) {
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
