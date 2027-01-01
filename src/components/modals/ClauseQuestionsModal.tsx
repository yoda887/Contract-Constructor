import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Plus, Trash2, HelpCircle, AlertTriangle } from 'lucide-react';
import { QuestionnaireAnswer } from '../../types';
import { findOrphanedQuestions, isQuestionFieldMissing, normalizeVariableRef } from '../../utils/clauseFields';
import { buildQuestion, parseQuestionOptions, QUESTION_TYPE_LABELS } from '../../utils/questions';
import { QuestionOptionsInput } from '../common/QuestionOptionsInput';
import { useEscapeKey } from '../../hooks/ui/useEscapeKey';

interface ClauseQuestionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  questions: QuestionnaireAnswer[];
  availableVariables?: string[];
  onSave: (questions: QuestionnaireAnswer[]) => void;
  clauseName?: string;
}

export const ClauseQuestionsModal: React.FC<ClauseQuestionsModalProps> = ({
  isOpen,
  onClose,
  questions,
  availableVariables = [],
  onSave,
  clauseName
}) => {
  const [items, setItems] = useState<QuestionnaireAnswer[]>([]);
  const [newOptions, setNewOptions] = useState('');
  const [newQuestionForm, setNewQuestionForm] = useState<Partial<QuestionnaireAnswer>>({
    label: '',
    type: 'text',
    affectsVariable: ''
  });

  useEffect(() => {
    setItems(Array.isArray(questions) ? questions : []);
  }, [questions, isOpen]);

  const orphanedList = useMemo(
    () => findOrphanedQuestions(items, availableVariables),
    [items, availableVariables]
  );

  // Esc must not drop edits that are not applied yet
  useEscapeKey(() => { if (items === questions) onClose(); }, isOpen);

  if (!isOpen) return null;

  const canAdd = Boolean(newQuestionForm.label?.trim())
    && (newQuestionForm.type !== 'select' || parseQuestionOptions(newOptions).length > 0);

  const handleAddQuestion = () => {
    if (!canAdd) return;
    const q = buildQuestion({
      label: newQuestionForm.label,
      type: newQuestionForm.type,
      affectsVariable: newQuestionForm.affectsVariable,
      options: newOptions
    });

    setItems(prev => [...prev, q]);
    setNewQuestionForm({ label: '', type: 'text', affectsVariable: '' });
    setNewOptions('');
  };

  const handleDeleteQuestion = (qId: string) => {
    setItems(prev => prev.filter(q => q.id !== qId));
  };

  const handleRemapQuestionVariable = (qId: string, nextVar: string) => {
    const cleanVar = normalizeVariableRef(nextVar);
    setItems(prev =>
      prev.map(q => (q.id === qId ? { ...q, affectsVariable: cleanVar || undefined } : q))
    );
  };

  const handleTypeChange = (qId: string, type: QuestionnaireAnswer['type']) => {
    setItems(prev => prev.map(q => (q.id === qId
      ? buildQuestion({ label: q.label, type, affectsVariable: q.affectsVariable, affectsClauseId: q.affectsClauseId }, q)
      : q)));
  };

  // While typing the lines are kept as they are; they are cleaned on save
  const handleOptionsChange = (qId: string, text: string) => {
    setItems(prev => prev.map(q => (q.id === qId ? { ...q, options: text.split('\n') } : q)));
  };

  const handleApply = () => {
    onSave(items.map(q => (q.type === 'select' ? { ...q, options: parseQuestionOptions((q.options || []).join('\n')) } : q)));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#0F172A]/35 backdrop-blur-[2px] font-ui-sans flex items-center justify-center p-4">
      <div className="bg-[#F7F9FC] rounded-2xl max-w-xl w-full shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] overflow-hidden flex flex-col max-h-[88vh]">
        {/* Шапка */}
        <div className="bg-white border-b border-[#E6EAF0] px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-[#EEF4FF] text-[#2563EB] rounded-xl border border-[#BFDBFE] flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[15px] text-[#111827]">
                Питання анкети Q&amp;A
              </h3>
              {clauseName && (
                <p className="text-[12px] text-slate-500 truncate mt-0.5">
                  Пункт: {clauseName}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="p-1.5 hover:bg-[#F7F9FC] rounded-lg text-slate-400 hover:text-[#111827] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Вміст */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Попередження про відсутні поля */}
          {orphanedList.length > 0 && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Виявлено питання з відсутніми полями ({orphanedList.length})
                </p>
                <p className="text-[11.5px] text-amber-900 leading-relaxed">
                  Ці поля більше не зустрічаються в тексті пункту. Переприв'яжіть питання до актуального поля або видаліть його.
                </p>
              </div>
            </div>
          )}

          {/* Картка списку питань */}
          <div className="bg-white rounded-xl border border-[#E6EAF0] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[12.5px] font-semibold text-[#111827]">
                Список питань
              </label>
              <span className="text-[11.5px] font-medium text-slate-500 tabular-nums">
                {items.length}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-7 bg-[#F7F9FC] rounded-xl border border-dashed border-[#E6EAF0]">
                <HelpCircle className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                <p className="text-[12.5px] font-medium text-slate-500">
                  Для цього пункту ще немає пов'язаних питань.
                </p>
                <p className="text-[11.5px] text-slate-400 mt-0.5">
                  Додайте питання нижче, щоб запитувати дані у користувача під час анкетування.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((q, idx) => {
                  const isMissing = isQuestionFieldMissing(q, availableVariables);
                  return (
                    <div
                      key={q.id || idx}
                      className={`flex items-start justify-between gap-2 p-3 rounded-xl border text-xs ${
                        isMissing
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-[#F7F9FC] border-[#E6EAF0]'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <p className="font-semibold text-[#111827] text-[13px]">{q.label}</p>
                        <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-500 font-mono">
                          <select
                            value={q.type}
                            onChange={(e) => handleTypeChange(q.id, e.target.value as QuestionnaireAnswer['type'])}
                            aria-label={`Тип відповіді: ${q.label}`}
                            className="h-7 px-1.5 bg-white border border-[#E6EAF0] rounded-md font-ui-sans text-[12px] text-slate-700 cursor-pointer focus:outline-none focus:border-[#2563EB]"
                          >
                            {Object.entries(QUESTION_TYPE_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                          </select>
                          {q.affectsVariable && (
                            <span>
                              → Поле:{' '}
                              <strong className={isMissing ? 'text-amber-800 font-semibold line-through' : 'text-[#2563EB] font-semibold'}>
                                [{normalizeVariableRef(q.affectsVariable)}]
                              </strong>
                            </span>
                          )}
                        </div>
                        {q.type === 'select' && (
                          <>
                            <QuestionOptionsInput
                              id={`question-options-${q.id}`}
                              value={(q.options || []).join('\n')}
                              onChange={(text) => handleOptionsChange(q.id, text)}
                            />
                            {parseQuestionOptions((q.options || []).join('\n')).length === 0 && (
                              <p className="text-[11.5px] font-medium text-amber-800">Додайте хоча б один варіант, інакше список в анкеті буде порожнім.</p>
                            )}
                          </>
                        )}
                        {isMissing && (
                          <div className="space-y-1.5 pt-0.5">
                            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Поля [{normalizeVariableRef(q.affectsVariable)}] немає в тексті пункту</span>
                            </div>
                            {availableVariables.length > 0 && (
                              <div className="flex items-center flex-wrap gap-1">
                                <span className="text-[10.5px] text-slate-500">Замінити на:</span>
                                {availableVariables.slice(0, 6).map((v) => (
                                  <button
                                    key={v}
                                    type="button"
                                    onClick={() => handleRemapQuestionVariable(q.id, v)}
                                    className="px-1.5 py-0.5 text-[10.5px] font-mono bg-white hover:bg-[#EEF4FF] text-[#1D4ED8] border border-[#BFDBFE] rounded cursor-pointer transition-colors"
                                  >
                                    [{v}]
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors rounded-lg hover:bg-white cursor-pointer shrink-0"
                        title="Видалити питання"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Картка додавання нового питання */}
          <div className="bg-white rounded-xl p-4 border border-[#E6EAF0] space-y-3">
            <span className="font-semibold text-[12.5px] text-[#111827] block">
              Додати нове питання
            </span>

            <div className="space-y-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Текст питання в анкеті
                </label>
                <input
                  type="text"
                  value={newQuestionForm.label || ''}
                  onChange={(e) => setNewQuestionForm(prev => ({ ...prev, label: e.target.value }))}
                  className="w-full bg-white border border-[#E6EAF0] rounded-lg px-3 py-2 text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  placeholder="Наприклад: Вкажіть розмір неустойки (%)"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                    Змінна в тексті
                  </label>
                  <input
                    type="text"
                    value={newQuestionForm.affectsVariable || ''}
                    onChange={(e) => setNewQuestionForm(prev => ({ ...prev, affectsVariable: e.target.value }))}
                    className="w-full bg-white border border-[#E6EAF0] rounded-lg px-3 py-2 text-[13px] text-[#111827] font-mono placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    placeholder="наприклад: 0,5"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                    Тип відповіді
                  </label>
                  <select
                    value={newQuestionForm.type || 'text'}
                    onChange={(e) => setNewQuestionForm(prev => ({ ...prev, type: e.target.value as any }))}
                    className="w-full bg-white border border-[#E6EAF0] rounded-lg px-3 py-2 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 cursor-pointer"
                  >
                    {Object.entries(QUESTION_TYPE_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                  </select>
                </div>
              </div>

              {newQuestionForm.type === 'select' && (
                <QuestionOptionsInput id="clause-new-question-options" value={newOptions} onChange={setNewOptions} />
              )}

              {availableVariables.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Знайдені поля в тексті пункту (натисніть, щоб підставити):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {availableVariables.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setNewQuestionForm(prev => ({ ...prev, affectsVariable: v }))}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded-md border cursor-pointer transition-colors ${
                          normalizeVariableRef(newQuestionForm.affectsVariable) === v
                            ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                            : 'bg-[#F7F9FC] text-slate-700 border-[#E6EAF0] hover:bg-[#EEF4FF] hover:text-[#1D4ED8] hover:border-[#BFDBFE]'
                        }`}
                      >
                        [{v}]
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleAddQuestion}
                disabled={!canAdd}
                className="w-full h-9 disabled:opacity-50 disabled:cursor-default bg-[#EEF4FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] font-semibold text-[13px] rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Додати питання до списку</span>
              </button>
            </div>
          </div>
        </div>

        {/* Підвал */}
        <div className="px-6 py-3.5 bg-white border-t border-[#E6EAF0] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 bg-white hover:bg-[#F7F9FC] text-slate-700 border border-[#E6EAF0] font-medium rounded-lg text-[13px] transition-colors cursor-pointer"
          >
            Скасувати
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold rounded-lg text-[13px] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Зберегти питання</span>
          </button>
        </div>
      </div>
    </div>
  );
};
