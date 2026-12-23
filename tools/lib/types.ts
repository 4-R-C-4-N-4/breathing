export type RecordKind =
  | 'sources'
  | 'passages'
  | 'techniques'
  | 'patterns'
  | 'prescriptions'
  | 'findings';

export const RECORD_KINDS: RecordKind[] = [
  'sources',
  'passages',
  'techniques',
  'patterns',
  'prescriptions',
  'findings',
];

export type Review =
  | { status: 'draft'; collector: string }
  | {
      status: 'reviewed';
      collector: string;
      reviewer: string;
      date: string;
      revision: string;
    };

export interface AuthoredRecord {
  kind: RecordKind;
  id: string;
  filePath: string;
  record: Record<string, unknown>;
  review: Review;
}

export interface ValidationIssue {
  file: string;
  field: string;
  reason: string;
}

export class ValidationFailure extends Error {
  issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(
      issues.length === 0
        ? 'validation failed'
        : issues
            .map((i) => `${i.file} [${i.field}]: ${i.reason}`)
            .join('\n')
    );
    this.name = 'ValidationFailure';
    this.issues = issues;
  }
}

export interface Bundle {
  formatVersion: '0.1';
  edition: string;
  mode: 'fixture' | 'catalog';
  sources: Record<string, unknown>[];
  passages: Record<string, unknown>[];
  techniques: Record<string, unknown>[];
  patterns: Record<string, unknown>[];
  prescriptions: Record<string, unknown>[];
  findings: Record<string, unknown>[];
}
