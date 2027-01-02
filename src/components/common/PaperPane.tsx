import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ContractDocument } from '../../types';
import { ContractPaper } from './ContractPaper';

interface PaperPaneProps {
  document: ContractDocument;
  onVariableChange?: (varKey: string, newValue: string) => void;
}

/** The contract as it will be printed, with zoom. */
export const PaperPane: React.FC<PaperPaneProps> = ({ document, onVariableChange }) => {
  const [zoom, setZoom] = useState(100);
  const zoomButton = (label: string, next: number, Icon: typeof Plus) => (
    <button
      type="button"
      onClick={() => setZoom(Math.min(130, Math.max(70, next)))}
      className="w-7 h-7 flex items-center justify-center rounded text-slate-600 hover:bg-[#F1F5F9] cursor-pointer"
      title={label}
      aria-label={label}
    >
      <Icon className="w-3.5 h-3.5" />
    </button>
  );

  return (
    <div className="flex-1 min-w-0 min-h-0 relative flex flex-col overflow-hidden bg-[#F3F5F9]">
      <div data-paper-scroll className="flex-1 overflow-y-auto px-3 sm:px-8 py-4 sm:py-8 pb-20">
        <div
          className="mx-auto transition-transform origin-top"
          style={{
            maxWidth: '820px',
            transform: zoom === 100 ? undefined : `scale(${zoom / 100})`,
            marginBottom: zoom > 100 ? `${(zoom - 100) * 6}px` : undefined,
          }}
        >
          <ContractPaper document={document} readOnly onVariableChange={onVariableChange} variant="formal" />
        </div>
      </div>
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center bg-white border border-[#E6EAF0] rounded-lg shadow-[0_4px_16px_rgba(15,23,42,0.08)] px-1 h-9 gap-1">
        {zoomButton('Зменшити масштаб', zoom - 10, Minus)}
        <span className="text-[12.5px] font-semibold text-[#111827] tabular-nums w-11 text-center select-none">{zoom}%</span>
        {zoomButton('Збільшити масштаб', zoom + 10, Plus)}
      </div>
    </div>
  );
};
