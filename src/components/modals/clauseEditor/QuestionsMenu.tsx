import React from 'react';
import { HelpCircle } from 'lucide-react';

interface QuestionsMenuProps {
  questionsCount: number;
  onOpenQuestions: () => void;
}

/** Компактна кнопка відкриття редактора питань анкети для цього пункту. */
export const QuestionsMenu: React.FC<QuestionsMenuProps> = ({
  questionsCount,
  onOpenQuestions,
}) => (
  <button
    type="button"
    onClick={onOpenQuestions}
    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#EEF4FF] hover:border-[#BFDBFE] text-[12px] font-medium text-slate-600 hover:text-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap"
  >
    <HelpCircle className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
    <span>Питання анкети</span>
    {questionsCount > 0 && (
      <span className="bg-[#EEF4FF] text-[#1D4ED8] text-[10.5px] font-semibold px-1.5 rounded-md tabular-nums">
        {questionsCount}
      </span>
    )}
  </button>
);
