import React from 'react';
import { ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export type InsertPosition = 'above' | 'below' | 'start' | 'end';

/** Look of the menu: next to a library card, or under the "Создать пункт" toolbar button. */
const VARIANTS = {
  card: {
    container: 'absolute top-4 left-0 z-50 w-56 bg-white rounded-xl shadow-2xl border border-slate-200 p-1.5 text-xs text-slate-800 font-sans',
    header: 'px-2 py-1',
    selectedTint: 'bg-blue-50/80',
    relative: 'w-full text-left px-2 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-700 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
    edge: 'w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
  },
  toolbar: {
    container: 'absolute top-full left-0 mt-1 z-50 w-56 bg-white rounded-xl shadow-xl border border-slate-200/90 p-1.5 text-xs text-slate-800 font-ui-sans',
    header: 'px-2.5 py-1.5',
    selectedTint: 'bg-blue-50/90',
    relative: 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-700 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs whitespace-nowrap',
    edge: 'w-full text-left px-2 py-1.5 rounded hover:bg-slate-100 hover:text-slate-900 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs',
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
              <div className={`${c.header} ${c.selectedTint} rounded-lg border border-blue-100 mb-1`}>
                <div className="text-[10px] font-bold text-blue-900 truncate">
                  {selectedClauseNumber ? `Выделен пункт № ${selectedClauseNumber}` : 'Выделен пункт'}
                </div>
              </div>

              <button type="button" onClick={choose('above', selectedClauseId)} className={c.relative}>
                <ArrowUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Выше пункта № {selectedClauseNumber || ''}</span>
              </button>

              <button type="button" onClick={choose('below', selectedClauseId)} className={c.relative}>
                <ArrowDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Ниже пункта № {selectedClauseNumber || ''}</span>
              </button>

              <div className="h-px bg-slate-100 my-1" />
            </>
          ) : (
            <div className={`${c.header} bg-slate-50 rounded-lg border border-slate-200 mb-1`}>
              <div className="text-[10px] font-bold text-slate-600 truncate">
                Выберите позицию в договоре
              </div>
            </div>
          )}

          <button type="button" onClick={choose('start')} className={c.edge}>
            <ArrowUpToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>В начало договора</span>
          </button>

          <button type="button" onClick={choose('end')} className={c.edge}>
            <ArrowDownToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>В конец договора</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
