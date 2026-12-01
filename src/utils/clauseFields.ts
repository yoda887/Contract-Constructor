import { Clause, QuestionnaireAnswer } from '../types';

export interface OrphanedQuestionInfo {
  question: QuestionnaireAnswer;
  missingField: string;
}

/**
 * Strips optional square brackets around a variable reference and trims whitespace.
 */
export function normalizeVariableRef(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/^\[+|\]+$/g, '').trim();
}

/**
 * Extracts editable placeholder fields `[...]` from raw ClauseBuddy / web clause text.
 * Excludes:
 * - cross-references `[ref:...]` and legacy `[#...]`
 * - inline choice variants `[a|b]` (containing `|`)
 * - empty brackets `[]`
 */
export function extractClauseVariablesFromText(text?: string | null): string[] {
  if (!text || typeof text !== 'string') return [];

  const regex = /\[([^\[\]]+)\]/g;
  const seen = new Set<string>();
  const result: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    // Exclude cross-references: [ref:...] or [#...]
    if (/^ref\s*:/i.test(raw) || raw.startsWith('#')) continue;
    // Exclude choice variants: [a|b]
    if (raw.includes('|')) continue;

    if (!seen.has(raw)) {
      seen.add(raw);
      result.push(raw);
    }
  }

  return result;
}

/**
 * Computes clause fields strictly from text (`titleRu`, `titleEn`, `contentRu`, `contentEn`,
 * plus optional `titleUk`, `contentUk`). Never uses stored `clause.variables` as source of truth.
 */
export function extractClauseVariablesFromClause(clause?: Partial<Clause> | null): string[] {
  if (!clause) return [];

  const parts = [
    clause.titleRu,
    clause.contentRu,
    clause.titleEn,
    clause.contentEn,
    clause.titleUk,
    clause.contentUk,
  ];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of parts) {
    for (const field of extractClauseVariablesFromText(part)) {
      if (!seen.has(field)) {
        seen.add(field);
        result.push(field);
      }
    }
  }

  return result;
}

/**
 * Checks whether a single question references a variable field that no longer exists
 * in the clause (or document) text. Safe against malformed or missing data.
 */
export function isQuestionFieldMissing(
  question: QuestionnaireAnswer | null | undefined,
  availableFields: string[] | null | undefined
): boolean {
  if (!question || typeof question.affectsVariable !== 'string') return false;
  const target = normalizeVariableRef(question.affectsVariable);
  if (!target) return false;

  const lowerFields = new Set(
    (availableFields || [])
      .filter((f): f is string => typeof f === 'string')
      .map((f) => normalizeVariableRef(f).toLowerCase())
      .filter(Boolean)
  );

  return !lowerFields.has(target.toLowerCase());
}

/**
 * Returns all questions referencing fields that are no longer present in the clause text.
 * Never throws on malformed/missing inputs.
 */
export function findOrphanedQuestions(
  questions: QuestionnaireAnswer[] | null | undefined,
  availableFields: string[] | null | undefined
): OrphanedQuestionInfo[] {
  if (!Array.isArray(questions) || questions.length === 0) return [];

  const lowerFields = new Set(
    (availableFields || [])
      .filter((f): f is string => typeof f === 'string')
      .map((f) => normalizeVariableRef(f).toLowerCase())
      .filter(Boolean)
  );

  const orphaned: OrphanedQuestionInfo[] = [];
  for (const q of questions) {
    if (!q || typeof q !== 'object' || typeof q.affectsVariable !== 'string') continue;
    const target = normalizeVariableRef(q.affectsVariable);
    if (!target) continue;
    if (!lowerFields.has(target.toLowerCase())) {
      orphaned.push({ question: q, missingField: target });
    }
  }

  return orphaned;
}
