import React, { useState, useRef, useEffect } from 'react';
import { Trash2, ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine, Edit3, MoreHorizontal, Plus, Star, ChevronUp, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Clause } from '../../types';
import { isPartyRoleVariable } from '../../utils/variableResolver';
import { isPipeTableLine, buildTableMatrix } from '../../utils/clauseTables';

interface ClauseCardProps {
  clause: Clause;
  inDocument: boolean;
  selectedClause?: Clause | null;
  selectedClauseNumber?: number | null;
  hasClauses?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleAdd: (clause: Clause, position?: 'above' | 'below' | 'start' | 'end', relativeToClauseId?: string) => void;
  onEdit: (clause: Clause) => void;
  onDelete: (clauseId: string) => void;
}


/**
 * Safely renders ClauseBuddy inline markup: <b>, <i>, <u>, <sup>, [field], [a|b], [ref:N]
 * Pure React elements, zero dangerouslySetInnerHTML.
 */
function renderInlineClauseBuddy(text: string, keyPrefix: string): React.ReactNode {
  if (!text) return null;

  // First tokenize balanced simple tags <b>..</b>, <i>..</i>, <u>..</u>, <sup>..</sup>
  const tagRegex = /<(b|i|u|sup)>([\s\S]*?)<\/\1>/gi;
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tagRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(renderBracketsAndPlain(text.slice(lastIdx, match.index), `${keyPrefix}-p${partIdx++}`));
    }
    const tag = match[1].toLowerCase();
    const inner = renderInlineClauseBuddy(match[2], `${keyPrefix}-t${partIdx++}`);
    if (tag === 'b') {
      nodes.push(<strong key={`${keyPrefix}-b${partIdx}`} className="font-bold">{inner}</strong>);
    } else if (tag === 'i') {
      nodes.push(<em key={`${keyPrefix}-i${partIdx}`} className="italic">{inner}</em>);
    } else if (tag === 'u') {
      nodes.push(<u key={`${keyPrefix}-u${partIdx}`} className="underline">{inner}</u>);
    } else if (tag === 'sup') {
      nodes.push(<sup key={`${keyPrefix}-sup${partIdx}`} className="text-[9px] align-super">{inner}</sup>);
    }
    lastIdx = tagRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(renderBracketsAndPlain(text.slice(lastIdx), `${keyPrefix}-tail`));
  }

  return nodes.length === 1 ? nodes[0] : nodes;
}

function renderBracketsAndPlain(str: string, keyPrefix: string): React.ReactNode {
  if (!str) return null;

  // Support nested brackets like [a|b[c|d]]
  const tokens: { type: 'text' | 'bracket'; value: string }[] = [];
  let buf = '';
  let depth = 0;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '[') {
      if (depth === 0 && buf) {
        tokens.push({ type: 'text', value: buf });
        buf = '';
      }
      depth++;
      buf += ch;
    } else if (ch === ']' && depth > 0) {
      buf += ch;
      depth--;
      if (depth === 0) {
        tokens.push({ type: 'bracket', value: buf });
        buf = '';
      }
    } else {
      buf += ch;
    }
  }
  if (buf) {
    tokens.push({ type: 'text', value: buf });
  }

  return tokens.map((tok, idx) => {
    if (tok.type === 'text') {
      return <React.Fragment key={`${keyPrefix}-tx${idx}`}>{tok.value}</React.Fragment>;
    }
    const varKey = tok.value.slice(1, -1);
    if (varKey.toLowerCase().startsWith('ref:')) {
      return (
        <span
          key={`${keyPrefix}-ref${idx}`}
          className="font-mono text-[11px] font-semibold text-sky-700 bg-sky-50 px-1 rounded border border-sky-200"
        >
          {tok.value}
        </span>
      );
    }
    if (varKey.includes('|')) {
      return (
        <span
          key={`${keyPrefix}-opt${idx}`}
          className="font-medium text-indigo-800 bg-indigo-50 px-1 rounded border border-indigo-200"
        >
          {tok.value}
        </span>
      );
    }
    if (isPartyRoleVariable(varKey)) {
      return (
        <span
          key={`${keyPrefix}-role${idx}`}
          className="font-medium text-slate-700 bg-slate-100 px-1 rounded border border-slate-200"
        >
          {tok.value}
        </span>
      );
    }
    return (
      <span key={`${keyPrefix}-var${idx}`} className="var-highlight">
        {tok.value}
      </span>
    );
  });
}


export const ClauseCard: React.FC<ClauseCardProps> = ({
  clause,
  inDocument,
  selectedClause,
  selectedClauseNumber,
  hasClauses,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onToggleAdd,
  onEdit,
  onDelete
}) => {
  const [showPopover, setShowPopover] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showPopover) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowPopover(false);
      }
    };
    window.document.addEventListener('mousedown', handleClickOutside);
    return () => window.document.removeEventListener('mousedown', handleClickOutside);
  }, [showPopover]);

  // Renders ClauseBuddy markup (pipe tables with > / ^ merges, * bullets, <b><i><u><sup>, [fields], [a|b], [ref:N])
  const renderHighlightedContent = (text: string) => {
    if (!text) return null;
    const lines = text.split('\n');
    const blocks: React.ReactNode[] = [];
    let i = 0;
    let subItemIndex = 0;

    while (i < lines.length) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Consecutive pipe-table lines (Section 5)
      if (isPipeTableLine(rawLine)) {
        const tableLines: string[] = [];
        const startIdx = i;
        while (i < lines.length && isPipeTableLine(lines[i])) {
          tableLines.push(lines[i]);
          i++;
        }
        const matrix = buildTableMatrix(tableLines);
        blocks.push(
          <div key={`tbl-${startIdx}`} className="overflow-x-auto my-1.5">
            <table className="w-full border-collapse text-[11px] text-slate-800 border border-slate-300 bg-white">
              <tbody>
                {matrix.map((row, rIdx) => (
                  <tr key={`r-${rIdx}`} className={rIdx === 0 ? 'bg-slate-50 font-semibold' : ''}>
                    {row.map((cell, cIdx) => {
                      if (cell.skip) return null;
                      return (
                        <td
                          key={`c-${cIdx}`}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          className="border border-slate-300 px-2 py-1 align-top"
                        >
                          {cell.text ? renderInlineClauseBuddy(cell.text, `tbl-${startIdx}-${rIdx}-${cIdx}`) : '\u00A0'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // ClauseBuddy star bullets: *, **, ***
      const starMatch = trimmed.match(/^(\*{1,3})\s+(.*)$/);
      if (starMatch) {
        const level = starMatch[1].length;
        blocks.push(
          <div
            key={`star-${i}`}
            className="text-xs text-slate-800 leading-relaxed flex items-start gap-1.5"
            style={{ paddingLeft: `${level * 12}px` }}
          >
            <span className="text-slate-500 font-bold select-none">•</span>
            <span>{renderInlineClauseBuddy(starMatch[2], `star-${i}`)}</span>
          </div>
        );
        i++;
        continue;
      }

      let tabCount = 0;
      let cleanLine = rawLine;
      while (cleanLine.startsWith('\t')) {
        tabCount++;
        cleanLine = cleanLine.substring(1);
      }
      if (tabCount === 0 && cleanLine.startsWith('    ')) {
        tabCount = 1;
        cleanLine = cleanLine.substring(4);
      } else if (tabCount === 0 && cleanLine.startsWith('  ')) {
        tabCount = 1;
        cleanLine = cleanLine.substring(2);
      }

      cleanLine = cleanLine.trimStart();

      const hasPrefix = /^([0-9a-zA-Zа-яА-Я]+\s*[\.\)]|[\-—•])/.test(cleanLine);
      let autoSubPrefix = '';
      if (tabCount > 0 && !hasPrefix) {
        subItemIndex++;
        autoSubPrefix = `${subItemIndex}) `;
      }

      blocks.push(
        <div
          key={`ln-${i}`}
          className="text-xs text-slate-800 leading-relaxed"
          style={{
            paddingLeft: tabCount > 0 ? `${tabCount * 16}px` : undefined,
          }}
        >
          {autoSubPrefix && <span className="font-bold text-slate-500 mr-1">{autoSubPrefix}</span>}
          {renderInlineClauseBuddy(cleanLine, `ln-${i}`)}
        </div>
      );
      i++;
    }

    return <div className="space-y-1">{blocks}</div>;
  };

  return (
    <div
      className={`clause-card ${inDocument ? 'added-clause ring-1 ring-blue-400/50' : ''}`}
      id={`clause-${clause.id}`}
      data-favorite={clause.isFavorite ? '1' : '0'}
    >
      {/* Кнопка с плюсиком слева сверху для добавления клаузы в документ */}
      <div className="absolute top-0 left-0 z-20" ref={popoverRef}>
        <button
          type="button"
          aria-label="Добавить в шаблон договора"
          title="Добавить в шаблон договора"
          className="action-button add-button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (hasClauses || selectedClause) {
              setShowPopover(!showPopover);
            } else {
              onToggleAdd(clause, 'end');
            }
          }}
        >
          <Plus className="w-3 h-3 text-white stroke-[2.5]" />
        </button>

        {/* Popover choice menu when document has clauses */}
        <AnimatePresence>
          {showPopover && (hasClauses || selectedClause) && (
            <motion.div
              key="clause-popover"
              initial={{ opacity: 0, scale: 0.95, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -4 }}
              transition={{ duration: 0.12 }}
              className="absolute top-4 left-0 z-50 w-56 bg-white rounded-xl shadow-2xl border border-slate-200 p-1.5 text-xs text-slate-800 font-sans"
              onClick={(e) => e.stopPropagation()}
            >
              {selectedClause ? (
                <>
                  <div className="px-2 py-1 bg-blue-50/80 rounded-lg border border-blue-100 mb-1">
                    <div className="text-[10px] font-bold text-blue-900 truncate">
                      {selectedClauseNumber ? `Выделен пункт № ${selectedClauseNumber}` : 'Выделен пункт'}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPopover(false);
                      onToggleAdd(clause, 'above', selectedClause.id);
                    }}
                    className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-700 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Выше пункта № {selectedClauseNumber || ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPopover(false);
                      onToggleAdd(clause, 'below', selectedClause.id);
                    }}
                    className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-700 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Ниже пункта № {selectedClauseNumber || ''}</span>
                  </button>

                  <div className="h-px bg-slate-100 my-1" />
                </>
              ) : (
                <div className="px-2 py-1 bg-slate-50 rounded-lg border border-slate-200 mb-1">
                  <div className="text-[10px] font-bold text-slate-600 truncate">
                    Выберите позицию в договоре
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPopover(false);
                  onToggleAdd(clause, 'start');
                }}
                className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
              >
                <ArrowUpToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>В начало договора</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPopover(false);
                  onToggleAdd(clause, 'end');
                }}
                className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>В конец договора</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Блок с системным именем и кнопкой опций */}
      <div className="clause-header-bar flex items-center justify-between gap-2 px-3.5 py-2">
        <div className="flex items-center gap-1.5 min-w-0 pl-3.5">
          {clause.isFavorite && (
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
          )}
          <span className="clause-name font-bold text-xs text-blue-900 truncate">
            {clause.name || clause.titleRu || `Пункт #${clause.id}`}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {(onMoveUp || onMoveDown) && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onMoveUp) onMoveUp();
                }}
                title="Переместить выше в папке"
                className="p-0.5 text-slate-500 hover:text-blue-700 hover:bg-blue-200/50 rounded disabled:opacity-30 cursor-pointer disabled:cursor-default"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onMoveDown) onMoveDown();
                }}
                title="Переместить ниже в папке"
                className="p-0.5 text-slate-500 hover:text-blue-700 hover:bg-blue-200/50 rounded disabled:opacity-30 cursor-pointer disabled:cursor-default"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            title="Опции и свойства пункта"
            aria-label="Опции"
            className="p-1 text-slate-600 hover:text-slate-900 hover:bg-blue-200/60 rounded-md border border-blue-200 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onEdit(clause);
            }}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Блок с заголовком пункта и самим текстом */}
      <div className="clause-body p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2 pb-1 border-b border-slate-100">
          {clause.titleRu ? (
            <h4 className="clause-title text-xs font-bold text-slate-900 leading-snug">
              {renderInlineClauseBuddy(clause.titleRu, `title-${clause.id}`)}
            </h4>
          ) : (
            <span className="text-[11px] text-slate-400 italic">Без заголовка в тексте</span>
          )}
          <button
            type="button"
            title="Редактировать текст пункта"
            aria-label="Редактировать"
            className="p-1 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-md border border-slate-200/80 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onEdit(clause);
            }}
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Блок с описанием клаузы (<description>), если указано */}
        {clause.description && (
          <div className="mb-2 px-2 py-1 bg-amber-50/70 border border-amber-200/60 rounded text-[11px] text-amber-900 font-ui-sans leading-snug">
            {clause.description}
          </div>
        )}

        {/* Блок с самим текстом пункта */}
        <div className="clause-content">
          <div className="clause-content-list-indent">
            {renderHighlightedContent(clause.contentRu)}
          </div>
        </div>

        {/* XML metadata tags/keywords/attributes + Delete action row */}
        <div className="flex items-center justify-between gap-2 text-[11px] pt-2.5 mt-2.5 border-t border-slate-100 font-ui-sans flex-wrap">
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            {typeof clause.rev === 'number' && clause.rev > 0 && (
              <span
                className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono text-[10px]"
                title={clause.updatedBy ? `Изменил: ${clause.updatedBy}` : undefined}
              >
                v{clause.rev}
              </span>
            )}
            {clause.rate && (
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[10px]">
                Rate: {clause.rate}
              </span>
            )}
            {clause.keywords && clause.keywords.slice(0, 3).map((kw) => (
              <span key={`kw-${kw}`} className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-medium">
                {kw}
              </span>
            ))}
            {clause.tags && clause.tags.slice(0, 3).map((tg) => (
              <span key={`tg-${tg}`} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                #{tg}
              </span>
            ))}
            {clause.attributes && Object.entries(clause.attributes).slice(0, 2).map(([k, v]) => (
              <span key={`attr-${k}`} className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px]">
                {k}: {v}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onDelete(clause.id)}
            className="text-slate-400 hover:text-rose-600 font-semibold transition-colors flex items-center space-x-1 p-1 rounded-md hover:bg-rose-50 cursor-pointer ml-auto"
            title="Переместить пункт в корзину (мягкое удаление)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>В корзину</span>
          </button>
        </div>

      </div>
    </div>
  );
};
