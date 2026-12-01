import React from 'react';
import { Loader2 } from 'lucide-react';

/** Fallback shown for a moment while a lazily loaded modal is being fetched. */
export const ModalLoading: React.FC = () => (
  <div
    className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center"
    role="status"
    aria-live="polite"
  >
    <div className="bg-white rounded-xl shadow-xl px-4 py-3 flex items-center gap-2 text-xs font-semibold text-slate-700">
      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
      Загрузка…
    </div>
  </div>
);
