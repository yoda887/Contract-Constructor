import type { ContractDocument } from '../types';
import { isSameField } from './clauseFields';
import { questionFillsField } from './questions';
import { isContractFieldVariable } from './contractFields';
import { extractAllVariablesFromDocument, isPartyRoleVariable, type VariableDescriptor } from './variableResolver';

const filled = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== '';

/** Without the translation that the contract does not show: its fields cannot be seen in the text. */
function shownLanguages(doc: ContractDocument): ContractDocument {
  if (doc.bilingual) return doc;
  return {
    ...doc,
    clauses: doc.clauses.map((c) => ({
      ...c,
      titleEn: c.titleRu ? '' : c.titleEn,
      titleUk: c.titleRu ? '' : c.titleUk,
      contentEn: c.contentRu ? '' : c.contentEn,
      contentUk: c.contentRu ? '' : c.contentUk,
    })),
  };
}

/** "[14]", "[31.12.2027]": the field is named by its usual value, so without an answer it is not blank. */
export const isOwnValue = (key: string) => /^\d[\d\s.,/%-]*$/.test(key);

/**
 * Fields of the text that are filled in directly: not by a question and not from the contract
 * details or the parties. Case forms of one field ("Товар", "Товару") are one field,
 * unless a form has a value of its own.
 */
export function fieldsToFill(doc: ContractDocument): VariableDescriptor[] {
  const result: VariableDescriptor[] = [];
  // Without the values: a field that has one would be taken for a party role
  const unfilledDoc = { ...doc, customVariables: {} };
  extractAllVariablesFromDocument(shownLanguages(doc)).forEach((v) => {
    if (v.clauseCount === 0 || isContractFieldVariable(v.key) || isPartyRoleVariable(v.key, unfilledDoc)) return;
    if (doc.questionnaire.some((q) => questionFillsField(q, v.key))) return;
    if (!filled(doc.customVariables[v.key]) && result.some((shown) => isSameField(shown.key, v.key))) return;
    result.push(v);
  });
  return result;
}

export type FillingSection = 'general' | 'parties' | 'questions' | 'fields';

/** How much is left to fill in each section of the questionnaire. */
export function countUnfilled(doc: ContractDocument, qaAnswers: Record<string, unknown>): Record<FillingSection, number> {
  const empty = (values: unknown[]) => values.filter((v) => !filled(v)).length;
  return {
    general: empty([doc.title, doc.date, doc.city]),
    parties: empty([doc.partyA.name, doc.partyB.name]),
    // A switch that was never touched means "no", so it is not missing
    questions: empty(doc.questionnaire.filter((q) => q.type !== 'boolean').map((q) => qaAnswers[q.id])),
    fields: empty(fieldsToFill(doc).filter((v) => !isOwnValue(v.key)).map((v) => v.currentValue)),
  };
}
