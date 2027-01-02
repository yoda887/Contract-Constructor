import React, { useDeferredValue, useState } from 'react';
import { PaperPane } from '../common/PaperPane';
import { FillingPanel } from './FillingPanel';

interface FillingViewProps extends React.ComponentProps<typeof FillingPanel> {
  onVariableChange: (varKey: string, newValue: string) => void;
  /** Note above the questions. */
  notice?: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Questionnaire on the left, the contract on the right, updated while typing.
 * A screen too narrow for both shows one of them at a time.
 */
export const FillingView: React.FC<FillingViewProps> = ({ onVariableChange, notice, footer, ...panel }) => {
  const [narrowView, setNarrowView] = useState<'questions' | 'contract'>('questions');
  // The paper is heavy: typing must not wait for it
  const paperDocument = useDeferredValue(panel.document);

  return (
    <main className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden font-ui-sans">
      <div className="md:hidden shrink-0 grid grid-cols-2 gap-1 p-2 bg-white border-b border-[#E6EAF0]">
        {([['questions', 'Питання'], ['contract', 'Договір']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setNarrowView(id)}
            aria-pressed={narrowView === id}
            className={`h-9 rounded-lg text-[13px] font-semibold cursor-pointer ${narrowView === id ? 'bg-[#EEF4FF] text-[#1D4ED8]' : 'text-slate-600'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <aside
        aria-label="Анкета"
        className={`${narrowView === 'questions' ? 'flex' : 'hidden'} md:flex flex-1 md:flex-none md:w-[340px] lg:w-[400px] xl:w-[440px] min-h-0 flex-col bg-white border-r border-[#E6EAF0]`}
      >
        {notice}
        <FillingPanel {...panel} />
        {footer && <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#E6EAF0] bg-white">{footer}</div>}
      </aside>
      <section aria-label="Договір" className={`${narrowView === 'contract' ? 'flex' : 'hidden'} md:flex flex-1 min-w-0 min-h-0`}>
        <PaperPane document={paperDocument} onVariableChange={onVariableChange} />
      </section>
    </main>
  );
};
