import React, { useState, useEffect } from 'react';
import { useEscapeKey } from '../../hooks/ui/useEscapeKey';
import { X, GitBranch, Check, Sparkles, HelpCircle } from 'lucide-react';

interface DslConditionBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableVariables?: string[];
  initialSelectedText?: string;
  onInsert: (dslText: string) => void;
}

export const DslConditionBuilderModal: React.FC<DslConditionBuilderModalProps> = ({
  isOpen,
  onClose,
  availableVariables = [],
  initialSelectedText = '',
  onInsert
}) => {
  const [selectedVar, setSelectedVar] = useState<string>('');
  const [customVar, setCustomVar] = useState<string>('');
  const [operator, setOperator] = useState<string>('==');
  const [value, setValue] = useState<string>('');
  const [trueText, setTrueText] = useState<string>('');
  const [hasElse, setHasElse] = useState<boolean>(false);
  const [falseText, setFalseText] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      if (availableVariables.length > 0) {
        setSelectedVar(availableVariables[0]);
      } else {
        setSelectedVar('CUSTOM');
        setCustomVar('ЗМІННА');
      }
      setTrueText(initialSelectedText || 'Текст при виконанні умови');
      setFalseText('Альтернативний текст');
      setHasElse(false);
      setOperator('==');
      setValue('значення');
    }
  }, [isOpen, initialSelectedText, availableVariables]);

  useEscapeKey(onClose, isOpen);

  if (!isOpen) return null;

  const actualVarName = selectedVar === 'CUSTOM' ? customVar.trim() : selectedVar;
  const cleanVarName = actualVarName.replace(/^\[|\]$/g, '').trim().toUpperCase();

  let conditionExpr = '';
  if (operator === 'EXISTS') {
    conditionExpr = `[${cleanVarName || 'ЗМІННА'}]`;
  } else {
    const valClean = value.trim();
    const formattedVal = (valClean.startsWith("'") && valClean.endsWith("'")) || (valClean.startsWith('"') && valClean.endsWith('"')) || !isNaN(Number(valClean))
      ? valClean
      : `'${valClean}'`;

    conditionExpr = `[${cleanVarName || 'ЗМІННА'}] ${operator} ${formattedVal}`;
  }

  const generatedDsl = hasElse
    ? `{IF ${conditionExpr}} ${trueText} {ELSE} ${falseText} {ENDIF}`
    : `{IF ${conditionExpr}} ${trueText} {ENDIF}`;

  const handleInsert = () => {
    onInsert(generatedDsl);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/35 backdrop-blur-[2px] p-4 font-ui-sans">
      <div className="bg-[#F7F9FC] rounded-2xl shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Шапка */}
        <div className="bg-white border-b border-[#E6EAF0] px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#EEF4FF] rounded-xl border border-[#BFDBFE] flex items-center justify-center shrink-0">
              <GitBranch className="w-4 h-4 text-[#2563EB]" />
            </div>
            <div>
              <h3 className="font-bold text-[15px] text-[#111827] flex items-center gap-2">
                <span>Конструктор умов DSL</span>
                <span className="text-[11px] bg-[#EEF4FF] text-[#1D4ED8] font-mono px-2 py-0.5 rounded-md border border-[#BFDBFE]">
                  {`{IF ...}`}
                </span>
              </h3>
              <p className="text-[12px] text-slate-500 mt-0.5">
                Візуальне проєктування логічних розгалужень у тексті пункту
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="p-1.5 text-slate-400 hover:text-[#111827] hover:bg-[#F7F9FC] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Тіло */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
          {/* Крок 1 */}
          <div className="bg-white p-4 rounded-xl border border-[#E6EAF0] space-y-3">
            <label className="font-semibold text-[#111827] text-[13px] flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-[11px] font-bold tabular-nums">1</span>
              <span>Логічна умова (IF)</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Змінна:
                </label>
                <select
                  value={selectedVar}
                  onChange={(e) => setSelectedVar(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-[#E6EAF0] rounded-lg font-mono text-[12.5px] font-semibold text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 cursor-pointer"
                >
                  {availableVariables.map((v) => (
                    <option key={v} value={v}>
                      [{v}]
                    </option>
                  ))}
                  <option value="CUSTOM">+ Власна змінна...</option>
                </select>

                {selectedVar === 'CUSTOM' && (
                  <input
                    type="text"
                    value={customVar}
                    onChange={(e) => setCustomVar(e.target.value)}
                    placeholder="ЗМІННА"
                    className="w-full mt-2 px-2.5 py-2 bg-white border border-[#E6EAF0] rounded-lg font-mono text-[12.5px] uppercase focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                )}
              </div>

              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Оператор:
                </label>
                <select
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-[#E6EAF0] rounded-lg text-[12.5px] font-medium text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 cursor-pointer"
                >
                  <option value="==">Дорівнює (==)</option>
                  <option value="!=">Не дорівнює (!=)</option>
                  <option value=">">Більше (&gt;)</option>
                  <option value="<">Менше (&lt;)</option>
                  <option value=">=">Більше або дорівнює (&gt;=)</option>
                  <option value="<=">Менше або дорівнює (&lt;=)</option>
                  <option value="EXISTS">Заповнена / Не порожня</option>
                </select>
              </div>

              {operator !== 'EXISTS' && (
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                    Значення для порівняння:
                  </label>
                  <input
                    type="text"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder="30% / 100000 / Так"
                    className="w-full px-2.5 py-2 bg-white border border-[#E6EAF0] rounded-lg font-mono text-[12.5px] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Крок 2 */}
          <div className="bg-white p-4 rounded-xl border border-[#E6EAF0] space-y-2.5">
            <label className="font-semibold text-[#111827] text-[13px] flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[11px] font-bold tabular-nums">2</span>
              <span>Текст, якщо умова ВИКОНУЄТЬСЯ (True)</span>
            </label>
            <textarea
              rows={2}
              value={trueText}
              onChange={(e) => setTrueText(e.target.value)}
              placeholder="Текст, який з'явиться в документі при істинній умові..."
              className="w-full p-2.5 bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400"
            />
          </div>

          {/* Крок 3 */}
          <div className="bg-white p-4 rounded-xl border border-[#E6EAF0] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#111827] text-[13px] flex items-center gap-2 cursor-pointer">
                <span className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[11px] font-bold tabular-nums">3</span>
                <span>Додати альтернативну гілку {`{ELSE}`}</span>
              </label>
              <input
                type="checkbox"
                checked={hasElse}
                onChange={(e) => setHasElse(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer"
              />
            </div>

            {hasElse && (
              <textarea
                rows={2}
                value={falseText}
                onChange={(e) => setFalseText(e.target.value)}
                placeholder="Текст, який з'явиться в документі, якщо умова НЕ виконується..."
                className="w-full p-2.5 bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
              />
            )}
          </div>

          {/* Візуальна схема */}
          <div className="p-4 bg-[#EEF4FF]/60 rounded-xl border border-[#BFDBFE] space-y-2">
            <span className="text-[11.5px] font-semibold text-[#1D4ED8] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Візуальна схема правил:</span>
            </span>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
              <div className="px-3 py-1.5 bg-[#2563EB] text-white rounded-lg font-mono font-semibold text-center shrink-0">
                IF {conditionExpr}
              </div>
              <div className="hidden sm:block text-[#2563EB] font-bold">→</div>
              <div className="flex-1 px-3 py-1.5 bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] rounded-lg font-medium text-xs">
                <span className="font-semibold text-[#059669]">True: </span>{trueText || '(Текст)'}
              </div>
              {hasElse && (
                <>
                  <div className="hidden sm:block text-amber-500 font-bold">/</div>
                  <div className="flex-1 px-3 py-1.5 bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] rounded-lg font-medium text-xs">
                    <span className="font-semibold text-amber-700">Else: </span>{falseText || '(Альтернатива)'}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Згенерований код */}
          <div className="space-y-1.5">
            <label className="font-semibold text-[#111827] text-[12px] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Згенерований код DSL:</span>
            </label>
            <div className="p-3 bg-white text-[#1D4ED8] rounded-xl font-mono text-[12px] break-all border border-[#E6EAF0]">
              {generatedDsl}
            </div>
          </div>
        </div>

        {/* Підвал */}
        <div className="px-6 py-3.5 bg-white border-t border-[#E6EAF0] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11.5px] text-slate-500 flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Код буде вставлено в поточну позицію курсора</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 bg-white hover:bg-[#F7F9FC] text-slate-700 font-medium rounded-lg border border-[#E6EAF0] text-[13px] transition-colors cursor-pointer"
            >
              Скасувати
            </button>
            <button
              type="button"
              onClick={handleInsert}
              className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold rounded-lg text-[13px] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Вставити в текст</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
