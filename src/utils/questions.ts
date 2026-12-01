import { QuestionnaireAnswer } from '../types';
import { normalizeVariableRef } from './clauseFields';

export interface QuestionDraft {
  label: string;
  type?: QuestionnaireAnswer['type'];
  /** Variable name as typed, with or without brackets. Case is kept. */
  affectsVariable?: string;
  /** Comma-separated options for a `select` question. */
  options?: string;
  affectsClauseId?: string;
}

/** Splits "а, б, , в" into ["а", "б", "в"]. */
export function parseQuestionOptions(raw?: string): string[] {
  return (raw || '').split(',').map((s) => s.trim()).filter(Boolean);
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
