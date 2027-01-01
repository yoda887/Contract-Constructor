import React from 'react';
import { CheckCircle2 } from 'lucide-react';

interface ToastProps {
  message: string | null;
}

export const ToastContainer: React.FC<ToastProps> = ({ message }) => {
  if (!message) return null;

  return (
    <div className="fixed top-20 sm:top-4 inset-x-4 flex justify-center z-50 pointer-events-none font-ui-sans">
      <div className="bg-white text-[#111827] px-4 py-2.5 rounded-xl shadow-[0_10px_30px_rgba(15,23,42,0.12)] border border-[#E6EAF0] text-[13px] font-medium flex items-center gap-2.5">
        <span className="w-5 h-5 rounded-full bg-[#ECFDF5] flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
        </span>
        <span>{message}</span>
      </div>
    </div>
  );
};
