import React, { useMemo } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { ContractDocument, QuestionnaireAnswer } from '../../types';
import {
  extractAllVariablesFromDocument,
  alignPartyVariablesWithPreamble,
} from '../../utils/variableResolver';
import { extractClauseVariablesFromClause, isQuestionFieldMissing, normalizeVariableRef } from '../../utils/clauseFields';
import { PartyForm } from '../common/PartyForm';
import { ContractStepper } from './ContractStepper';
import { PREVIEW_STEP } from '../../utils/contractSteps';
import { emitVariableHover, variableHoverKey } from '../../utils/variableHover';

interface QuestionnaireStepperViewProps {
  document: ContractDocument;
  questionnaire: QuestionnaireAnswer[];
  qaAnswers: Record<string, any>;
  onAnswerChange: (questionId: string, val: any) => void;
  onUpdateDocument: React.Dispatch<React.SetStateAction<ContractDocument>>;
  step: number;
  /** The last step is the preview. */
  onGoToStep: (step: number) => void;
  showToast?: (msg: string) => void;
}

export const QuestionnaireStepperView: React.FC<QuestionnaireStepperViewProps> = ({
  document,
  questionnaire,
  qaAnswers,
  onAnswerChange,
  onUpdateDocument,
  step,
  onGoToStep,
  showToast,
}) => {
  const cleanKey = variableHoverKey;

  const documentTextFields = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of document.clauses || []) {
      for (const f of extractClauseVariablesFromClause(c)) {
        if (!seen.has(f)) {
          seen.add(f);
          out.push(f);
        }
      }
    }
    return out;
  }, [document.clauses]);

  const variables = extractAllVariablesFromDocument(document);
  const directVariables = variables.filter((v) => v.source !== 'questionnaire');

  const handleSyncPreamble = () => {
    const nextVars = alignPartyVariablesWithPreamble(document);
    onUpdateDocument((prev) => ({
      ...prev,
      customVariables: nextVars,
    }));
    showToast?.('Назви сторін приведено у відповідність до преамбули');
  };

  const handleDirectVarChange = (key: string, value: string) => {
    onUpdateDocument((prev) => ({
      ...prev,
      customVariables: {
        ...prev.customVariables,
        [key]: value,
      },
    }));
  };

  const stepHint = (() => {
    switch (step) {
      case 0:
        return 'Вкажіть назву, номер, дату та місце укладення договору — ці реквізити одразу потраплять у шапку документа.';
      case 1:
        return 'Вкажіть повні реквізити сторін. Ці дані автоматично підставляться в преамбулу та блок підписів.';
      case 2:
        return 'Відповіді на питання анкети керують умовами включення розділів і підставляють ключові значення в текст.';
      default:
        return 'Перевірте та заповніть решту полів у квадратних дужках перед формуванням підсумкового документа.';
    }
  })();

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F7F9FC] overflow-hidden font-ui-sans">
      <div className="bg-white border-b border-[#E6EAF0] px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-[1000px] mx-auto">
          <ContractStepper document={document} qaAnswers={qaAnswers} activeStep={step} onGoToStep={onGoToStep} />
        </div>
      </div>

      {/* Form + hint */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-[1000px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_250px] gap-6 items-start">
          {/* Center white form card */}
          <div className="bg-white border border-[#E6EAF0] rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 sm:px-8 py-6 space-y-5">
              {/* STEP 0: GENERAL INFO */}
              {step === 0 && (
                <>
                  <div>
                    <h2 className="text-[18px] font-bold text-[#111827]">Загальна інформація</h2>
                    <p className="text-[13px] text-slate-500 mt-0.5">Основні реквізити договору</p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                        Назва договору
                      </label>
                      <input
                        type="text"
                        value={document.title || ''}
                        onChange={(e) => onUpdateDocument((prev) => ({ ...prev, title: e.target.value }))}
                        className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                        placeholder="Наприклад: Договір поставки"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                          Номер договору
                        </label>
                        <input
                          type="text"
                          value={document.number || ''}
                          onChange={(e) => {
                            const newNumber = e.target.value;
                            onUpdateDocument((prev) => {
                              let baseTitle = prev.title || 'Договір';
                              const idx = baseTitle.indexOf('№');
                              if (idx !== -1) baseTitle = baseTitle.substring(0, idx).trim();
                              else if (prev.number && baseTitle.includes(prev.number)) {
                                baseTitle = baseTitle.replace(prev.number, '').trim();
                              }
                              const newTitle = newNumber ? `${baseTitle} № ${newNumber}` : baseTitle;
                              return { ...prev, number: newNumber, title: newTitle };
                            });
                          }}
                          className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                          placeholder="15/2026"
                        />
                      </div>

                      <div>
                        <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                          Дата укладення
                        </label>
                        <input
                          type="text"
                          value={document.date || ''}
                          onChange={(e) => onUpdateDocument((prev) => ({ ...prev, date: e.target.value }))}
                          className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                          placeholder="16 травня 2026 р."
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                        Місто / місце складання
                      </label>
                      <input
                        type="text"
                        value={document.city || ''}
                        onChange={(e) => onUpdateDocument((prev) => ({ ...prev, city: e.target.value }))}
                        className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                        placeholder="м. Київ"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* STEP 1: PARTIES */}
              {step === 1 && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-bold text-[#111827]">Інформація про сторони</h2>
                      <p className="text-[13px] text-slate-500 mt-0.5">Реквізити для преамбули та підписів</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSyncPreamble}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer shrink-0 pt-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Синхронізувати</span>
                    </button>
                  </div>

                  <div className="space-y-6">
                    <div className="space-y-3">
                      <h3 className="text-[13.5px] font-bold text-[#111827] border-b border-[#F1F5F9] pb-1.5">
                        Сторона А ({document.partyA.role || 'Постачальник'})
                      </h3>
                      <PartyForm
                        party={document.partyA}
                        onChange={(updatedParty) => onUpdateDocument((prev) => ({ ...prev, partyA: updatedParty }))}
                        colorTheme="blue"
                      />
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-[13.5px] font-bold text-[#111827] border-b border-[#F1F5F9] pb-1.5">
                        Сторона Б ({document.partyB.role || 'Покупець'})
                      </h3>
                      <PartyForm
                        party={document.partyB}
                        onChange={(updatedParty) => onUpdateDocument((prev) => ({ ...prev, partyB: updatedParty }))}
                        colorTheme="emerald"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* STEP 2: QUESTIONNAIRE */}
              {step === 2 && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-bold text-[#111827]">Питання анкети</h2>
                      <p className="text-[13px] text-slate-500 mt-0.5">
                        Налаштуйте умови та ключові параметри договору
                      </p>
                    </div>
                  </div>

                  {questionnaire.length === 0 ? (
                    <div className="p-8 text-center rounded-xl bg-[#F8FAFC] border border-dashed border-[#D5DCE6] text-[13px] text-slate-500">
                      У цьому шаблоні ще немає питань анкети. Можна одразу перейти до заповнення полів договору.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {questionnaire.map((q, idx) => {
                        const isMissing = q.affectsVariable && isQuestionFieldMissing(q, documentTextFields);
                        return (
                          <div
                            key={q.id}
                            onMouseEnter={() => q.affectsVariable && emitVariableHover(cleanKey(q.affectsVariable), true)}
                            onMouseLeave={() => q.affectsVariable && emitVariableHover(cleanKey(q.affectsVariable), false)}
                            className="space-y-1.5 pb-4 border-b border-[#F1F5F9] last:border-b-0 last:pb-0"
                          >
                            <label className="block text-[13px] font-semibold text-[#111827]">
                              <span className="tabular-nums text-slate-400 mr-1.5">{idx + 1}.</span>
                              {q.label}
                            </label>

                            {q.type === 'text' && (
                              <input
                                type="text"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                placeholder="Введіть значення..."
                                className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                              />
                            )}

                            {q.type === 'number' && (
                              <input
                                type="number"
                                step="any"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value === '' ? '' : Number(e.target.value))}
                                className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] font-mono tabular-nums text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                              />
                            )}

                            {q.type === 'date' && (
                              <input
                                type="date"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] tabular-nums text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                              />
                            )}

                            {q.type === 'select' && (
                              <select
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                              >
                                <option value="">Оберіть варіант</option>
                                {/* an answer that is not in the list any more stays visible */}
                                {qaAnswers[q.id] && !q.options?.includes(String(qaAnswers[q.id])) && (
                                  <option value={qaAnswers[q.id]}>{qaAnswers[q.id]}</option>
                                )}
                                {q.options?.map((opt, i) => (
                                  <option key={i} value={opt}>{opt}</option>
                                ))}
                              </select>
                            )}

                            {q.type === 'boolean' && (
                              <div className="flex items-center gap-3 pt-1">
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={Boolean(qaAnswers[q.id])}
                                  onClick={() => onAnswerChange(q.id, !qaAnswers[q.id])}
                                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                                    qaAnswers[q.id] ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'
                                  }`}
                                >
                                  <span
                                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform mt-0.5 ${
                                      qaAnswers[q.id] ? 'translate-x-5.5' : 'translate-x-0.5'
                                    }`}
                                  />
                                </button>
                                <span className="text-[13px] text-slate-600 font-medium">
                                  {qaAnswers[q.id] ? 'Так, включити пункт' : 'Ні, виключити'}
                                </span>
                              </div>
                            )}

                            {q.affectsVariable && (
                              <div className="flex items-center flex-wrap gap-2 text-[11.5px] text-slate-500 pt-0.5">
                                <span className="font-mono text-[#1D4ED8]">
                                  [{normalizeVariableRef(q.affectsVariable)}]
                                </span>
                                {isMissing && (
                                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>поля немає в тексті договору</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* STEP 3: DIRECT VARIABLES */}
              {step === 3 && (
                <>
                  <div>
                    <h2 className="text-[18px] font-bold text-[#111827]">Поля і змінні</h2>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                      Усі змінні, знайдені в тексті пунктів договору
                    </p>
                  </div>

                  {directVariables.length === 0 ? (
                    <div className="p-8 text-center rounded-xl bg-[#F8FAFC] border border-dashed border-[#D5DCE6] text-[13px] text-slate-500">
                      Незаповнених полів у тексті пунктів не знайдено.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {directVariables.map((v) => (
                        <div key={v.key} className="space-y-1">
                          <label className="block text-[12px] font-mono font-semibold text-[#1D4ED8] truncate">
                            [{v.key}]
                          </label>
                          <input
                            type="text"
                            value={v.currentValue}
                            onChange={(e) => handleDirectVarChange(v.key, e.target.value)}
                            placeholder="Введіть значення..."
                            className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer buttons mirroring Screen 3 ("Назад" + "Далее") */}
            <div className="px-6 sm:px-8 py-4 bg-[#FAFBFD] border-t border-[#E6EAF0] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onGoToStep(step - 1)}
                disabled={step === 0}
                className="h-10 px-6 bg-white hover:bg-[#F8FAFC] disabled:opacity-40 text-slate-700 border border-[#D5DCE6] rounded-lg text-[13.5px] font-semibold transition-colors cursor-pointer"
              >
                Назад
              </button>

              <button
                type="button"
                onClick={() => onGoToStep(step + 1)}
                className="h-10 px-7 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-[13.5px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                {step + 1 === PREVIEW_STEP ? 'Перейти до перегляду' : 'Далі'}
              </button>
            </div>
          </div>

          {/* Right contextual hint card */}
          <aside className="bg-white border border-[#E6EAF0] rounded-xl p-5">
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-[#111827]">Підказка</h3>
              <p className="text-[12.5px] text-slate-500 leading-relaxed">{stepHint}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
