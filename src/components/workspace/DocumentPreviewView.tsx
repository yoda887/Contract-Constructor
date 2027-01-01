import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ContractDocument } from '../../types';
import { ContractPaper } from '../common/ContractPaper';
import { DocumentOutlineSidebar } from './DocumentOutlineSidebar';
import { ContractStepper } from './ContractStepper';
import { PREVIEW_STEP } from '../../utils/contractSteps';

interface DocumentPreviewViewProps {
  document: ContractDocument;
  qaAnswers: Record<string, any>;
  onVariableChange?: (varKey: string, newValue: string) => void;
  onCreateContract: () => void;
  canWrite: boolean;
  onGoToStep: (step: number) => void;
}

export const DocumentPreviewView: React.FC<DocumentPreviewViewProps> = ({
  document,
  qaAnswers,
  onVariableChange,
  onCreateContract,
  canWrite,
  onGoToStep,
}) => {
  const [zoom, setZoom] = useState(100);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F3F5F9] overflow-hidden font-ui-sans">
      <div className="bg-white border-b border-[#E6EAF0] px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-[1380px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <ContractStepper document={document} qaAnswers={qaAnswers} activeStep={PREVIEW_STEP} onGoToStep={onGoToStep} />
          <div className="shrink-0">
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
