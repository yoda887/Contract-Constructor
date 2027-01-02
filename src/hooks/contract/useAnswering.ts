import type { Dispatch, SetStateAction } from 'react';
import { Clause, ContractDocument } from '../../types';
import { answerFromText, questionFillsField } from '../../utils/questions';
import { findContractField, setFieldValue, writeContractField } from '../../utils/contractFields';
import { isClauseSwitch, switchClause } from './contractHelpers';

interface AnsweringOptions {
  document: ContractDocument;
  setDocument: Dispatch<SetStateAction<ContractDocument>>;
  setQaAnswers: Dispatch<SetStateAction<Record<string, any>>>;
  /** Clauses of the template the document was made from: a clause turned on again comes from here. */
  templateClauses: Clause[];
  libraryClauses: Clause[];
  showToast: (msg: string) => void;
}

/**
 * Filling a document in: answers of the questionnaire and values typed right in the text.
 * The same for a real contract and for trying the questionnaire out in the constructor.
 */
export function useAnswering({ document, setDocument, setQaAnswers, templateClauses, libraryClauses, showToast }: AnsweringOptions) {
  const handleQaAnswerChange = (questionId: string, val: any) => {
    const question = document.questionnaire.find((q) => q.id === questionId);

    if (question && isClauseSwitch(question)) {
      const clauses = switchClause(document.clauses, question, Boolean(val), templateClauses, libraryClauses);
      if (!clauses) {
        showToast('Пункт цього питання не знайдено ні в шаблоні, ні в бібліотеці');
        return;
      }
      setDocument((prev) => ({
        ...prev,
        clauses: switchClause(prev.clauses, question, Boolean(val), templateClauses, libraryClauses) ?? prev.clauses,
      }));
    }

    setQaAnswers((prev) => ({ ...prev, [questionId]: val }));
    if (question?.affectsVariable) {
      const field = question.affectsVariable;
      setDocument((prev) => setFieldValue(prev, field, String(val)));
    }
  };

  /** A value typed in the text or in the preview. */
  const handleVariableChange = (varKey: string, newValue: string) => {
    const cleanKey = varKey.trim().replace(/^\[/, '').replace(/\]$/, '');
    if (!cleanKey) return;

    setDocument((prev) => {
      const withVariable = setFieldValue(prev, cleanKey, newValue);
      // Variables bound to contract / party fields also update that field (utils/contractFields.ts)
      const field = findContractField(cleanKey);
      return field ? writeContractField(withVariable, field, newValue) : withVariable;
    });

    // The questionnaire shows the same value
    const sameField = document.questionnaire.filter((q) =>
      q.affectsVariable ? questionFillsField(q, cleanKey) : q.id.toLowerCase() === cleanKey.toLowerCase()
    );
    if (sameField.length > 0) {
      setQaAnswers((prev) => ({
        ...prev,
        ...Object.fromEntries(sameField.map((q) => [q.id, answerFromText(q, newValue)])),
      }));
    }
    showToast(`Поле «${cleanKey}» оновлено: «${newValue}»`);
  };

  return { handleQaAnswerChange, handleVariableChange };
}
