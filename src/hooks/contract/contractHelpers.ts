/**
 * Pure helpers and shared types for the contract editor hooks (no React state here).
 */
import { Clause, ContractDocument, QuestionnaireAnswer, SampleTemplate, TemplateDocumentDefaults } from '../../types';
import { generateContractId } from '../../services/firebaseService';
import { answerFromText, questionFillsField } from '../../utils/questions';

/**
 * Autosave state of the open contract:
 * - pristine: freshly created from a template, nothing to save yet
 * - dirty:    there are unsaved edits (save is scheduled)
 * - saving:   write in flight
 * - saved:    Firestore has the current version
 * - error:    last write failed (will retry on next edit or via retry)
 * - conflict: someone else changed or deleted the contract; autosave is paused until resolved
 * - readonly: the user has no write access
 */
export type ContractSaveStatus = 'pristine' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | 'readonly';

/** Another user's version of the open contract (null if they moved it to the trash or it is gone). */
export interface ContractConflict {
  remote: ContractDocument | null;
}

export const AUTOSAVE_DELAY_MS = 1500;
export const LAST_CONTRACT_KEY = 'contract-constructor:lastContractId';

export function readLastContractId(): string | null {
  try {
    return window.localStorage.getItem(LAST_CONTRACT_KEY);
  } catch {
    return null;
  }
}

export function writeLastContractId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(LAST_CONTRACT_KEY, id);
    else window.localStorage.removeItem(LAST_CONTRACT_KEY);
  } catch {
    // Storage can be unavailable (private mode, iframe) — not critical.
  }
}

export function errorMessage(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  try {
    const parsed = JSON.parse(err.message);
    return parsed?.error || err.message;
  } catch {
    return err.message;
  }
}

export function createBlankDocument(): ContractDocument {
  const blankParty = (shortName: string, role: string) => ({
    name: '',
    shortName,
    role,
    code: '',
    address: '',
    director: '',
    directorGenitive: '',
    bankAccount: '',
    bankName: '',
    mfo: '',
    email: '',
    phone: ''
  });
  return {
    id: generateContractId(),
    title: 'НОВИЙ ДОГОВІР',
    number: 'Б/Н',
    date: new Date().toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' }),
    city: 'м. Київ',
    partyA: blankParty('Сторона А', 'Постачальник'),
    partyB: blankParty('Сторона Б', 'Покупець'),
    clauses: [],
    customVariables: {},
    bilingual: false,
    includeTitleInClause: true,
    includeNumbering: true,
    bulletFormat: false,
    questionnaire: [],
    printTitle: true,
    showSystemPreamble: false,
    repeatingLists: {}
  };
}

/** Contract title without its number: set in the template or made from the template name. */
export function templateTitle(tpl: SampleTemplate): string {
  const own = tpl.defaultAnswers?.document?.title?.trim();
  if (own) return own;
  const name = tpl.name.toUpperCase();
  return /ДОГОВ[ІО]Р|КОНТРАКТ|УГОДА|СОГЛАШЕНИЕ/.test(name) ? name : `ДОГОВІР (${name})`;
}

/** Title of a new contract created from a template. */
export function contractTitleForTemplate(tpl: SampleTemplate, now: Date = new Date()): string {
  return `${templateTitle(tpl)} № ${now.getFullYear()}/01`;
}

/** Adds questions that are not yet present (by id); existing ones are kept as they are. */
function appendMissingQuestions(base: QuestionnaireAnswer[], extra: QuestionnaireAnswer[]): QuestionnaireAnswer[] {
  const result = [...base];
  extra.forEach((q) => {
    if (!result.some((existing) => existing.id === q.id)) result.push(q);
  });
  return result;
}

/**
 * Builds the content of a new contract from a template.
 * Clauses come from tpl.clauses (snapshot) or, if absent, from the library by tpl.clauseIds.
 *
 * The questionnaire and the text start out equal: a preset answer fills its field in the text,
 * and where the template already has a value for the field, that value becomes the answer.
 */
export function buildTemplateDraft(tpl: SampleTemplate, libraryClauses: Clause[]) {
  const clauses: Clause[] = [];
  if (tpl.clauses && tpl.clauses.length > 0) {
    clauses.push(...tpl.clauses);
  } else {
    (tpl.clauseIds || []).forEach((cid) => {
      const found = libraryClauses.find((c) => c.id === cid);
      if (found) clauses.push(found);
    });
  }

  const clauseQuestions = appendMissingQuestions([], clauses.flatMap((c) => c.questions || []));
  const questionnaire = appendMissingQuestions(tpl.questionnaire || [], clauseQuestions);

  const initialAnswers: Record<string, any> = {};
  const customVariables: Record<string, string> = { ...tpl.customVariables };
  const hasAnswer = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== '';
  questionnaire.forEach((q) => {
    if (isClauseSwitch(q)) {
      // The switch shows what the text really has, not a preset that may differ from it
      initialAnswers[q.id] = clauses.some((c) => isSwitchedClause(c, q));
      return;
    }
    const filled = Object.entries(customVariables).find(([name, value]) => hasAnswer(value) && questionFillsField(q, name));
    if (filled) {
      initialAnswers[q.id] = answerFromText(q, filled[1]);
    } else if (hasAnswer(q.value)) {
      initialAnswers[q.id] = q.value;
      if (q.affectsVariable) customVariables[q.affectsVariable] = String(q.value);
    }
  });

  return { clauses, questionnaire, initialAnswers, customVariables };
}

const DOCUMENT_DEFAULT_KEYS = [
  'city', 'partyA', 'partyB', 'bilingual', 'includeTitleInClause', 'includeNumbering',
  'bulletFormat', 'printTitle', 'showSystemPreamble', 'repeatingLists',
] as const;

/** A new contract (new id) as the template defines it, with the preset answers. */
export function buildContractFromTemplate(
  tpl: SampleTemplate,
  libraryClauses: Clause[]
): { document: ContractDocument; qaAnswers: Record<string, any> } {
  const blank = createBlankDocument();
  const { title: _title, ...defaults } = tpl.defaultAnswers?.document ?? {};
  const draft = buildTemplateDraft(tpl, libraryClauses);
  return {
    document: {
      ...blank,
      ...defaults,
      title: contractTitleForTemplate(tpl),
      partyA: { ...blank.partyA, ...defaults.partyA, role: tpl.partyARole },
      partyB: { ...blank.partyB, ...defaults.partyB, role: tpl.partyBRole },
      clauses: draft.clauses,
      questionnaire: draft.questionnaire,
      customVariables: draft.customVariables,
    },
    qaAnswers: draft.initialAnswers,
  };
}

/** The template as it is after editing its text in the constructor (the reverse of the above). */
export function templateFromDocument(tpl: SampleTemplate, document: ContractDocument): SampleTemplate {
  const defaults: TemplateDocumentDefaults = Object.fromEntries(DOCUMENT_DEFAULT_KEYS.map((key) => [key, document[key]]));
  const { title: _old, ...otherDefaults } = tpl.defaultAnswers?.document ?? {};
  // A title that follows from the template name is not stored, so it changes together with the name
  const automaticTitle = templateTitle({ ...tpl, defaultAnswers: undefined });
  const title = document.title.trim();
  return {
    ...tpl,
    partyARole: document.partyA.role,
    partyBRole: document.partyB.role,
    clauseIds: document.clauses.map((c) => c.id),
    clauses: document.clauses,
    questionnaire: document.questionnaire,
    customVariables: document.customVariables,
    defaultAnswers: {
      ...tpl.defaultAnswers,
      document: { ...otherDefaults, ...defaults, ...(title && title !== automaticTitle ? { title } : {}) },
    },
  };
}

/** A yes/no question that turns a clause on and off. */
export function isClauseSwitch(q: QuestionnaireAnswer): boolean {
  return q.type === 'boolean' && Boolean(q.affectsClauseId);
}

function isSwitchedClause(c: Clause, q: QuestionnaireAnswer): boolean {
  return c.id === q.affectsClauseId || c.libraryClauseId === q.affectsClauseId;
}

/**
 * Turns the clause of a switch question on or off. A clause that is turned on again comes back
 * as the template has it and to its place there; one the template does not have is taken from
 * the library and goes to the end. Returns null if the clause is not found anywhere.
 */
export function switchClause(
  clauses: Clause[],
  q: QuestionnaireAnswer,
  isOn: boolean,
  templateClauses: Clause[],
  libraryClauses: Clause[]
): Clause[] | null {
  const isPresent = clauses.some((c) => isSwitchedClause(c, q));
  if (!isOn) return isPresent ? clauses.filter((c) => !isSwitchedClause(c, q)) : clauses;
  if (isPresent) return clauses;

  const place = templateClauses.findIndex((c) => isSwitchedClause(c, q));
  if (place === -1) {
    const fromLibrary = libraryClauses.find((c) => c.id === q.affectsClauseId);
    return fromLibrary ? [...clauses, fromLibrary] : null;
  }
  // After the nearest clause that stands before it in the template
  let insertAt = 0;
  for (let i = place - 1; i >= 0; i--) {
    const index = clauses.findIndex((c) => c.id === templateClauses[i].id);
    if (index !== -1) {
      insertAt = index + 1;
      break;
    }
  }
  return [...clauses.slice(0, insertAt), templateClauses[place], ...clauses.slice(insertAt)];
}

/** Replaces questions with the same id and appends new ones. */
export function upsertQuestions(
  currentQuestions: QuestionnaireAnswer[],
  newQuestions?: QuestionnaireAnswer[]
): QuestionnaireAnswer[] {
  const nextQuestions = [...currentQuestions];
  (newQuestions || []).forEach((q) => {
    const existingIdx = nextQuestions.findIndex((existing) => existing.id === q.id);
    if (existingIdx >= 0) {
      nextQuestions[existingIdx] = q;
    } else {
      nextQuestions.push(q);
    }
  });
  return nextQuestions;
}

/** True if a clause in a contract/template is (linked to) the given library clause. */
export function isLinkedToLibraryClause(c: Clause, libraryClauseId: string): boolean {
  const isExactId = c.id === libraryClauseId;
  const isLinked = c.isLinkedToLibrary !== false && !c.isAdHoc && c.libraryClauseId === libraryClauseId;
  return isExactId || isLinked;
}

/**
 * New content of a contract/template clause after its library clause was saved:
 * text and metadata come from the library, placement and local settings are kept.
 */
export function applyLibraryClause(c: Clause, saved: Clause): Clause {
  return {
    ...saved,
    id: c.id,
    isLinkedToLibrary: true,
    libraryClauseId: saved.id,
    isAdHoc: false,
    level: c.level,
    showTitle: c.showTitle !== undefined ? c.showTitle : saved.showTitle,
    titleRu: c.showTitle === false ? '' : (saved.titleRu || saved.name),
    titleUk: c.showTitle === false ? '' : (saved.titleUk || saved.name),
    titleEn: c.showTitle === false ? '' : (saved.titleEn || saved.name),
    dependsOnClauseId: c.dependsOnClauseId,
    conditionRule: c.conditionRule,
    formatAsTitle: c.formatAsTitle,
    hideNumber: c.hideNumber,
    noAutoSubnumbers: c.noAutoSubnumbers,
    position: c.position,
    repeatClauseField: c.repeatClauseField,
    enabledCondition: c.enabledCondition,
    columnsCount: c.columnsCount,
    isMultiColumn: c.isMultiColumn
  };
}

/**
 * Applies a saved library clause to a template. Returns null if the template
 * does not contain that clause (nothing to update).
 */
export function applyLibraryClauseToTemplate(tpl: SampleTemplate, saved: Clause): SampleTemplate | null {
  if (!tpl.clauses || tpl.clauses.length === 0) return null;
  let changed = false;
  const clauses = tpl.clauses.map((c) => {
    if (isLinkedToLibraryClause(c, saved.id)) {
      changed = true;
      return applyLibraryClause(c, saved);
    }
    return c;
  });
  if (!changed) return null;
  return { ...tpl, clauses, questionnaire: upsertQuestions(tpl.questionnaire || [], saved.questions) };
}
