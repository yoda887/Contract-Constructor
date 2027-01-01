import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { InsertPositionMenu, type InsertPosition } from './InsertPositionMenu';
import { useClickOutside } from '../../hooks/ui/useClickOutside';

interface CreateClauseButtonProps {
  label: string;
  /** With no clauses there is nothing to choose: the clause is simply added. */
  hasClauses: boolean;
  selectedClauseId?: string | null;
  selectedClauseNumber?: number | null;
  onCreate: (position: InsertPosition, relativeToClauseId?: string) => void;
}

/** Full-width button at the bottom of a side panel: asks where to put the new clause. */
export const CreateClauseButton: React.FC<CreateClauseButtonProps> = ({
  label,
  hasClauses,
  selectedClauseId,
  selectedClauseNumber,
  onCreate,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => (hasClauses ? setOpen((v) => !v) : onCreate('end'))}
        aria-expanded={hasClauses ? open : undefined}
        className="w-full h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Plus className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>
      <InsertPositionMenu
        open={open && hasClauses}
        variant="panel"
        motionKey="create-clause-menu"
        selectedClauseId={selectedClauseId}
        selectedClauseNumber={selectedClauseNumber}
        onChoose={(position, relativeTo) => {
          setOpen(false);
          onCreate(position, relativeTo);
        }}
      />
    </div>
  );
};
