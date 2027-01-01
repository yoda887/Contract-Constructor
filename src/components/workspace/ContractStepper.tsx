import React from 'react';
import { Check } from 'lucide-react';
import type { ContractDocument } from '../../types';
import { CONTRACT_STEPS, getCompletedSteps } from '../../utils/contractSteps';

interface ContractStepperProps {
  document: ContractDocument;
  qaAnswers: Record<string, any>;
  activeStep: number;
  onGoToStep: (step: number) => void;
}

/** Steps shared by the questionnaire and the preview. A tick means the step is really filled in. */
export const ContractStepper: React.FC<ContractStepperProps> = ({ document, qaAnswers, activeStep, onGoToStep }) => {
  const completed = getCompletedSteps(document, qaAnswers);

  return (
    <nav aria-label="Кроки заповнення" className="flex items-center gap-2 overflow-x-auto min-w-0">
      {CONTRACT_STEPS.map((label, idx) => {
        const isActive = idx === activeStep;
        const isDone = completed[idx];
        return (
          <React.Fragment key={label}>
            {idx > 0 && <span className="w-5 h-px bg-[#CBD5E1] shrink-0 hidden sm:block" />}
            <button
              type="button"
              onClick={() => onGoToStep(idx)}
              aria-current={isActive ? 'step' : undefined}
              title={isDone ? 'Заповнено' : undefined}
              className="flex items-center gap-1.5 shrink-0 cursor-pointer group"
            >
              <span
                className={`w-6 h-6 rounded-full text-[12px] font-bold flex items-center justify-center ${
                  isActive
                    ? 'bg-[#2563EB] text-white'
                    : isDone
                      ? 'bg-[#EEF4FF] text-[#2563EB]'
                      : 'bg-[#F1F5F9] text-slate-500 group-hover:bg-[#E2E8F0]'
                }`}
              >
                {isDone && !isActive ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : idx + 1}
              </span>
              <span
                className={`text-[12.5px] whitespace-nowrap ${
                  isActive ? 'font-bold text-[#111827]' : 'font-medium text-slate-600 group-hover:text-[#111827]'
                }`}
              >
                {label}
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
};
