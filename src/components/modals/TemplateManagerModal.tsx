import React, { useState } from 'react';
import { X, Save, Plus, FileText, CheckCircle2, Trash2, FileUp } from 'lucide-react';
import { SampleTemplate, Clause } from '../../types';

interface TemplateManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  templates: SampleTemplate[];
  availableClauses: Clause[];
  onSelectTemplate: (templateId: string) => void;
  onSaveTemplate: (template: SampleTemplate) => void;
  onDeleteTemplate?: (templateId: string) => void;
  onOpenDocxImport?: () => void;
  mode?: 'select' | 'create';
}

export const TemplateManagerModal: React.FC<TemplateManagerModalProps> = ({
  isOpen,
  onClose,
  templates,
  availableClauses,
  onSelectTemplate,
  onSaveTemplate,
  onDeleteTemplate,
  onOpenDocxImport,
  mode = 'select'
}) => {
  const [newTemplate, setNewTemplate] = useState<Partial<SampleTemplate>>({
    name: '',
    category: 'Поставка',
    description: '',
    partyARole: 'Поставщик',
    partyBRole: 'Покупатель',
    clauseIds: []
  });

  if (!isOpen) return null;

  const handleCreateNewTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplate.name) return;

    const roleA = newTemplate.partyARole || 'Сторона 1';
    const roleB = newTemplate.partyBRole || 'Сторона 2';

    const tpl: SampleTemplate = {
      id: `tpl-${Date.now()}`,
      name: newTemplate.name,
      category: newTemplate.category || 'Поставка',
      description: newTemplate.description || '',
      partyARole: roleA,
      partyBRole: roleB,
      clauseIds: newTemplate.clauseIds || [],
      questionnaire: [],
      customVariables: {}
    };

    onSaveTemplate(tpl);
    onSelectTemplate(tpl.id);

    // Reset form
    setNewTemplate({
      name: '',
      category: 'Поставка',
      description: '',
      partyARole: 'Поставщик',
      partyBRole: 'Покупатель',
      clauseIds: []
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] font-ui-sans flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] space-y-5">
        
        <div className="flex items-center justify-between border-b border-[#E6EAF0] pb-3">
          <div className="flex items-center space-x-2">
            <FileText className="w-5 h-5 text-amber-500" />
            <h2 className="font-black text-base text-[#111827]">
              {mode === 'create' ? 'Создание нового шаблона' : 'Выбор шаблона договора'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* EXISTING TEMPLATES (ONLY IN SELECT MODE) */}
        {mode === 'select' && (
          <div className="space-y-3">
            <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
              Доступные образцы ({templates.length})
            </span>

            {templates.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-[#F7F9FC] rounded-xl border border-dashed border-[#E6EAF0]">
                Нет сохраненных шаблонов.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {templates.map(tpl => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between bg-[#F7F9FC] border border-[#E6EAF0] p-2.5 rounded-xl hover:border-amber-300 transition-colors"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-[#111827]">{tpl.name}</h4>
                      <p className="text-[10px] text-slate-500">{tpl.description}</p>
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => {
                          onSelectTemplate(tpl.id);
                          onClose();
                        }}
                        className="bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold px-3 py-1 rounded-lg transition-colors shadow-2xs"
                      >
                        Выбрать
                      </button>

                      {onDeleteTemplate && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onDeleteTemplate(tpl.id);
                          }}
                          title="Удалить шаблон"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#E6EAF0] flex items-center justify-between">
              {onOpenDocxImport ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocxImport();
                  }}
                  className="bg-[#EEF4FF] hover:bg-blue-100 text-[#1D4ED8] font-bold px-3 py-1.5 rounded-xl text-xs transition-colors flex items-center space-x-1.5 border border-[#BFDBFE] cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-[#2563EB]" />
                  <span>Импорт из Word (.docx)</span>
                </button>
              ) : <span />}

              <button
                type="button"
                onClick={onClose}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 rounded-xl text-xs transition-colors cursor-pointer"
              >
                Закрыть
              </button>
            </div>
          </div>
        )}

        {/* FORM TO CREATE NEW TEMPLATE (ONLY IN CREATE MODE) */}
        {mode === 'create' && (
          <form onSubmit={handleCreateNewTemplate} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Название шаблона</label>
              <input
                type="text"
                required
                value={newTemplate.name || ''}
                onChange={(e) => setNewTemplate(prev => ({ ...prev, name: e.target.value }))}
                className="w-full bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg px-3 py-1.5 font-bold text-[#111827] focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                placeholder="например: Договор оказания юридических услуг"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Роль Стороны 1</label>
                <input
                  type="text"
                  value={newTemplate.partyARole || 'Поставщик'}
                  onChange={(e) => setNewTemplate(prev => ({ ...prev, partyARole: e.target.value }))}
                  className="w-full bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg px-3 py-1.5 font-medium text-[#111827]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Роль Стороны 2</label>
                <input
                  type="text"
                  value={newTemplate.partyBRole || 'Покупатель'}
                  onChange={(e) => setNewTemplate(prev => ({ ...prev, partyBRole: e.target.value }))}
                  className="w-full bg-[#F7F9FC] border border-[#E6EAF0] rounded-lg px-3 py-1.5 font-medium text-[#111827]"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 rounded-xl transition-colors"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="bg-amber-500 hover:bg-amber-600 text-white font-bold px-4 py-2 rounded-xl transition-colors shadow-2xs flex items-center space-x-1"
              >
                <Plus className="w-4 h-4" />
                <span>Создать и открыть</span>
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};
