import React, { useEffect } from 'react';

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ title, text, confirmLabel, onConfirm, onCancel }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 font-ui-sans flex items-center justify-center p-4">
      <div role="alertdialog" aria-label={title} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-[0_20px_60px_rgba(15,23,42,0.16)] space-y-3">
        <h2 className="font-bold text-[16px] text-[#111827]">{title}</h2>
        <p className="text-[13.5px] text-slate-600 leading-relaxed">{text}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="h-9 px-4 border border-[#D5DCE6] hover:bg-[#F8FAFC] text-slate-700 rounded-lg text-[13px] font-semibold cursor-pointer"
          >
            Скасувати
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-[13px] font-semibold cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
