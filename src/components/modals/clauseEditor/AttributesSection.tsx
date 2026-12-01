import React, { useState } from 'react';
import { Star, HelpCircle, AlertTriangle, Variable, Trash2, Plus } from 'lucide-react';

interface AttributesSectionProps {
  isFavorite: boolean;
  onToggleFavorite: () => void;
  questionsCount: number;
  orphanedCount: number;
  onOpenQuestions: () => void;
  /** "Also save to the library" checkbox (document mode only). */
  showSaveAlsoToLibrary: boolean;
  saveAlsoToLibrary: boolean;
  onSaveAlsoToLibraryChange: (value: boolean) => void;
  /** [fields] found in the clause text. */
  extractedVariables: string[];
  /** Custom XML attributes (<attributes><attr name value/></attributes>). */
  attributes: Record<string, string>;
  onAddAttribute: (name: string, value: string) => void;
  onRemoveAttribute: (name: string) => void;
}

/** "Attributes" section: favorite, questionnaire badge, [fields] from the text, custom attributes. */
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
    <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 space-y-2.5">
      <div className="flex items-center flex-wrap gap-2.5">
        <button
          type="button"
          onClick={onToggleFavorite}
          className={`px-3 py-1.5 rounded text-xs font-bold transition-all flex items-center space-x-1.5 border cursor-pointer ${
            isFavorite
              ? 'bg-[#fff3cd] border-[#f5a623] text-[#856404]'
              : 'bg-[#fafafa] border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Star className={`w-4 h-4 ${isFavorite ? 'fill-[#f5a623] text-[#f5a623]' : 'text-slate-400'}`} />
          <span>Избранное</span>
        </button>

        {questionsCount > 0 && (
          <button
            type="button"
            onClick={onOpenQuestions}
            className={`text-xs px-2.5 py-1 rounded-full font-bold flex items-center space-x-1 border cursor-pointer transition-colors ${
              orphanedCount > 0
                ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
            }`}
            title={
              orphanedCount > 0
                ? 'Некоторые вопросы ссылаются на поля, отсутствующие в тексте пункта'
                : 'Открыть список вопросов анкеты'
            }
          >
            {orphanedCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <HelpCircle className="w-3.5 h-3.5" />
            )}
            <span>
              Вопросов Q&A: {questionsCount}
              {orphanedCount > 0 ? ` (устаревших: ${orphanedCount})` : ''}
            </span>
          </button>
        )}

        {showSaveAlsoToLibrary && (
          <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer bg-slate-50 border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors ml-auto">
            <input
              type="checkbox"
              checked={saveAlsoToLibrary}
              onChange={(e) => onSaveAlsoToLibraryChange(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <span>Сохранить также в общую библиотеку</span>
          </label>
        )}
      </div>

      {/* Dynamically computed [fields] from clause text */}
      {extractedVariables.length > 0 && (
        <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-0.5">
            <Variable className="w-3.5 h-3.5 text-amber-600" />
            <span>Поля из текста ({extractedVariables.length}):</span>
          </span>
          {extractedVariables.map((fieldName) => (
            <span
              key={fieldName}
              className="px-2 py-0.5 bg-amber-50 border border-amber-200 rounded text-[11px] font-mono text-amber-900"
            >
              [{fieldName}]
            </span>
          ))}
        </div>
      )}

      {/* Custom XML <attributes><attr name="..." value="..."/></attributes> */}
      {Object.keys(attributes).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(attributes).map(([attrKey, attrVal]) => (
            <div
              key={attrKey}
              className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md text-xs text-slate-700"
            >
              <span className="font-bold text-slate-800">{attrKey}:</span>
              <span>{attrVal}</span>
              <button
                type="button"
                onClick={() => onRemoveAttribute(attrKey)}
                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                title="Удалить атрибут"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={newAttrName}
          onChange={(e) => setNewAttrName(e.target.value)}
          placeholder="Имя атрибута"
          className="flex-1 bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500"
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
          placeholder="Значение (напр. 5)"
          className="flex-1 bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500"
        />
        <button
          type="button"
          onClick={handleAddCustomAttribute}
          disabled={!newAttrName.trim()}
          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 border border-slate-300 rounded text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Атрибут</span>
        </button>
      </div>
    </div>
  );
};
