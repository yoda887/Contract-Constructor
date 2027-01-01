import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

interface AttributesSectionProps {
  attributes: Record<string, string>;
  onAddAttribute: (name: string, value: string) => void;
  onRemoveAttribute: (name: string) => void;
}

/** Довільні атрибути пункту (назва: значення). */
export const AttributesSection: React.FC<AttributesSectionProps> = ({ attributes, onAddAttribute, onRemoveAttribute }) => {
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
    <div className="space-y-2 min-w-0">
      <span className="block text-[12px] font-medium text-slate-600">Атрибути</span>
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

      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          value={newAttrName}
          onChange={(e) => setNewAttrName(e.target.value)}
          placeholder="Назва атрибута"
          className="min-w-0 h-9 bg-white border border-[#E6EAF0] rounded-lg px-3 text-[12.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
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
          className="min-w-0 h-9 bg-white border border-[#E6EAF0] rounded-lg px-3 text-[12.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
        />
        <button
          type="button"
          onClick={handleAddCustomAttribute}
          disabled={!newAttrName.trim()}
          className="col-span-2 h-9 px-3 bg-white hover:bg-[#EEF4FF] disabled:opacity-40 text-[#1D4ED8] border border-[#BFDBFE] rounded-lg text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Атрибут</span>
        </button>
      </div>
    </div>
  );
};
