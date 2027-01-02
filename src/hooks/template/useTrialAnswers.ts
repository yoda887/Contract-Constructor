import { useRef, useState } from 'react';
import { Clause, ContractDocument, SampleTemplate } from '../../types';
import { buildContractFromTemplate, createBlankDocument, isClauseSwitch, switchClause } from '../contract/contractHelpers';
import { useAnswering } from '../contract/useAnswering';

interface Filled {
  document: ContractDocument;
  qaAnswers: Record<string, any>;
}

const FILLED_KEYS = ['title', 'number', 'date', 'city', 'partyA', 'partyB'] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Entries that were changed since `base`. */
const changedEntries = <T,>(base: Record<string, T>, current: Record<string, T>): Array<[string, T]> =>
  Object.entries(current).filter(([key, value]) => !same(base[key], value));

/** Puts what was typed in the trial (the difference from `base`) into the new version of the template. */
export function carryOverTrial(base: Filled, current: Filled, next: Filled, libraryClauses: Clause[]): Filled {
  const answers = changedEntries(base.qaAnswers, current.qaAnswers)
    .filter(([id]) => next.document.questionnaire.some((q) => q.id === id));
  let clauses = next.document.clauses;
  answers.forEach(([id, value]) => {
    const question = next.document.questionnaire.find((q) => q.id === id)!;
    if (isClauseSwitch(question)) {
      clauses = switchClause(clauses, question, Boolean(value), next.document.clauses, libraryClauses) ?? clauses;
    }
  });
  const fields = FILLED_KEYS.filter((key) => !same(base.document[key], current.document[key]))
    .map((key) => [key, current.document[key]]);
  return {
    document: {
      ...next.document,
      ...Object.fromEntries(fields),
      clauses,
      customVariables: {
        ...next.document.customVariables,
        ...Object.fromEntries(changedEntries(base.document.customVariables, current.document.customVariables)),
      },
    },
    qaAnswers: { ...next.qaAnswers, ...Object.fromEntries(answers) },
  };
}

/**
 * The questionnaire and the preview of the template open in the constructor: a contract that is
 * never saved. What is typed here does not get into the template.
 */
export function useTrialAnswers(template: SampleTemplate | null, libraryClauses: Clause[], showToast: (msg: string) => void) {
  const [document, setDocument] = useState<ContractDocument>(createBlankDocument);
  const [qaAnswers, setQaAnswers] = useState<Record<string, any>>({});
  const source = useRef<{ template: SampleTemplate; base: Filled } | null>(null);

  const show = (filled: Filled) => {
    setDocument(filled.document);
    setQaAnswers(filled.qaAnswers);
  };

  /** Brings the trial up to date with the template; called when its tab is opened. */
  const refresh = () => {
    if (!template || source.current?.template === template) return;
    const next = buildContractFromTemplate(template, libraryClauses);
    const previous = source.current?.template.id === template.id ? source.current : null;
    source.current = { template, base: next };
    show(previous ? carryOverTrial(previous.base, { document, qaAnswers }, next, libraryClauses) : next);
  };

  const clear = () => {
    if (!template) return;
    const next = buildContractFromTemplate(template, libraryClauses);
    source.current = { template, base: next };
    show(next);
  };

  const answering = useAnswering({
    document,
    setDocument,
    setQaAnswers,
    templateClauses: source.current?.base.document.clauses ?? [],
    libraryClauses,
    showToast,
  });

  return { document, setDocument, qaAnswers, refresh, clear, ...answering };
}
