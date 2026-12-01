import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

/** The "•••" menu next to a section label; its only item opens the questionnaire editor. */
export const QuestionsMenu: React.FC<{ questionsCount: number; onOpenQuestions: () => void }> = ({
  questionsCount,
  onOpenQuestions,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.document.addEventListener('mousedown', handleClickOutside);
    return () => window.document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="font-normal text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer transition-colors"
      >
        •••
      </button>

      {isOpen && (
        <div className="absolute left-0 top-5 w-48 bg-white rounded-lg shadow-xl border border-slate-200 py-1 z-30 font-sans">
          <button
            type="button"
            onClick={() => {
              onOpenQuestions();
              setIsOpen(false);
            }}
            className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center justify-between"
          >
            <span className="flex items-center space-x-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
              <span>Вопросы анкеты</span>
            </span>
            {questionsCount > 0 && (
              <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                {questionsCount}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
