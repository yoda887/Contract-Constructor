import React from 'react';
import { Loader2 } from 'lucide-react';

/** Fallback shown for a moment while a lazily loaded modal is being fetched. */
export const ModalLoading: React.FC = () => (
  <div
    className="fixed inset-0 z-50 bg-[#0F172A]/25 backdrop-blur-[2px] flex items-center justify-center font-ui-sans"
    role="status"
    aria-live="polite"
  >
    <div className="bg-white rounded-xl border border-[#E6EAF0] shadow-[0_12px_36px_rgba(15,23,42,0.12)] px-4 py-3 flex items-center gap-2.5 text-[13px] font-medium text-[#111827]">
      <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
      Завантаження…
    </div>
  </div>
);
