import React from 'react';
import { Check, FileText } from 'lucide-react';
import { ContractDocument } from '../../types';

interface SuccessViewProps {
  document: ContractDocument;
  onDownloadDocx: () => void;
  onCreateAnother: () => void;
  onBackToContract: () => void;
  onBackToList: () => void;
}

export const SuccessView: React.FC<SuccessViewProps> = ({
  document,
  onDownloadDocx,
  onCreateAnother,
  onBackToContract,
  onBackToList,
}) => {
  const clauseCount = document.clauses?.length || 0;

  return (
    <div className="min-h-screen w-full bg-white flex items-center justify-center p-6 font-ui-sans">
      <div className="max-w-md w-full text-center space-y-6">
        {/* Crisp document + mint check emblem with subtle geometric confetti */}
        <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
          <svg viewBox="0 0 128 128" className="w-full h-full" aria-hidden="true">
            <rect x="20" y="24" width="6" height="6" rx="1" fill="#F59E0B" transform="rotate(18 23 27)" opacity="0.7" />
            <circle cx="102" cy="26" r="3" fill="#2563EB" opacity="0.65" />
            <rect x="108" y="64" width="7" height="4" rx="1" fill="#10B981" transform="rotate(-25 111 66)" opacity="0.7" />
            <circle cx="16" cy="78" r="3" fill="#EF4444" opacity="0.55" />
            <circle cx="94" cy="100" r="2.5" fill="#F59E0B" opacity="0.65" />
            <rect x="34" y="102" width="5" height="5" rx="1" fill="#2563EB" transform="rotate(32 36 104)" opacity="0.45" />
            <rect x="34" y="22" width="60" height="80" rx="8" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="46" y="42" width="36" height="4" rx="2" fill="#CBD5E1" />
            <rect x="46" y="54" width="28" height="4" rx="2" fill="#CBD5E1" />
            <rect x="46" y="82" width="34" height="4" rx="2" fill="#CBD5E1" />
            <circle cx="64" cy="64" r="20" fill="#10B981" />
          </svg>
          <Check className="w-9 h-9 text-white absolute stroke-[3]" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-[24px] font-bold text-[#111827] tracking-tight">
            Договір успішно створено
          </h1>
          <p className="text-[14px] text-slate-500">
            Ваш документ збережено, його можна завантажити.
          </p>
        </div>

        {/* File summary card */}
        <div className="bg-[#F8FAFC] border border-[#E6EAF0] rounded-xl p-4 flex items-center gap-3.5 text-left">
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-[#111827] truncate">
              {document.title || 'Договір'}
            </div>
            <div className="text-[12px] text-slate-500 tabular-nums mt-0.5">
              DOCX · {clauseCount} {clauseCount === 1 ? 'пункт' : clauseCount > 1 && clauseCount < 5 ? 'пункти' : 'пунктів'}
            </div>
          </div>
        </div>

        {/* Primary actions */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onDownloadDocx}
            className="w-full h-11 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            Завантажити договір (.docx)
          </button>

          <button
            type="button"
            onClick={onCreateAnother}
            className="w-full h-11 bg-white hover:bg-[#F5F8FF] text-[#2563EB] border border-[#BFDBFE] text-[14px] font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Створити ще один договір
          </button>

          <div className="flex justify-center gap-6">
            <button type="button" onClick={onBackToContract} className="py-2 text-[13.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer">
              Повернутися до анкети
            </button>
            <button type="button" onClick={onBackToList} className="py-2 text-[13.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer">
              До списку договорів
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
