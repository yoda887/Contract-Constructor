import React from 'react';
import { Trash2, Check } from 'lucide-react';
import { ContractDocument, Clause } from '../../types';
import { CreateClauseButton } from '../common/CreateClauseButton';
import type { InsertPosition } from '../common/InsertPositionMenu';
import { getHierarchicalNumber, getClauseTitle } from '../../utils/numbering';
import { getExpandedRenderedClauses } from '../../utils/variableResolver';

interface DocumentOutlineSidebarProps {
  document: ContractDocument;
  title?: string;
  selectedClauseId?: string | null;
  onSelectClause?: (clauseId: string) => void;
  onRemoveClause?: (clauseId: string) => void;
  onAddClause?: (position: InsertPosition, relativeToClauseId?: string) => void;
  showCheckmarks?: boolean;
  /** Show clauses whose condition is not met. Must match the paper next to it, or the numbers differ. */
  includeDisabled?: boolean;
  className?: string;
}

export const DocumentOutlineSidebar: React.FC<DocumentOutlineSidebarProps> = ({
  document,
  title = 'Структура договора',
  selectedClauseId,
  onSelectClause,
  onRemoveClause,
  onAddClause,
  showCheckmarks = false,
  includeDisabled = true,
  className = '',
}) => {
  const expandedItems = getExpandedRenderedClauses(document, { includeDisabled });
  const clausesForNumbering = expandedItems.map((item) => item.clause);

  const handleClick = (clause: Clause) => {
    onSelectClause?.(clause.id);
    const el = window.document.getElementById(`doc-clause-${clause.id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className={`flex flex-col h-full bg-white ${className}`}>
      <div className="px-4 pt-4 pb-2.5 shrink-0">
        <h3 className="text-[13px] font-bold text-[#111827]">{title}</h3>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-3 space-y-0.5">
        {expandedItems.length === 0 ? (
          <div className="px-2.5 py-6 text-center text-[12px] text-slate-400">
            Добавьте пункты из библиотеки справа
          </div>
        ) : (
          expandedItems.map((item, idx) => {
            const clause = item.clause;
            const rawNum = getHierarchicalNumber(clausesForNumbering, idx, document.includeTitleInClause);
            const num = document.includeNumbering !== false && !clause.formatAsTitle ? rawNum : '';
            const label =
              getClauseTitle(clause, true, 'ru') ||
              clause.name ||
              (clause.contentRu || '').slice(0, 36).trim() ||
              `Пункт ${idx + 1}`;
            const isSelected = selectedClauseId === clause.id;
            const indentLevel = Math.min(clause.level || 0, 3);

            return (
              <div
                key={`${clause.id}-${item.instanceIndex}`}
                onClick={() => handleClick(clause)}
                style={{ paddingLeft: `${10 + indentLevel * 14}px` }}
                className={`group flex items-center justify-between gap-1.5 py-1.5 pr-2 rounded-lg text-[12.5px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                    : 'text-slate-700 hover:bg-[#F8FAFC] hover:text-[#111827]'
                }`}
              >
                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                  {showCheckmarks && (
                    <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isSelected ? 'text-[#2563EB]' : 'text-slate-300'}`} />
                  )}
                  <span className="truncate leading-snug">
                    {num ? <span className="tabular-nums mr-1">{num}.</span> : null}
                    {label}
                  </span>
                </div>

                {onRemoveClause && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveClause(clause.id);
                    }}
                    title="Удалить из договора"
                    className="p-0.5 text-slate-300 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {onAddClause && (
        <div className="p-3 border-t border-[#F1F5F9] shrink-0">
          <CreateClauseButton
            label="Добавить раздел"
            hasClauses={document.clauses.length > 0}
            selectedClauseId={selectedClauseId}
            selectedClauseNumber={document.clauses.findIndex((c) => c.id === selectedClauseId) + 1 || null}
            onCreate={onAddClause}
          />
        </div>
      )}
    </div>
  );
};
