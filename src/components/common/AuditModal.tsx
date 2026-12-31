import React from 'react';
import { X, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuditResult } from '../../types';

interface AuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: AuditResult | null;
}

export const AuditModal: React.FC<AuditModalProps> = ({ isOpen, onClose, result }) => {
  if (!isOpen || !result) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] flex items-center justify-center p-4 font-ui-sans">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] space-y-5">
        
        <div className="flex items-center justify-between border-b border-[#E6EAF0] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#059669]" />
            </span>
            <h2 className="font-bold text-[15px] text-[#111827]">Результаты юридического аудита</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-[#F7F9FC] rounded-lg text-slate-400 hover:text-[#111827] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* SCORE BANNER */}
        <div className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
          result.score >= 80 
            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]' 
            : result.score >= 60 
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]' 
              : 'bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]'
        }`}>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide block opacity-75">Оценка полноты</span>
            <span className="text-2xl font-bold tabular-nums">{result.score} / 100</span>
          </div>
          <p className="text-[12.5px] font-medium max-w-xs text-right leading-snug">
            {result.summary}
          </p>
        </div>

        {/* RISKS LIST */}
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          <h3 className="text-[12px] font-semibold text-slate-500">
            Замечания и риски ({result.risks.length})
          </h3>

          {result.risks.length === 0 ? (
            <div className="p-4 bg-[#ECFDF5] text-[#065F46] rounded-xl border border-[#A7F3D0] text-[12.5px] font-medium flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
              <span>Замечаний не обнаружено. Договор полностью укомплектован.</span>
            </div>
          ) : (
            result.risks.map((risk, idx) => (
              <div 
                key={idx}
                className="p-3.5 rounded-xl border bg-[#F7F9FC] border-[#E6EAF0] space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <AlertCircle className={`w-4 h-4 shrink-0 ${
                      risk.level === 'HIGH' ? 'text-rose-600' : risk.level === 'MEDIUM' ? 'text-amber-600' : 'text-[#2563EB]'
                    }`} />
                    <span>{risk.title}</span>
                  </span>
                  <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md font-mono ${
                    risk.level === 'HIGH' ? 'bg-rose-50 text-rose-700 border border-rose-200' : risk.level === 'MEDIUM' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-[#EEF4FF] text-[#1D4ED8] border border-[#BFDBFE]'
                  }`}>
                    {risk.level}
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed text-[12px]">{risk.description}</p>
                {risk.suggestion && (
                  <p className="text-[11.5px] font-medium text-[#1D4ED8] bg-[#EEF4FF] px-2.5 py-1.5 rounded-lg border border-[#BFDBFE]">
                    {risk.suggestion}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="pt-3 border-t border-[#E6EAF0] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[13px] px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            Закрыть
          </button>
        </div>

      </div>
    </div>
  );
};
