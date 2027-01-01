import React, { useState } from 'react';
import { Check, FileDown, Minus, Plus, ChevronDown } from 'lucide-react';
import { ContractDocument } from '../../types';
import { ContractPaper } from '../common/ContractPaper';
import { DocumentOutlineSidebar } from './DocumentOutlineSidebar';

interface DocumentPreviewViewProps {
  document: ContractDocument;
  onVariableChange?: (varKey: string, newValue: string) => void;
  onDownloadDocx: (opts?: { exportAsContentControls?: boolean; includeQuestionnairePage?: boolean }) => void;
  onCreateContract: () => void;
  canWrite: boolean;
  onGoToStep: () => void;
}

const STEPS = [
  { id: 0, label: 'Общая информация' },
  { id: 1, label: 'Стороны договора' },
  { id: 2, label: 'Вопросы анкеты' },
  { id: 3, label: 'Поля и переменные' },
  { id: 4, label: 'Проверка и создание' },
] as const;

export const DocumentPreviewView: React.FC<DocumentPreviewViewProps> = ({
  document,
  onVariableChange,
  onDownloadDocx,
  onCreateContract,
  canWrite,
  onGoToStep,
}) => {
  const [zoom, setZoom] = useState(100);
  const [showExportMenu, setShowExportMenu] = useState(false);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F3F5F9] overflow-hidden font-ui-sans">
      {/* Top stepper + action strip (Screen 4 reference) */}
      <div className="bg-white border-b border-[#E6EAF0] px-6 py-3 shrink-0">
        <div className="max-w-[1380px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto min-w-0">
            {STEPS.map((item, idx) => {
              const isCompleted = item.id < 4;
              const isActive = item.id === 4;
              return (
                <React.Fragment key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) onGoToStep();
                    }}
                    className="flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                        isActive
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-[#EEF4FF] text-[#2563EB]'
                      }`}
                    >
                      {isCompleted ? <Check className="w-3 h-3 stroke-[2.5]" /> : item.id + 1}
                    </span>
                    <span
                      className={`text-[12px] whitespace-nowrap ${
                        isActive ? 'font-bold text-[#111827]' : 'font-medium text-slate-500'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <div className="w-5 h-px bg-[#CBD5E1] shrink-0 hidden sm:block" />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <div className="flex items-center h-9 bg-white border border-[#BFDBFE] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => onDownloadDocx({ exportAsContentControls: false })}
                  className="h-full px-3.5 text-[13px] font-semibold text-[#2563EB] hover:bg-[#EEF4FF] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Скачать DOCX</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExportMenu((v) => !v)}
                  className="h-full px-1.5 text-[#2563EB] hover:bg-[#EEF4FF] border-l border-[#DBEAFE] transition-colors cursor-pointer"
                  title="Параметры экспорта Word"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
              {showExportMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_10px_28px_rgba(15,23,42,0.12)] py-1.5 z-50 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadDocx({ exportAsContentControls: false });
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F5F8FF] text-[#111827] font-medium cursor-pointer"
                  >
                    Обычный документ (.docx)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadDocx({ exportAsContentControls: true, includeQuestionnairePage: true });
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F5F8FF] text-[#111827] font-medium cursor-pointer border-t border-[#F1F5F9]"
                  >
                    Content Control + Опросник
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadDocx({ exportAsContentControls: true, includeQuestionnairePage: false });
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F5F8FF] text-[#111827] font-medium cursor-pointer border-t border-[#F1F5F9]"
                  >
                    Только Content Control
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onCreateContract}
              disabled={!canWrite}
              title={canWrite ? 'Сохранить договор' : 'Недостаточно прав для сохранения договора'}
              className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded-lg text-[13px] font-semibold shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              Создать договор
            </button>
          </div>
        </div>
      </div>

      {/* Main content: Centered Formal A4 sheet + Right outline */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 relative flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8 pb-20">
            <div
              className="mx-auto transition-transform origin-top"
              style={{
                maxWidth: '820px',
                transform: `scale(${zoom / 100})`,
                marginBottom: zoom > 100 ? `${(zoom - 100) * 6}px` : undefined,
              }}
            >
              <ContractPaper
                document={document}
                readOnly={true}
                onVariableChange={onVariableChange}
                variant="formal"
              />
            </div>
          </div>

          {/* Floating zoom controls matching Screen 4 reference */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center bg-white border border-[#E6EAF0] rounded-lg shadow-[0_4px_16px_rgba(15,23,42,0.08)] px-1 h-9 gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(70, z - 10))}
              className="w-7 h-7 flex items-center justify-center rounded text-slate-600 hover:bg-[#F1F5F9] cursor-pointer"
              title="Уменьшить масштаб"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-[12.5px] font-semibold text-[#111827] tabular-nums w-11 text-center select-none">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(130, z + 10))}
              className="w-7 h-7 flex items-center justify-center rounded text-slate-600 hover:bg-[#F1F5F9] cursor-pointer"
              title="Увеличить масштаб"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right document structure outline */}
        <aside className="hidden lg:flex w-[268px] shrink-0 border-l border-[#E6EAF0] bg-white">
          <DocumentOutlineSidebar document={document} title="Структура документа" includeDisabled={false} className="w-full" />
        </aside>
      </div>
    </div>
  );
};
