import type { RecordKind } from './types.js';

type Rec = Record<string, any>;
export interface Ref { field: string; id: string; kind: RecordKind }

function timingRefs(timing: Rec | undefined, at: string): Ref[] {
  const out: Ref[] = [];
  if (timing?.passageId) out.push({ field: `${at}.passageId`, id: timing.passageId, kind: 'passages' });
  for (const [where, ids] of [[at, timing?.passageIds], [`${at}.ratio`, timing?.ratio?.passageIds]] as const) {
    for (const [i, id] of (ids ?? []).entries()) out.push({ field: `${where}.passageIds[${i}]`, id, kind: 'passages' });
  }
  return out;
}

/** Every record a prescription points at. The validator, review gate and exporter all use this list. */
export function prescriptionRefs(rx: Rec): Ref[] {
  const out: Ref[] = [
    { field: 'techniqueId', id: rx.techniqueId, kind: 'techniques' },
    { field: 'passageId', id: rx.passageId, kind: 'passages' },
  ];
  if (rx.patternId) out.push({ field: 'patternId', id: rx.patternId, kind: 'patterns' });
  out.push(...timingRefs(rx.timing, 'timing'));
  for (const part of ['duration', 'repetitions', 'schedule']) {
    const id = rx.session?.[part]?.passageId;
    if (id) out.push({ field: `session.${part}.passageId`, id, kind: 'passages' });
  }
  for (const [i, s] of (rx.stages ?? []).entries()) {
    out.push({ field: `stages[${i}].patternId`, id: s.patternId, kind: 'patterns' }, ...timingRefs(s.timing, `stages[${i}].timing`));
    if (s.repetitions) out.push({ field: `stages[${i}].repetitions.passageId`, id: s.repetitions.passageId, kind: 'passages' });
  }
  for (const [i, o] of (rx.omissions ?? []).entries()) out.push({ field: `omissions[${i}].passageId`, id: o.passageId, kind: 'passages' });
  return out;
}
