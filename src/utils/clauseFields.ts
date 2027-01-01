import { fieldsOf } from './clauseSyntax';
import { stemsMatch } from './variableResolver';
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
  // Разбор как в Word-надстройке (clauseSyntax.scanBrackets): вложенные скобки
  // [Компанія[ТОВ|ПАТ]] — одно поле с вариантами, а не два поля
  return fieldsOf(text, false).filter((w) => !/^ref\s*:/i.test(w));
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

/** True if both names mean one field: letter case and case endings do not matter ("Товар" and "Товару"). */
export function isSameField(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase() || stemsMatch(a, b);
}

/** Puts the forms of one field together: [["Товар", "Товару"], ["Ціна"]]. */
export function groupFields(fields: string[]): string[][] {
  const groups: string[][] = [];
  fields.forEach((field) => {
    const group = groups.find((g) => isSameField(g[0], field));
    if (group) group.push(field);
    else groups.push([field]);
  });
  return groups;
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

  return !(availableFields || []).some((f) => typeof f === 'string' && isSameField(target, normalizeVariableRef(f)));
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

  return questions
    .filter((q) => isQuestionFieldMissing(q, availableFields))
    .map((q) => ({ question: q, missingField: normalizeVariableRef(q.affectsVariable) }));
}
