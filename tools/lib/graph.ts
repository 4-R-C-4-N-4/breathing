import type { Bundle, ValidationIssue } from './types.js';
import { prescriptionRefs } from './refs.js';
import { didYouMean } from './explain.js';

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
      issues.push({ file: fromFile, field, reason: `no such ${wantKind.slice(0, -1)}: '${refId}'.${didYouMean(refId, [...idToKind].filter(([, k]) => k === wantKind).map(([id]) => id))}` });
    } else if (actualKind !== wantKind) {
      issues.push({
        file: fromFile,
        field,
        reason: `reference '${refId}' resolves to ${actualKind}, expected ${wantKind}`,
      });
    }
  }

  const mechanics = new Map<string, unknown>();
  for(const p of bundle.patterns){
    const key=JSON.stringify((p.phases as Record<string, unknown>[]).map(x=>[x.action,x.route,x.sound]));
    if(mechanics.has(key)) issues.push({file:`patterns/${p.id}`,field:'phases',reason:`same mechanics as '${mechanics.get(key)}'. Use that one`});
    else mechanics.set(key,p.id);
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

  function checkTiming(file: string, field: string, use: any, patternId: unknown) {
    const phases = byKindById.get('patterns')?.get(patternId as string)?.phases as unknown[] | undefined;
    const { timing } = use;
    const aligned = [[field, timing?.kind === 'by-phase' ? timing.phases : null], [field.replace(/timing$/, 'phaseDetails'), use.phaseDetails]] as const;
    for (const [at, list] of aligned) {
      if (list && list.length !== phases?.length) issues.push({ file, field: at, reason: `${list.length} entries for a pattern of ${phases?.length ?? 0} phases` });
    }
    for (const amount of timing?.kind === 'by-phase' ? timing.phases : []) {
      if (amount?.max !== undefined && amount.max <= amount.value) issues.push({ file, field, reason: 'max must be larger than value' });
    }
    const vectors = [[field, timing?.values ? timing : null], [`${field}.ratio`, timing?.ratio]] as const;
    for (const [at, vector] of vectors) {
      if (!vector) continue;
      const { values, passageIds } = vector;
      if (values.length !== passageIds.length || values.length !== phases?.length) {
        issues.push({ file, field: at, reason: `values (${values.length}) and passageIds (${passageIds.length}) must match the pattern's phases (${phases?.length ?? 0})` });
      }
    }
  }

  for (const rx of bundle.prescriptions ?? []) {
    const file = `prescriptions/${rx.id}`;
    const fail = (field: string, reason: string) => issues.push({ file, field, reason });
    for (const ref of prescriptionRefs(rx)) checkRef(file, ref.field, ref.id, ref.kind);
    const timing = rx.timing as Record<string, unknown>;
    const stages = rx.stages as Record<string, any>[] | undefined;
    if (stages) {
      if (rx.patternId !== null) fail('patternId', 'a staged version keeps its patterns in stages; patternId must be null');
      for (const [i, s] of stages.entries()) checkTiming(file, `stages[${i}].timing`, s, s.patternId);
    }
    const drawn = rx.patternId !== null || !!stages;
    if (!drawn && !rx.unmappedReason) fail('unmappedReason', 'no pattern or stages: requires a non-empty unmappedReason');
    if (drawn && rx.unmappedReason) fail('unmappedReason', 'only for versions with no pattern and no stages');
    if (rx.patternId === null && rx.phaseDetails) fail('phaseDetails', 'belongs next to the pattern it describes');
    for (const [field, q] of Object.entries(rx.session as Record<string, any>)) {
      if (q?.max !== undefined && q.max <= q.value) fail(`session.${field}`, 'max must be larger than value');
    }
    if (!drawn && rx.omissions) fail('omissions', 'only for a version with a pattern or stages');
    if (rx.patternId === null && timing.kind !== 'unspecified') fail('timing', 'without a single pattern, timing must be unspecified');
    if (rx.regulation === 'observed' && (!drawn || timing.kind !== 'unspecified' || stages)) {
      fail('regulation', 'an observed breath needs one pattern and unspecified timing');
    }
    if (rx.patternId !== null) checkTiming(file, 'timing', rx, rx.patternId);
  }

  for (const finding of bundle.findings ?? []) {
    const file = `findings/${finding.id}`;
    checkRef(file, 'prescriptionId', finding.prescriptionId, 'prescriptions');
    checkRef(file, 'passageId', finding.passageId, 'passages');
  }

  return issues;
}
