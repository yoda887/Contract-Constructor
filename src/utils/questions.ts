import { QuestionnaireAnswer } from '../types';
import { isSameField, normalizeVariableRef } from './clauseFields';

export interface QuestionDraft {
  label: string;
  type?: QuestionnaireAnswer['type'];
  /** Variable name as typed, with or without brackets. Case is kept. */
  affectsVariable?: string;
  /** Options of a `select` question, one per line. */
  options?: string;
  affectsClauseId?: string;
}

export const QUESTION_TYPE_LABELS: Record<QuestionnaireAnswer['type'], string> = {
  text: 'Текст',
  number: 'Число',
  boolean: 'Так / Ні',
  date: 'Дата',
  select: 'Вибір зі списку',
};

/** One option per line, so that an option can have a comma ("0,5%"). Blank and repeated lines are dropped. */
export function parseQuestionOptions(raw?: string): string[] {
  return [...new Set((raw || '').split('\n').map((s) => s.trim()).filter(Boolean))];
}

/**
 * Builds a questionnaire question from form input. Used by every place that
 * creates or edits a question, so all of them behave the same way:
 * - the variable name keeps the case the user typed (lookups are case-insensitive);
 * - a new question has no preset answer, so it shows as unanswered;
 * - editing keeps the existing answer unless the question type changes.
 */
export function buildQuestion(draft: QuestionDraft, previous?: QuestionnaireAnswer): QuestionnaireAnswer {
  const type = draft.type || 'text';
  const keepValue = previous && previous.type === type;
  const options = type === 'select' ? parseQuestionOptions(draft.options) : undefined;
  return {
    id: previous?.id ?? `q-${Date.now()}`,
    label: draft.label.trim(),
    type,
    value: keepValue ? previous.value : type === 'boolean' ? undefined : '',
    affectsVariable: normalizeVariableRef(draft.affectsVariable) || undefined,
    options,
    affectsClauseId: draft.affectsClauseId || undefined,
  };
}

/** True if the question fills this field of the text ("Товар" also fills "[Товару]"). */
export function questionFillsField(q: QuestionnaireAnswer, fieldName: string): boolean {
  return Boolean(q.affectsVariable) && isSameField(q.affectsVariable!, fieldName);
}

/** A field value from the contract text as an answer of the question's type. */
export function answerFromText(q: QuestionnaireAnswer, text: string): string | number | boolean {
  if (q.type === 'boolean') return /^(true|так|да)$/i.test(text.trim());
  if (q.type !== 'number') return text;
  const number = parseFloat(text.replace(/\s/g, '').replace(',', '.'));
  return Number.isNaN(number) ? '' : number;
}
