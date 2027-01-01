import React, { useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { QuestionnaireAnswer } from '../../../types';
import { groupFields, isSameField, OrphanedQuestionInfo } from '../../../utils/clauseFields';
import { findContractField } from '../../../utils/contractFields';
import { buildQuestion } from '../../../utils/questions';

interface FieldQuestionsProps {
  fields: string[];
  questions: QuestionnaireAnswer[];
  orphaned: OrphanedQuestionInfo[];
  onChange: (questions: QuestionnaireAnswer[]) => void;
  /** Повний редактор питань: типи відповідей, видалення, переприв'язка. */
  onOpenQuestions: () => void;
}

/** Поля з тексту пункту та питання анкети, які їх заповнюють. */
export const FieldQuestions: React.FC<FieldQuestionsProps> = ({ fields, questions, orphaned, onChange, onOpenQuestions }) => {
  const [addedId, setAddedId] = useState<string | null>(null);

  const addQuestion = (field: string) => {
    const question = buildQuestion({ label: field, affectsVariable: field });
    setAddedId(question.id);
    onChange([...questions, question]);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#111827]">Поля та питання анкети</h3>
        <button type="button" onClick={onOpenQuestions} className="text-[12.5px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer whitespace-nowrap">
          Усі питання ({questions.length})
        </button>
      </div>

      {orphaned.length > 0 && (
        <div className="flex items-start gap-2 p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[12px] text-[#92400E] leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Є питання про поля, яких немає в тексті: {[...new Set(orphaned.map((o) => `[${o.missingField}]`))].join(', ')}.
            Виправте їх у списку «Усі питання».
          </span>
        </div>
      )}

      {fields.length === 0 ? (
        <p className="text-[12.5px] text-slate-500 leading-relaxed">
          У тексті ще немає полів. Виділіть слово і натисніть «Поле», щоб воно заповнювалося в кожному договорі.
        </p>
      ) : (
        <ul className="divide-y divide-[#EEF1F5] border-t border-[#EEF1F5] -mb-2">
          {groupFields(fields).map((group) => {
            const linked = questions.filter((q) => q.affectsVariable && group.some((f) => isSameField(q.affectsVariable!, f)));
            return (
              <li key={group[0]} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-[12.5px] font-medium text-[#854D0E]">
                    {group.map((f) => `[${f}]`).join(', ')}
                  </span>
                  {linked.length === 0 && (group.some(findContractField) ? (
                    <span className="text-[12px] text-slate-500 shrink-0">з реквізитів</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addQuestion(group[0])}
                      aria-label={`Додати питання для поля ${group[0]}`}
                      className="h-7 px-2 -my-1 shrink-0 flex items-center gap-1 rounded-md text-[12px] font-semibold text-[#2563EB] hover:bg-[#EEF4FF] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Питання
                    </button>
                  ))}
                </div>
                {linked.map((question) => (
                  <input
                    key={question.id}
                    type="text"
                    autoFocus={question.id === addedId}
                    onFocus={(e) => question.id === addedId && e.target.select()}
                    value={question.label}
                    onChange={(e) => onChange(questions.map((q) => (q.id === question.id ? { ...q, label: e.target.value } : q)))}
                    aria-label={`Питання для поля ${group[0]}`}
                    placeholder="Текст питання в анкеті"
                    className="mt-1.5 w-full h-8 px-2.5 bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg text-[12.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:bg-white focus:border-[#2563EB]"
                  />
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
