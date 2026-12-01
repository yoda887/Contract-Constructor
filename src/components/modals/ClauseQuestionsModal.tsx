import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, Plus, Trash2, HelpCircle, AlertTriangle } from 'lucide-react';
import { QuestionnaireAnswer } from '../../types';
import { findOrphanedQuestions, isQuestionFieldMissing, normalizeVariableRef } from '../../utils/clauseFields';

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

  if (!isOpen) return null;

  const handleAddQuestion = () => {
    if (!newQuestionForm.label?.trim()) return;
    const cleanVar = normalizeVariableRef(newQuestionForm.affectsVariable);
    const q: QuestionnaireAnswer = {
      id: `q-${Date.now()}`,
      label: newQuestionForm.label.trim(),
      type: newQuestionForm.type || 'text',
      value: newQuestionForm.type === 'boolean' ? true : '',
      affectsVariable: cleanVar || undefined
    };

    setItems(prev => [...prev, q]);
    setNewQuestionForm({ label: '', type: 'text', affectsVariable: '' });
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

  const handleApply = () => {
    onSave(items);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[85vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Вопросы анкеты Q&A
              </h3>
              {clauseName && (
                <p className="text-xs text-slate-500 truncate max-w-xs font-medium">
                  Клауза: {clauseName}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning if questions reference fields removed from clause text */}
        {orphanedList.length > 0 && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">
                Обнаружены вопросы с отсутствующими полями ({orphanedList.length})
              </p>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Эти поля больше не встречаются в тексте пункта (например, были переименованы или удалены в ClauseBuddy). Вы можете перепривязать вопрос к актуальному полю или удалить его.
              </p>
            </div>
          </div>
        )}

        {/* Existing Questions List */}
        <div className="space-y-3">
          <label className="block text-xs font-bold text-slate-700">
            Список вопросов ({items.length})
          </label>

          {items.length === 0 ? (
            <div className="text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <HelpCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-500">
                Для этой клаузы еще нет связанных вопросов.
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Добавьте вопросы ниже, чтобы запрашивать данные у пользователя в анкете.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {items.map((q, idx) => {
                const isMissing = isQuestionFieldMissing(q, availableVariables);
                return (
                  <div
                    key={q.id || idx}
                    className={`flex items-start justify-between p-3 rounded-xl border text-xs space-x-2 ${
                      isMissing
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <p className="font-bold text-slate-800">{q.label}</p>
                      <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-500 font-mono">
                        <span className="bg-slate-200/70 text-slate-700 px-1.5 py-0.5 rounded font-semibold text-[10px]">
                          {q.type}
                        </span>
                        {q.affectsVariable && (
                          <span>
                            → Поле:{' '}
                            <strong className={isMissing ? 'text-amber-800 font-bold line-through' : 'text-blue-600 font-bold'}>
                              [{normalizeVariableRef(q.affectsVariable)}]
                            </strong>
                          </span>
                        )}
                      </div>
                      {isMissing && (
                        <div className="space-y-1.5 pt-0.5">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Поля [{normalizeVariableRef(q.affectsVariable)}] нет в тексте пункта</span>
                          </div>
                          {availableVariables.length > 0 && (
                            <div className="flex items-center flex-wrap gap-1">
                              <span className="text-[10px] text-slate-500">Заменить на:</span>
                              {availableVariables.slice(0, 6).map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => handleRemapQuestionVariable(q.id, v)}
                                  className="px-1.5 py-0.5 text-[10px] font-mono bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded cursor-pointer transition-colors"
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
                      className="p-1 text-slate-400 hover:text-rose-600 transition-colors rounded-md hover:bg-white cursor-pointer shrink-0"
                      title="Удалить вопрос"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add New Question Section */}
        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-3">
          <span className="font-extrabold text-xs text-slate-800 block">
            Добавить новый вопрос
          </span>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Текст вопроса в анкете
              </label>
              <input
                type="text"
                value={newQuestionForm.label || ''}
                onChange={(e) => setNewQuestionForm(prev => ({ ...prev, label: e.target.value }))}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder="Например: Укажите размер неустойки (%)"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Переменная в тексте
                </label>
                <input
                  type="text"
                  value={newQuestionForm.affectsVariable || ''}
                  onChange={(e) => setNewQuestionForm(prev => ({ ...prev, affectsVariable: e.target.value }))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="например: 0,5"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Тип ответа
                </label>
                <select
                  value={newQuestionForm.type || 'text'}
                  onChange={(e) => setNewQuestionForm(prev => ({ ...prev, type: e.target.value as any }))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="text">Текст (text)</option>
                  <option value="number">Число (number)</option>
                  <option value="boolean">Да / Нет (boolean)</option>
                  <option value="select">Выбор из списка</option>
                </select>
              </div>
            </div>

            {availableVariables.length > 0 && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-500 block">
                  Найденные поля в тексте пункта (нажмите, чтобы подставить):
                </span>
                <div className="flex flex-wrap gap-1">
                  {availableVariables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setNewQuestionForm(prev => ({ ...prev, affectsVariable: v }))}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded border cursor-pointer transition-colors ${
                        normalizeVariableRef(newQuestionForm.affectsVariable) === v
                          ? 'bg-blue-600 text-white border-blue-700 font-bold'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50 hover:border-blue-300'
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
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2 px-3 rounded-lg flex items-center justify-center space-x-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить вопрос в список</span>
            </button>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 rounded-xl text-xs transition-colors cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Сохранить вопросы</span>
          </button>
        </div>

      </div>
    </div>
  );
};

