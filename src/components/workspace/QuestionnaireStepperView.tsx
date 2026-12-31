import React, { useMemo, useState } from 'react';
import { Check, Layers, ClipboardCheck, RefreshCw, AlertTriangle, Sparkles } from 'lucide-react';
import { ContractDocument, QuestionnaireAnswer } from '../../types';
import {
  extractAllVariablesFromDocument,
  alignPartyVariablesWithPreamble,
} from '../../utils/variableResolver';
import { extractClauseVariablesFromClause, isQuestionFieldMissing, normalizeVariableRef } from '../../utils/clauseFields';
import { PartyForm } from '../common/PartyForm';
import { emitVariableHover, variableHoverKey } from '../../utils/variableHover';

interface QuestionnaireStepperViewProps {
  document: ContractDocument;
  questionnaire: QuestionnaireAnswer[];
  qaAnswers: Record<string, any>;
  onAnswerChange: (questionId: string, val: any) => void;
  onUpdateDocument: React.Dispatch<React.SetStateAction<ContractDocument>>;
  onAutoFillAI: () => void;
  onSwitchToConstructor: () => void;
  onGoToPreview: () => void;
  showToast?: (msg: string) => void;
}

const STEPS = [
  { id: 0, label: 'Общая информация' },
  { id: 1, label: 'Стороны договора' },
  { id: 2, label: 'Вопросы анкеты' },
  { id: 3, label: 'Поля и переменные' },
  { id: 4, label: 'Проверка и создание' },
] as const;

export const QuestionnaireStepperView: React.FC<QuestionnaireStepperViewProps> = ({
  document,
  questionnaire,
  qaAnswers,
  onAnswerChange,
  onUpdateDocument,
  onAutoFillAI,
  onSwitchToConstructor,
  onGoToPreview,
  showToast,
}) => {
  const [step, setStep] = useState<number>(1);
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
    showToast?.('Названия сторон приведены в соответствие с преамбулой');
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

  const handleNext = () => {
    if (step >= 3) {
      onGoToPreview();
      return;
    }
    setStep((s) => s + 1);
  };

  const handleBack = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  const stepHint = (() => {
    switch (step) {
      case 0:
        return 'Укажите название, номер, дату и место заключения договора — эти реквизиты сразу попадут в шапку документа.';
      case 1:
        return 'Укажите полные реквизиты сторон. Эти данные автоматически подставятся в преамбулу и блок подписей.';
      case 2:
        return 'Ответы на вопросы анкеты управляют условиями включения разделов и подставляют ключевые значения в текст.';
      default:
        return 'Проверьте и заполните оставшиеся поля в квадратных скобках перед формированием итогового документа.';
    }
  })();

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F7F9FC] overflow-hidden font-ui-sans">
      {/* Horizontal numbered stepper (Screen 3 reference) */}
      <div className="bg-white border-b border-[#E6EAF0] px-6 py-3.5 shrink-0 overflow-x-auto">
        <div className="max-w-[1160px] mx-auto flex items-center justify-between gap-2 min-w-[680px]">
          {STEPS.map((item, idx) => {
            const isCompleted = item.id < step;
            const isActive = item.id === step;
            return (
              <React.Fragment key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (item.id === 4) onGoToPreview();
                    else setStep(item.id);
                  }}
                  className="flex items-center gap-2 shrink-0 cursor-pointer group"
                >
                  <span
                    className={`w-6 h-6 rounded-full text-[12px] font-bold flex items-center justify-center transition-colors ${
                      isCompleted
                        ? 'bg-[#EEF4FF] text-[#2563EB]'
                        : isActive
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-[#F1F5F9] text-slate-500 group-hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : item.id + 1}
                  </span>
                  <span
                    className={`text-[12.5px] whitespace-nowrap transition-colors ${
                      isActive
                        ? 'font-bold text-[#111827]'
                        : isCompleted
                          ? 'font-medium text-slate-700'
                          : 'font-medium text-slate-400 group-hover:text-slate-600'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
                {idx < STEPS.length - 1 && (
                  <div className={`flex-1 h-px min-w-[20px] ${item.id < step ? 'bg-[#93C5FD]' : 'bg-[#E6EAF0]'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Main 3-column body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-[1180px] mx-auto grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)_250px] gap-6 items-start">
          {/* Left mini mode rail */}
          <div className="hidden lg:flex flex-col gap-1 pt-1">
            <button
              type="button"
              onClick={onSwitchToConstructor}
              className="h-9 px-3 rounded-lg flex items-center gap-2 text-[13px] font-medium text-slate-600 hover:bg-white hover:text-[#111827] transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Режим конструктора</span>
            </button>
            <button
              type="button"
              className="h-9 px-3 rounded-lg flex items-center gap-2 text-[13px] font-semibold bg-[#EEF4FF] text-[#2563EB] cursor-default"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>Режим анкетирования</span>
            </button>
          </div>

          {/* Center white form card */}
          <div className="bg-white border border-[#E6EAF0] rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 sm:px-8 py-6 space-y-5">
              {/* STEP 0: GENERAL INFO */}
              {step === 0 && (
                <>
                  <div>
                    <h2 className="text-[18px] font-bold text-[#111827]">Общая информация</h2>
                    <p className="text-[13px] text-slate-500 mt-0.5">Основные реквизиты договора</p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                        Название договора
                      </label>
                      <input
                        type="text"
                        value={document.title || ''}
                        onChange={(e) => onUpdateDocument((prev) => ({ ...prev, title: e.target.value }))}
                        className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                        placeholder="Например: Договор поставки"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                          Номер договора
                        </label>
                        <input
                          type="text"
                          value={document.number || ''}
                          onChange={(e) => {
                            const newNumber = e.target.value;
                            onUpdateDocument((prev) => {
                              let baseTitle = prev.title || 'Договор';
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
                          Дата заключения
                        </label>
                        <input
                          type="text"
                          value={document.date || ''}
                          onChange={(e) => onUpdateDocument((prev) => ({ ...prev, date: e.target.value }))}
                          className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                          placeholder="16 мая 2026 г."
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                        Город / место составления
                      </label>
                      <input
                        type="text"
                        value={document.city || ''}
                        onChange={(e) => onUpdateDocument((prev) => ({ ...prev, city: e.target.value }))}
                        className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                        placeholder="г. Киев"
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
                      <h2 className="text-[18px] font-bold text-[#111827]">Информация о сторонах</h2>
                      <p className="text-[13px] text-slate-500 mt-0.5">Реквизиты для преамбулы и подписей</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSyncPreamble}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer shrink-0 pt-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Синхронизировать</span>
                    </button>
                  </div>

                  <div className="space-y-6">
                    <div className="space-y-3">
                      <h3 className="text-[13.5px] font-bold text-[#111827] border-b border-[#F1F5F9] pb-1.5">
                        Сторона А ({document.partyA.role || 'Поставщик'})
                      </h3>
                      <PartyForm
                        party={document.partyA}
                        onChange={(updatedParty) => onUpdateDocument((prev) => ({ ...prev, partyA: updatedParty }))}
                        colorTheme="blue"
                      />
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-[13.5px] font-bold text-[#111827] border-b border-[#F1F5F9] pb-1.5">
                        Сторона Б ({document.partyB.role || 'Покупатель'})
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
                      <h2 className="text-[18px] font-bold text-[#111827]">Вопросы анкеты</h2>
                      <p className="text-[13px] text-slate-500 mt-0.5">
                        Настройте условия и ключевые параметры договора
                      </p>
                    </div>
                    {questionnaire.length > 0 && (
                      <button
                        type="button"
                        onClick={onAutoFillAI}
                        className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer shrink-0 pt-1"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Заполнить примерами</span>
                      </button>
                    )}
                  </div>

                  {questionnaire.length === 0 ? (
                    <div className="p-8 text-center rounded-xl bg-[#F8FAFC] border border-dashed border-[#D5DCE6] text-[13px] text-slate-500">
                      В этом шаблоне пока нет анкетных вопросов. Вы можете перейти сразу к заполнению полей договора.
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
                                placeholder="Введите значение..."
                                className="w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3.5 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                              />
                            )}

                            {q.type === 'number' && (
                              <input
                                type="number"
                                step="any"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, parseFloat(e.target.value) || 0)}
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
                                  {qaAnswers[q.id] ? 'Да, включить пункт' : 'Нет, исключить'}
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
                                    <span>поля нет в тексте договора</span>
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
                    <h2 className="text-[18px] font-bold text-[#111827]">Поля и переменные</h2>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                      Все переменные, найденные в тексте пунктов договора
                    </p>
                  </div>

                  {directVariables.length === 0 ? (
                    <div className="p-8 text-center rounded-xl bg-[#F8FAFC] border border-dashed border-[#D5DCE6] text-[13px] text-slate-500">
                      Незаполненных прямых полей в тексте пунктов не найдено.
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
                            placeholder="Введите значение..."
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
                onClick={handleBack}
                disabled={step === 0}
                className="h-10 px-6 bg-white hover:bg-[#F8FAFC] disabled:opacity-40 text-slate-700 border border-[#D5DCE6] rounded-lg text-[13.5px] font-semibold transition-colors cursor-pointer"
              >
                Назад
              </button>

              <button
                type="button"
                onClick={handleNext}
                className="h-10 px-7 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-[13.5px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                {step >= 3 ? 'Перейти к предпросмотру' : 'Далее'}
              </button>
            </div>
          </div>

          {/* Right contextual hint card */}
          <aside className="bg-white border border-[#E6EAF0] rounded-xl p-5 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-[#111827]">Подсказка</h3>
              <p className="text-[12.5px] text-slate-500 leading-relaxed">{stepHint}</p>
            </div>

            <div className="pt-3 border-t border-[#F1F5F9] space-y-1.5">
              <h4 className="text-[12.5px] font-bold text-[#111827]">Готовы проверить текст?</h4>
              <button
                type="button"
                onClick={onGoToPreview}
                className="text-[12.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Открыть предпросмотр договора
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
