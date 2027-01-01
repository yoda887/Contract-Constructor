import React from 'react';
import { ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export type InsertPosition = 'above' | 'below' | 'start' | 'end';

/** Look of the menu: next to a library card, under a toolbar button, or above a button at the bottom of a panel. */
const VARIANTS = {
  card: {
    container: 'absolute top-4 left-0 z-50 w-56 bg-white rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] border border-[#E6EAF0] p-1.5 text-xs text-[#111827] font-ui-sans',
    header: 'px-2.5 py-1.5',
    selectedTint: 'bg-[#EEF4FF]',
    relative: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EEF4FF] hover:text-[#1D4ED8] flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
    edge: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F7F9FC] hover:text-[#111827] flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
  },
  toolbar: {
    container: 'absolute top-full left-0 mt-1.5 z-50 w-56 bg-white rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] border border-[#E6EAF0] p-1.5 text-xs text-[#111827] font-ui-sans',
    header: 'px-2.5 py-1.5',
    selectedTint: 'bg-[#EEF4FF]',
    relative: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EEF4FF] hover:text-[#1D4ED8] flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs whitespace-nowrap',
    edge: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F7F9FC] hover:text-[#111827] flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
  },
  panel: {
    container: 'absolute bottom-full left-0 right-0 mb-1.5 z-50 bg-white rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] border border-[#E6EAF0] p-1.5 text-xs text-[#111827] font-ui-sans',
    header: 'px-2.5 py-1.5',
    selectedTint: 'bg-[#EEF4FF]',
    relative: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EEF4FF] hover:text-[#1D4ED8] flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs whitespace-nowrap',
    edge: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F7F9FC] hover:text-[#111827] flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
  },
} as const;

interface InsertPositionMenuProps {
  open: boolean;
  variant: keyof typeof VARIANTS;
  /** Animation key (must be unique among siblings). */
  motionKey: string;
  /** Selected clause of the contract: enables "above / below" it. */
  selectedClauseId?: string | null;
  selectedClauseNumber?: string | number | null;
  onChoose: (position: InsertPosition, relativeToClauseId?: string) => void;
}

/** "Where to insert the clause": above / below the selected clause, at the start or end of the contract. */
export const InsertPositionMenu: React.FC<InsertPositionMenuProps> = ({
  open,
  variant,
  motionKey,
  selectedClauseId,
  selectedClauseNumber,
  onChoose,
}) => {
  const c = VARIANTS[variant];
  const choose = (position: InsertPosition, relativeTo?: string) => (e: React.MouseEvent) => {
    e.stopPropagation();
    onChoose(position, relativeTo);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key={motionKey}
          initial={{ opacity: 0, scale: 0.95, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -4 }}
          transition={{ duration: 0.12 }}
          className={c.container}
          onClick={(e) => e.stopPropagation()}
        >
          {selectedClauseId ? (
            <>
              <div className={`${c.header} ${c.selectedTint} rounded-lg border border-[#BFDBFE] mb-1`}>
                <div className="text-[11px] font-semibold text-[#1D4ED8] truncate">
                  {selectedClauseNumber ? `Виділено пункт № ${selectedClauseNumber}` : 'Виділено пункт'}
                </div>
              </div>

              <button type="button" onClick={choose('above', selectedClauseId)} className={c.relative}>
                <ArrowUp className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span>Вище пункту № {selectedClauseNumber || ''}</span>
              </button>

              <button type="button" onClick={choose('below', selectedClauseId)} className={c.relative}>
                <ArrowDown className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span>Нижче пункту № {selectedClauseNumber || ''}</span>
              </button>

              <div className="h-px bg-[#E6EAF0] my-1" />
            </>
          ) : (
            <div className={`${c.header} bg-[#F7F9FC] rounded-lg border border-[#E6EAF0] mb-1`}>
              <div className="text-[11px] font-semibold text-slate-600 truncate">
                Виберіть місце в договорі
              </div>
            </div>
          )}

          <button type="button" onClick={choose('start')} className={c.edge}>
            <ArrowUpToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>На початок договору</span>
          </button>

          <button type="button" onClick={choose('end')} className={c.edge}>
            <ArrowDownToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>У кінець договору</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
