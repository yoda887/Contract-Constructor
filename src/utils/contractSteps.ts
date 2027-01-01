import type { ContractDocument } from '../types';
import { extractAllVariablesFromDocument } from './variableResolver';

export const CONTRACT_STEPS = [
  'Загальна інформація',
  'Сторони договору',
  'Питання анкети',
  'Поля і змінні',
  'Перевірка і створення',
] as const;

/** Index of the preview, the last step. */
export const PREVIEW_STEP = CONTRACT_STEPS.length - 1;

const filled = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== '';

/** Which steps really have everything filled in. The preview itself is never "done". */
export function getCompletedSteps(doc: ContractDocument, qaAnswers: Record<string, unknown>): boolean[] {
  return [
    filled(doc.title) && filled(doc.date) && filled(doc.city),
    filled(doc.partyA.name) && filled(doc.partyB.name),
    // A switch that was never touched means "no", so it is not missing
    doc.questionnaire.every((q) => q.type === 'boolean' || filled(qaAnswers[q.id])),
    extractAllVariablesFromDocument(doc).every((v) => v.source !== 'direct' || filled(v.currentValue)),
    false,
  ];
}
