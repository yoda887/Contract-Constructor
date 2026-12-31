import React, { useState, useMemo } from 'react';
import {
  Check,
  RefreshCw,
  Plus,
  AlertTriangle,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { QuestionnaireAnswer, ContractDocument } from '../../types';
import {
  extractAllVariablesFromDocument,
  alignPartyVariablesWithPreamble,
} from '../../utils/variableResolver';
import { extractClauseVariablesFromClause, isQuestionFieldMissing, normalizeVariableRef } from '../../utils/clauseFields';
import { PartyForm } from '../common/PartyForm';
import { emitVariableHover, onVariableHover, variableHoverKey } from '../../utils/variableHover';

interface QASurveyWizardProps {
  questionnaire: QuestionnaireAnswer[];
  qaAnswers: Record<string, any>;
  stepIndex?: number;
  onStepIndexChange?: (idx: number) => void;
  onAnswerChange: (questionId: string, val: any) => void;
  onAutoFillAI: () => void;
  document?: ContractDocument;
  onUpdateDocument?: React.Dispatch<React.SetStateAction<ContractDocument>>;
  showToast?: (msg: string) => void;
}

export const QASurveyWizard: React.FC<QASurveyWizardProps> = ({
  questionnaire,
  qaAnswers,
  onAnswerChange,
  onAutoFillAI,
  document,
  onUpdateDocument,
  showToast,
}) => {
  const [panelTab, setPanelTab] = useState<'qa' | 'preamble' | 'direct'>(
    questionnaire.length > 0 ? 'qa' : 'preamble'
  );
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(() => {
    const firstUnanswered = questionnaire.find(
      (q) => qaAnswers[q.id] === undefined || qaAnswers[q.id] === '' || qaAnswers[q.id] === null
    );
    return firstUnanswered?.id || questionnaire[0]?.id || null;
  });
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarVal, setNewVarVal] = useState('');
  const [hoveredVarKey, setHoveredVarKey] = useState<string | null>(null);

  React.useEffect(
    () => onVariableHover((key, hovered) => setHoveredVarKey(hovered ? key : null)),
    []
  );

  const cleanKey = variableHoverKey;
  const triggerHover = emitVariableHover;

  const isAnswerFilled = (qId: string) => {
    const val = qaAnswers[qId];
    return val !== undefined && val !== '' && val !== null;
  };

  const total = questionnaire.length;
  const filledCount = questionnaire.filter((q) => isAnswerFilled(q.id)).length;
  const progressPercent = total > 0 ? Math.round((filledCount / total) * 100) : 0;

  const handleSyncPreamble = () => {
    if (!document || !onUpdateDocument) return;
    const nextVars = alignPartyVariablesWithPreamble(document);
    onUpdateDocument((prev) => ({
      ...prev,
      customVariables: nextVars,
    }));
    if (showToast) {
      showToast('Названия сторон приведены в соответствие с преамбулой');
    }
  };

  const handleDirectVarChange = (key: string, value: string) => {
    if (!onUpdateDocument) return;
    onUpdateDocument((prev) => ({
      ...prev,
      customVariables: {
        ...prev.customVariables,
        [key]: value,
      },
    }));
  };

  const handleAddDirectVar = () => {
    if (!newVarKey.trim()) return;
    const cleaned = newVarKey.trim().replace(/^\[/, '').replace(/\]$/, '');
    handleDirectVarChange(cleaned, newVarVal.trim());
    setNewVarKey('');
    setNewVarVal('');
    if (showToast) showToast(`Добавлена переменная [${cleaned}]`);
  };

  const documentTextFields = useMemo(() => {
    if (!document?.clauses) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of document.clauses) {
      for (const f of extractClauseVariablesFromClause(c)) {
        if (!seen.has(f)) {
          seen.add(f);
          out.push(f);
        }
      }
    }
    return out;
  }, [document]);

  const variables = document ? extractAllVariablesFromDocument(document) : [];
  const directVariables = variables.filter((v) => v.source !== 'questionnaire');

  const handleContinue = () => {
    if (panelTab === 'qa') {
      const currentIdx = questionnaire.findIndex((q) => q.id === activeQuestionId);
      const nextUnanswered = questionnaire.find(
        (q, i) => i > currentIdx && !isAnswerFilled(q.id)
      );
      if (nextUnanswered) {
        setActiveQuestionId(nextUnanswered.id);
        return;
      }
      const nextSequential = questionnaire[currentIdx + 1];
      if (nextSequential) {
        setActiveQuestionId(nextSequential.id);
        return;
      }
      setPanelTab('preamble');
      return;
    }
    if (panelTab === 'preamble') {
      setPanelTab('direct');
      return;
    }
    if (showToast) {
      showToast('Все разделы анкеты просмотрены');
    }
  };

  const primaryCtaLabel =
    panelTab === 'qa'
      ? 'Сохранить и продолжить'
      : panelTab === 'preamble'
        ? 'Перейти к полям'
        : 'Готово';

  return (
    <div className="flex flex-col h-full bg-white font-ui-sans">
      {/* PANEL HEADER (matching reference "Document Variables" header + progress bar) */}
      <div className="px-5 pt-5 pb-3.5 border-b border-[#F1F5F9] shrink-0 space-y-3">
        <div>
          <h2 className="text-[17px] font-bold text-[#111827] leading-snug tracking-tight">
            Переменные документа
          </h2>
          <p className="text-[12.5px] text-slate-500 mt-0.5 leading-snug">
            Заполните параметры договора — текст справа обновится автоматически.
          </p>
        </div>

        {/* Progress bar (shown when questionnaire has questions) */}
        {total > 0 && (
          <div className="space-y-1.5">
            <div className="w-full h-1.5 bg-[#E6ECF2] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-600 tabular-nums">
                {progressPercent}% заполнено
              </span>
              <span className="text-slate-400 tabular-nums">
                {filledCount} из {total}
              </span>
            </div>
          </div>
        )}

        {/* Clean segmented tabs */}
        <div className="flex bg-[#F1F5F9] p-1 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => setPanelTab('qa')}
            className={`flex-1 py-1.5 px-2.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              panelTab === 'qa'
                ? 'bg-white text-[#111827] shadow-2xs'
                : 'text-slate-600 hover:text-[#111827]'
            }`}
          >
            Анкета ({total})
          </button>

          <button
            type="button"
            onClick={() => setPanelTab('preamble')}
            className={`flex-1 py-1.5 px-2.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              panelTab === 'preamble'
                ? 'bg-white text-[#111827] shadow-2xs'
                : 'text-slate-600 hover:text-[#111827]'
            }`}
          >
            Стороны
          </button>

          <button
            type="button"
            onClick={() => setPanelTab('direct')}
            className={`flex-1 py-1.5 px-2.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              panelTab === 'direct'
                ? 'bg-white text-[#111827] shadow-2xs'
                : 'text-slate-600 hover:text-[#111827]'
            }`}
          >
            Поля ({directVariables.length})
          </button>
        </div>
      </div>

      {/* SCROLLABLE CONTENT BODY */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
        {/* TAB 1: QUESTIONNAIRE */}
        {panelTab === 'qa' && (
          <>
            {questionnaire.length === 0 ? (
              <div className="p-6 text-center text-slate-500 bg-[#F8FAFC] rounded-xl border border-dashed border-[#E6EAF0] text-[13px] space-y-2">
                <p>В этом шаблоне пока нет анкетных вопросов.</p>
                <button
                  type="button"
                  onClick={() => setPanelTab('preamble')}
                  className="text-[#1D4ED8] font-semibold hover:underline cursor-pointer"
                >
                  Заполнить реквизиты сторон
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {questionnaire.map((q, idx) => {
                  const isAnswered = isAnswerFilled(q.id);
                  const isExpanded = activeQuestionId === q.id || (!activeQuestionId && idx === 0);
                  const affectsKey = q.affectsVariable ? cleanKey(q.affectsVariable) : '';
                  const isHovered = affectsKey && hoveredVarKey === affectsKey;
                  const isMissing = document && q.affectsVariable && isQuestionFieldMissing(q, documentTextFields);

                  // Card styling directly mirrors the reference Completed / Active / Next states
                  const headerStateClass = isExpanded
                    ? 'bg-[#EEF4FF] border-[#BFDBFE] text-[#1D4ED8]'
                    : isAnswered
                      ? 'bg-[#E7F8EE] border-[#86DFAB] text-[#15803D]'
                      : 'bg-white border-[#E2E8F0] text-[#111827] hover:border-[#CBD5E1]';

                  return (
                    <div
                      key={q.id}
                      onMouseEnter={() => q.affectsVariable && triggerHover(q.affectsVariable, true)}
                      onMouseLeave={() => q.affectsVariable && triggerHover(q.affectsVariable, false)}
                      className={`rounded-xl border transition-all duration-150 overflow-hidden ${
                        isHovered
                          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                          : isExpanded
                            ? 'border-[#E2E8F0] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]'
                            : 'border-transparent'
                      }`}
                    >
                      {/* Step header row */}
                      <button
                        type="button"
                        onClick={() => setActiveQuestionId(isExpanded ? null : q.id)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          isExpanded
                            ? 'bg-[#EEF4FF]/65 border-b border-[#DBEAFE] text-[#1D4ED8]'
                            : `rounded-xl border ${headerStateClass}`
                        }`}
                      >
                        <span className="text-[13px] font-semibold leading-snug truncate">
                          <span className="tabular-nums mr-1.5">{idx + 1}.</span>
                          {q.label}
                        </span>
                        <span className="text-[12px] font-semibold shrink-0 flex items-center gap-1 whitespace-nowrap">
                          {isExpanded ? (
                            <span className="text-[#1D4ED8]">Активно</span>
                          ) : isAnswered ? (
                            <>
                              <span>Заполнено</span>
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </>
                          ) : (
                            <span className="text-slate-400 font-medium inline-flex items-center gap-0.5">
                              Далее
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </span>
                      </button>

                      {/* Expanded input control */}
                      {isExpanded && (
                        <div className="p-3.5 space-y-2.5 bg-white">
                          {q.type === 'text' && (
                            <div className="space-y-1">
                              <span className="block text-[11.5px] font-medium text-slate-500">
                                Текстовое поле
                              </span>
                              <input
                                type="text"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                className="w-full h-10 bg-white border border-[#E6EAF0] text-[#111827] text-[13px] rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                                placeholder="Введите значение..."
                              />
                            </div>
                          )}

                          {q.type === 'number' && (
                            <div className="space-y-1">
                              <span className="block text-[11.5px] font-medium text-slate-500">
                                Числовое значение
                              </span>
                              <input
                                type="number"
                                step="any"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, parseFloat(e.target.value) || 0)}
                                className="w-full h-10 bg-white border border-[#E6EAF0] text-[#111827] text-[13px] font-mono tabular-nums rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                              />
                            </div>
                          )}

                          {q.type === 'date' && (
                            <div className="space-y-1">
                              <span className="block text-[11.5px] font-medium text-slate-500">
                                Дата
                              </span>
                              <input
                                type="date"
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                className="w-full h-10 bg-white border border-[#E6EAF0] text-[#111827] text-[13px] tabular-nums rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                              />
                            </div>
                          )}

                          {q.type === 'select' && (
                            <div className="space-y-1">
                              <span className="block text-[11.5px] font-medium text-slate-500">
                                Выпадающий список
                              </span>
                              <select
                                value={qaAnswers[q.id] ?? ''}
                                onChange={(e) => onAnswerChange(q.id, e.target.value)}
                                className="w-full h-10 bg-white border border-[#E6EAF0] text-[#111827] text-[13px] rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                              >
                                {q.options?.map((opt, i) => (
                                  <option key={i} value={opt}>{opt}</option>
                                ))}
                              </select>
                            </div>
                          )}

                          {/* Cerulean toggle switch mirroring reference "Renewal Option" */}
                          {q.type === 'boolean' && (
                            <div className="flex items-center justify-between gap-3 py-1">
                              <div>
                                <div className="text-[13px] font-semibold text-[#111827]">
                                  {qaAnswers[q.id] ? 'Включить пункт' : 'Исключить пункт'}
                                </div>
                                <div className="text-[11.5px] text-slate-500">
                                  Переключатель условия в договоре
                                </div>
                              </div>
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
                            </div>
                          )}

                          {/* Variable reference & missing-field indicator */}
                          {q.affectsVariable && (
                            <div className="flex items-center flex-wrap gap-2 pt-1 text-[11px] text-slate-500">
                              <span className="font-mono">
                                Поле: <strong className="text-[#1D4ED8]">[{normalizeVariableRef(q.affectsVariable)}]</strong>
                              </span>
                              {isMissing && (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>нет в тексте</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quiet AI autofill link */}
            {questionnaire.length > 0 && (
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={onAutoFillAI}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1D4ED8] hover:text-[#1E40AF] hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Заполнить примерами</span>
                </button>
              </div>
            )}
          </>
        )}

        {/* TAB 2: PREAMBLE & PARTIES */}
        {panelTab === 'preamble' && document && onUpdateDocument && (
          <div className="space-y-4 text-[12.5px]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
              <span className="text-[12px] text-slate-500">
                Синхронизировать роли с преамбулой
              </span>
              <button
                type="button"
                onClick={handleSyncPreamble}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Обновить</span>
              </button>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-[#111827] text-[13px]">Реквизиты документа</h4>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-500 mb-1">
                    Номер договора
                  </label>
                  <input
                    type="text"
                    value={document.number || ''}
                    onChange={(e) =>
                      onUpdateDocument((prev) => {
                        const newNumber = e.target.value;
                        let baseTitle = prev.title;
                        const noSymbolIndex = prev.title.indexOf('№');
                        if (noSymbolIndex !== -1) {
                          baseTitle = prev.title.substring(0, noSymbolIndex).trim();
                        } else if (prev.number && prev.title.includes(prev.number)) {
                          baseTitle = prev.title.replace(prev.number, '').trim();
                        }
                        if (!baseTitle) {
                          baseTitle = 'Договор';
                        }
                        const newTitle = newNumber ? `${baseTitle} № ${newNumber}` : baseTitle;
                        return { ...prev, number: newNumber, title: newTitle };
                      })
                    }
                    className="w-full h-9 bg-white border border-[#E6EAF0] text-[#111827] rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    placeholder="Например: № 12/2026"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-slate-500 mb-1">
                    Дата заключения
                  </label>
                  <input
                    type="text"
                    value={document.date || ''}
                    onChange={(e) => onUpdateDocument((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full h-9 bg-white border border-[#E6EAF0] text-[#111827] rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    placeholder="Например: 15 мая 2026 г."
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-slate-500 mb-1">
                    Город / Место составления
                  </label>
                  <input
                    type="text"
                    value={document.city || ''}
                    onChange={(e) => onUpdateDocument((prev) => ({ ...prev, city: e.target.value }))}
                    className="w-full h-9 bg-white border border-[#E6EAF0] text-[#111827] rounded-lg px-3 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    placeholder="Например: г. Киев"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#111827] text-[13px]">Сторона А</h4>
                <span className="text-[11px] font-mono text-slate-500">
                  [{document.partyA.role || 'Поставщик'}]
                </span>
              </div>
              <PartyForm
                party={document.partyA}
                onChange={(updatedParty) =>
                  onUpdateDocument((prev) => ({
                    ...prev,
                    partyA: updatedParty,
                  }))
                }
                colorTheme="blue"
              />
            </div>

            <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#111827] text-[13px]">Сторона Б</h4>
                <span className="text-[11px] font-mono text-slate-500">
                  [{document.partyB.role || 'Покупатель'}]
                </span>
              </div>
              <PartyForm
                party={document.partyB}
                onChange={(updatedParty) =>
                  onUpdateDocument((prev) => ({
                    ...prev,
                    partyB: updatedParty,
                  }))
                }
                colorTheme="emerald"
              />
            </div>
          </div>
        )}

        {/* TAB 3: DIRECT VARIABLES */}
        {panelTab === 'direct' && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="[Поле]"
                value={newVarKey}
                onChange={(e) => setNewVarKey(e.target.value)}
                className="h-9 bg-white border border-[#E6EAF0] text-[12px] rounded-lg px-2.5 font-mono w-28 focus:outline-none focus:border-[#2563EB]"
              />
              <input
                type="text"
                placeholder="Значение..."
                value={newVarVal}
                onChange={(e) => setNewVarVal(e.target.value)}
                className="h-9 bg-white border border-[#E6EAF0] text-[12.5px] rounded-lg px-2.5 flex-1 min-w-0 focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="button"
                onClick={handleAddDirectVar}
                disabled={!newVarKey.trim()}
                className="h-9 px-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white rounded-lg transition-colors shrink-0 cursor-pointer flex items-center justify-center"
                title="Добавить поле"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {directVariables.length === 0 ? (
                <div className="p-6 text-center text-slate-400 bg-[#F8FAFC] rounded-xl border border-dashed border-[#E6EAF0] text-[12.5px]">
                  В тексте договора пока не найдено полей в квадратных скобках.
                </div>
              ) : (
                directVariables.map((v) => {
                  const vKeyClean = cleanKey(v.key);
                  const isHovered = hoveredVarKey === vKeyClean;

                  return (
                    <div
                      key={v.key}
                      onMouseEnter={() => triggerHover(v.key, true)}
                      onMouseLeave={() => triggerHover(v.key, false)}
                      className={`rounded-xl border p-3 space-y-1.5 transition-all ${
                        isHovered
                          ? 'bg-[#EEF4FF]/60 border-[#2563EB] ring-2 ring-[#2563EB]/15'
                          : 'bg-white border-[#E2E8F0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[11.5px] text-[#1D4ED8] truncate">
                          [{v.key}]
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {v.source === 'preamble' ? 'Преамбула' : 'Поле'}
                        </span>
                      </div>

                      <input
                        type="text"
                        value={v.currentValue}
                        onChange={(e) => handleDirectVarChange(v.key, e.target.value)}
                        placeholder="Введите значение..."
                        className="w-full h-9 bg-white border border-[#E6EAF0] text-[#111827] text-[12.5px] rounded-lg px-2.5 font-medium focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* PINNED PRIMARY BOTTOM CTA (matching reference "Save & Continue") */}
      <div className="px-5 py-3.5 border-t border-[#F1F5F9] bg-white shrink-0">
        <button
          type="button"
          onClick={handleContinue}
          className="w-full h-11 bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white text-[13.5px] font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
        >
          {primaryCtaLabel}
        </button>
      </div>
    </div>
  );
};
