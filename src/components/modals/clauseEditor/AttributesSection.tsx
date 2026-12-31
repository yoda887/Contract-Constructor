import React, { useState } from 'react';
import { Star, HelpCircle, AlertTriangle, Variable, Trash2, Plus } from 'lucide-react';

interface AttributesSectionProps {
  isFavorite: boolean;
  onToggleFavorite: () => void;
  questionsCount: number;
  orphanedCount: number;
  onOpenQuestions: () => void;
  /** Чекбокс «Зберегти також до загальної бібліотеки» (лише в режимі договору). */
  showSaveAlsoToLibrary: boolean;
  saveAlsoToLibrary: boolean;
  onSaveAlsoToLibraryChange: (value: boolean) => void;
  /** [поля], знайдені в тексті пункту. */
  extractedVariables: string[];
  /** Користувацькі XML-атрибути (<attributes><attr name value/></attributes>). */
  attributes: Record<string, string>;
  onAddAttribute: (name: string, value: string) => void;
  onRemoveAttribute: (name: string) => void;
}

/** Секція атрибутів пункту: вибране, питання анкети, знайдені [поля] та власні атрибути. */
export const AttributesSection: React.FC<AttributesSectionProps> = ({
  isFavorite,
  onToggleFavorite,
  questionsCount,
  orphanedCount,
  onOpenQuestions,
  showSaveAlsoToLibrary,
  saveAlsoToLibrary,
  onSaveAlsoToLibraryChange,
  extractedVariables,
  attributes,
  onAddAttribute,
  onRemoveAttribute,
}) => {
  const [newAttrName, setNewAttrName] = useState('');
  const [newAttrValue, setNewAttrValue] = useState('');

  const handleAddCustomAttribute = () => {
    const key = newAttrName.trim();
    if (!key) return;
    onAddAttribute(key, newAttrValue.trim());
    setNewAttrName('');
    setNewAttrValue('');
  };

  return (
    <div className="space-y-3 min-w-0">
      <div className="flex items-center flex-wrap gap-2">
        <button
          type="button"
          onClick={onToggleFavorite}
          className={`h-8 px-3 rounded-lg text-[12.5px] font-medium transition-colors flex items-center gap-1.5 border cursor-pointer ${
            isFavorite
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              : 'bg-white border-[#E6EAF0] text-slate-700 hover:bg-[#F7F9FC]'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-slate-400'}`} />
          <span>Вибране</span>
        </button>

        {questionsCount > 0 && (
          <button
            type="button"
            onClick={onOpenQuestions}
            className={`h-8 px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 border cursor-pointer transition-colors ${
              orphanedCount > 0
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E] hover:bg-[#FEF3C7]'
                : 'bg-[#EEF4FF] border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#DBEAFE]'
            }`}
            title={
              orphanedCount > 0
                ? 'Деякі питання посилаються на поля, яких немає в тексті пункту'
                : 'Відкрити список питань анкети'
            }
          >
            {orphanedCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            ) : (
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              Питань в анкеті: {questionsCount}
              {orphanedCount > 0 ? ` (застарілих: ${orphanedCount})` : ''}
            </span>
          </button>
        )}

        {showSaveAlsoToLibrary && (
          <label className="flex items-center gap-2 text-[12.5px] font-medium text-slate-700 cursor-pointer bg-[#F7F9FC] border border-[#E6EAF0] px-3 h-8 rounded-lg hover:bg-[#EEF4FF] hover:border-[#BFDBFE] transition-colors sm:ml-auto select-none">
            <input
              type="checkbox"
              checked={saveAlsoToLibrary}
              onChange={(e) => onSaveAlsoToLibraryChange(e.target.checked)}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 accent-[#2563EB] cursor-pointer"
            />
            <span>Зберегти також до загальної бібліотеки</span>
          </label>
        )}
      </div>

      {/* Знайдені [поля] у тексті пункту */}
      {extractedVariables.length > 0 && (
        <div className="flex items-center flex-wrap gap-1.5">
          <span className="text-[12px] font-medium text-slate-500 flex items-center gap-1 mr-1">
            <Variable className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Поля з тексту ({extractedVariables.length}):</span>
          </span>
          {extractedVariables.map((fieldName) => (
            <span
              key={fieldName}
              className="px-2 py-0.5 bg-[#EEF4FF] border border-[#BFDBFE] rounded-md text-[11.5px] font-mono text-[#1D4ED8]"
            >
              [{fieldName}]
            </span>
          ))}
        </div>
      )}

      {/* Користувацькі атрибути */}
      {Object.keys(attributes).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(attributes).map(([attrKey, attrVal]) => (
            <div
              key={attrKey}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg text-[12px] text-slate-700"
            >
              <span className="font-semibold text-[#111827]">{attrKey}:</span>
              <span>{attrVal}</span>
              <button
                type="button"
                onClick={() => onRemoveAttribute(attrKey)}
                className="text-slate-400 hover:text-rose-600 cursor-pointer transition-colors"
                title="Видалити атрибут"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          type="text"
          value={newAttrName}
          onChange={(e) => setNewAttrName(e.target.value)}
          placeholder="Назва атрибута"
          className="flex-1 h-9 bg-white border border-[#E6EAF0] rounded-lg px-3 text-[12.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
        />
        <input
          type="text"
          value={newAttrValue}
          onChange={(e) => setNewAttrValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustomAttribute();
            }
          }}
          placeholder="Значення (напр. 5)"
          className="flex-1 h-9 bg-white border border-[#E6EAF0] rounded-lg px-3 text-[12.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
        />
        <button
          type="button"
          onClick={handleAddCustomAttribute}
          disabled={!newAttrName.trim()}
          className="h-9 px-3 bg-white hover:bg-[#EEF4FF] disabled:opacity-40 text-[#1D4ED8] border border-[#BFDBFE] rounded-lg text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Атрибут</span>
        </button>
      </div>
    </div>
  );
};
