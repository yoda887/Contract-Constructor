import React, { useRef, useState } from 'react';
import { ChevronDown, FileDown } from 'lucide-react';
import { useClickOutside } from '../../hooks/ui/useClickOutside';

export interface DownloadOptions {
  exportAsContentControls?: boolean;
  includeQuestionnairePage?: boolean;
  includeDisabled?: boolean;
}

const VARIANTS: { label: string; hint: string; options: DownloadOptions }[] = [
  { label: 'Обычный документ', hint: 'То же, что в предпросмотре', options: {} },
  { label: 'С полями Word', hint: 'Значения можно менять в самом файле', options: { exportAsContentControls: true } },
  {
    label: 'С полями Word и опросником',
    hint: 'Первая страница — таблица со всеми значениями',
    options: { exportAsContentControls: true, includeQuestionnairePage: true },
  },
  { label: 'Со всеми пунктами', hint: 'Включая отключённые условиями', options: { includeDisabled: true } },
];

/** The only Word export button of the editor. */
export const DownloadMenu: React.FC<{ onDownload: (options: DownloadOptions) => void }> = ({ onDownload }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  return (
    <div className="relative" ref={ref}>
      <div className="flex items-center h-9 bg-white border border-[#BFDBFE] rounded-lg overflow-hidden text-[#2563EB]">
        <button
          type="button"
          onClick={() => onDownload({})}
          aria-label="Скачать DOCX"
          className="h-full px-2.5 sm:px-3.5 text-[13px] font-semibold hover:bg-[#EEF4FF] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileDown className="w-4 h-4" />
          <span className="hidden sm:inline">Скачать DOCX</span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Варианты файла Word"
          aria-expanded={open}
          className="h-full px-1.5 hover:bg-[#EEF4FF] border-l border-[#DBEAFE] transition-colors cursor-pointer"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_10px_28px_rgba(15,23,42,0.12)] py-1.5 z-50">
          {VARIANTS.map((v) => (
            <button
              key={v.label}
              type="button"
              onClick={() => {
                setOpen(false);
                onDownload(v.options);
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-[#F5F8FF] cursor-pointer"
            >
              <span className="block text-[13px] font-medium text-[#111827]">{v.label}</span>
              <span className="block text-[11.5px] text-slate-500">{v.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
