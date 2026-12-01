import React from 'react';
import { ContractDocument } from '../../types';
import { resolveVariableValue, isPartyRoleVariable, evaluateInlineConditions, resolveClauseReference } from '../../utils/variableResolver';
import { EditableVariableSpan } from './EditableVariableSpan';
import { isPipeTableLine, buildTableMatrix } from '../../utils/clauseTables';
import { parseLine, contractLineNumber, splitInline, isChoiceField, placeholderLabel } from '../../utils/clauseSyntax';

interface HighlightedClauseTextProps {
  text: string;
  document: ContractDocument;
  prefix?: React.ReactNode;
  clauseNum?: string;
  hasTitle?: boolean;
  disableAutoSubnumbers?: boolean;
  clauseLevel?: number;
  onVariableChange?: (varKey: string, newValue: string) => void;
}

/**
 * Renders clause text with [Variable] placeholders substituted:
 *  - Specific indicators and parameters render with yellow `.var-highlight`.
 *  - Structural party designations render as clean bold text without yellow background clutter.
 *  - Unresolved parameter variables render as a red/rose "missing value" badge.
 *  - Interactive variables can be edited directly in-place when onVariableChange is provided.
 *  - Points and sub-points with line breaks (\n) and tab indentations (\t) render properly structured with sub-item numbering.
 *  - Supports ~ prefix for explicitly unnumbered paragraphs.
 */
export const HighlightedClauseText: React.FC<HighlightedClauseTextProps> = ({
  text,
  document,
  prefix,
  clauseNum,
  hasTitle = false,
  disableAutoSubnumbers = false,
  clauseLevel = 0,
  onVariableChange,
}) => {
  if (!text) return null;

  const processedText = evaluateInlineConditions(text, document.customVariables, document).replace(/\{#[a-zA-Z0-9_\-]+\}/g, '');

  const renderTextSegment = (str: string) => {
    // Splits HTML formatting tags (<b>, </b>, <strong>, <i>, <u>, <sup>, etc.) and variables/references ([...])
    // Разбор как в Word: вложенные поля [Компанія[ТОВ|ПАТ]] остаются одним полем
    const parts = splitInline(str);
    let isBold = false;
    let isItalic = false;
    let isUnderline = false;
    let isSup = false;

    return parts.map((part, idx) => {
      if (!part) return null;
      const lower = part.toLowerCase();

      // Track inline formatting tags
      if (lower === '<b>' || lower === '<strong>') {
        isBold = true;
        return null;
      }
      if (lower === '</b>' || lower === '</strong>') {
        isBold = false;
        return null;
      }
      if (lower === '<i>' || lower === '<em>') {
        isItalic = true;
        return null;
      }
      if (lower === '</i>' || lower === '</em>') {
        isItalic = false;
        return null;
      }
      if (lower === '<u>') {
        isUnderline = true;
        return null;
      }
      if (lower === '</u>') {
        isUnderline = false;
        return null;
      }
      if (lower === '<sup>') {
        isSup = true;
        return null;
      }
      if (lower === '</sup>') {
        isSup = false;
        return null;
      }

      const styleClasses = [
        isBold ? 'font-bold' : '',
        isItalic ? 'italic' : '',
        isUnderline ? 'underline' : '',
      ].filter(Boolean).join(' ');

      if (part.startsWith('[') && part.endsWith(']')) {
        const innerKey = part.slice(1, -1).trim();

        // Cross-clause reference: [ref:TARGET] or [#TARGET]
        if (innerKey.toLowerCase().startsWith('ref:') || innerKey.startsWith('#')) {
          const targetRef = innerKey.replace(/^ref:\s*/i, '').replace(/^#\s*/, '').trim();
          const refResult = resolveClauseReference(targetRef, document);

          return (
            <span
              key={`ref-${idx}`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold mx-0.5 transition-colors ${
                refResult.found
                  ? 'bg-blue-50 text-blue-800 border border-blue-200/80 hover:bg-blue-100/80 cursor-default'
                  : 'bg-rose-50 text-rose-800 border border-rose-300 shadow-2xs'
              } ${styleClasses}`}
              title={refResult.tooltip}
            >
              {refResult.displayText}
            </span>
          );
        }

        // Поле с вариантами [a|b] — как в Word: выбранный вариант (значение поля) или «a / b»
        if (isChoiceField(innerKey)) {
          const chosen = document.customVariables?.[innerKey];
          return (
            <span key={`opt-wrap-${idx}`} className={styleClasses || undefined}>
              <EditableVariableSpan
                key={`opt-${innerKey}-${idx}`}
                varKey={innerKey}
                value={chosen || ''}
                isRole={false}
                isUnresolved={!chosen}
                rawPart={`[${placeholderLabel(innerKey)}]`}
                onVariableChange={onVariableChange}
              />
            </span>
          );
        }

        // Standard variable
        const varKey = innerKey;
        const isRole = isPartyRoleVariable(varKey, document);
        const val = resolveVariableValue(varKey, document.customVariables, document);

        return (
          <span key={`var-wrap-${idx}`} className={styleClasses || undefined}>
            <EditableVariableSpan
              key={`var-${varKey}-${idx}`}
              varKey={varKey}
              value={val}
              isRole={isRole}
              isUnresolved={!val}
              rawPart={part}
              onVariableChange={onVariableChange}
            />
          </span>
        );
      }

      if (isSup) {
        return (
          <sup key={`sup-${idx}`} className={`text-[10px] align-super ${styleClasses}`.trim()}>
            {part}
          </sup>
        );
      }

      return (
        <span key={`txt-${idx}`} className={styleClasses || undefined}>
          {part}
        </span>
      );
    });
  };

  const lines = processedText.split('\n');

  // Multi-column rendering support (for requisites & signatures: 2, 3, or more columns separated by === or |||)
  const columnDelimiterRegex = /\n?\s*(?:={3,}|\|{3,})\s*\n?/;
  const isMultiColumn = processedText.includes('===') || processedText.includes('|||');

  const renderColumnLines = (colText: string, colIdx: number, isMultiCol: boolean) => {
    const colLines = colText.split('\n');
    const subCounters: number[] = [];
    const blocks: React.ReactNode[] = [];
    let i = 0;
    let lastNum = '';            // для строк-продолжений "1.1." подряд (как в Word)
    let firstShown = false;      // номер пункта уже показан явной нумерацией строки

    while (i < colLines.length) {
      const idx = i;
      const rawLine = colLines[i];

      if (!rawLine.trim()) {
        blocks.push(<div key={`empty-${idx}`} className="h-2" />);
        i++;
        continue;
      }

      // Consecutive ClauseBuddy pipe-table rows rendered as a bordered HTML table (matching ClauseCard)
      if (isPipeTableLine(rawLine)) {
        const tableLines: string[] = [];
        const startIdx = i;
        while (i < colLines.length && isPipeTableLine(colLines[i])) {
          tableLines.push(colLines[i]);
          i++;
        }

        const matrix = buildTableMatrix(tableLines);
        const totalIndent = clauseLevel || 0;
        const levelClass = totalIndent > 0 ? `level-${Math.min(totalIndent, 4)}` : 'level-0';
        const renderPrimaryPrefix = startIdx === 0 && colIdx === 0 && prefix && !isMultiCol;

        blocks.push(
          <div
            key={`tbl-${colIdx}-${startIdx}`}
            className={`my-2 ${levelClass}`}
            style={{
              paddingLeft: totalIndent > 0 ? `calc(var(--clause-indent-unit, 24px) * ${totalIndent})` : undefined,
            }}
          >
            {renderPrimaryPrefix ? <div className="mb-1">{prefix}</div> : null}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px] text-slate-800 border border-slate-300 bg-white text-left">
                <tbody>
                  {matrix.map((row, rIdx) => (
                    <tr key={`r-${rIdx}`}>
                      {row.map((cell, cIdx) => {
                        if (cell.skip) return null;
                        return (
                          <td
                            key={`c-${cIdx}`}
                            colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                            rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                            className="border border-slate-300 px-2.5 py-1.5 align-top leading-snug"
                          >
                            {cell.text ? renderTextSegment(cell.text) : '\u00A0'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
        continue;
      }

      // Явная нумерация и маркеры ClauseBuddy ("1.", "1.1.", "*", "а)", "і.") — как при вставке в Word
      const cb = !isMultiCol ? parseLine(rawLine, lastNum, false, true) : null;
      if (cb && cb.prefixType !== 'none') {
        if (cb.prefixType === 'number' && !cb.isContinuation) lastNum = cb.rawNum;
        let shown = cb.prefixText;
        if (cb.prefixType === 'number' && !cb.isContinuation) {
          shown = document.bulletFormat ? '•' : contractLineNumber(cb.rawNum, clauseNum, hasTitle);
          if (disableAutoSubnumbers && clauseNum) shown = cb.rawNum;
        }
        const usesPrimary = !hasTitle && idx === 0 && colIdx === 0 && cb.prefixType === 'number' && !!clauseNum;
        if (usesPrimary) firstShown = true;
        const renderPrefix = idx === 0 && colIdx === 0 && prefix && !usesPrimary && !firstShown;
        const indent = (clauseLevel || 0) + Math.max(0, cb.level - 1) + (hasTitle && cb.prefixType !== 'number' ? 1 : 0);
        blocks.push(
          <div
            key={`ln-${idx}`}
            className={`leading-[1.5] preview-line ${indent > 0 ? `level-${Math.min(indent, 4)}` : 'level-0'}`}
            style={{ paddingLeft: indent > 0 ? `calc(var(--clause-indent-unit, 24px) * ${indent})` : undefined }}
          >
            {renderPrefix ? prefix : null}
            {shown ? <span className={cb.prefixType === 'bullet' ? 'mr-1' : 'font-bold text-slate-900 mr-1'}>{shown}{' '}</span> : null}
            {renderTextSegment(cb.cleanText)}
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

      const isExplicitlyUnnumbered = cleanLine.startsWith('~');
      if (isExplicitlyUnnumbered) {
        cleanLine = cleanLine.replace(/^~\s*/, '');
      }

      const hasPrefix = /^(\d+(\.\d+)*[\.\)]|\b[a-zA-Zа-яА-Я][\.\)]|[\-—•])\s/.test(cleanLine);
      let autoSubPrefix = '';

      if (!hasPrefix && !isExplicitlyUnnumbered && !disableAutoSubnumbers && !isMultiCol && (clauseNum || hasTitle)) {
        if (hasTitle) {
          const targetDepth = tabCount;
          while (subCounters.length < targetDepth) {
            subCounters.push(1);
          }
          if (subCounters.length <= targetDepth) {
            subCounters.push(0);
          }
          subCounters.length = targetDepth + 1;
          subCounters[targetDepth] += 1;

          const subNumStr = subCounters.join('.');
          if (clauseNum) {
            autoSubPrefix = `${clauseNum}.${subNumStr}. `;
          } else {
            autoSubPrefix = `${subNumStr}. `;
          }
        } else {
          if (idx > 0 || tabCount > 0) {
            const targetDepth = tabCount > 0 ? tabCount - 1 : 0;
            while (subCounters.length < targetDepth) {
              subCounters.push(1);
            }
            if (subCounters.length <= targetDepth) {
              subCounters.push(0);
            }
            subCounters.length = targetDepth + 1;
            subCounters[targetDepth] += 1;

            const subNumStr = subCounters.join('.');
            if (clauseNum) {
              autoSubPrefix = `${clauseNum}.${subNumStr}. `;
            } else {
              autoSubPrefix = `${subNumStr}. `;
            }
          }
        }
      }

      const renderPrimaryPrefix = idx === 0 && colIdx === 0 && prefix && !isExplicitlyUnnumbered && !isMultiCol;
      const totalIndent = (clauseLevel || 0) + tabCount;
      const levelClass = totalIndent > 0 ? `level-${Math.min(totalIndent, 4)}` : 'level-0';

      blocks.push(
        <div
          key={`ln-${idx}`}
          className={`leading-[1.5] preview-line ${levelClass}`}
          style={{
            paddingLeft: totalIndent > 0 ? `calc(var(--clause-indent-unit, 24px) * ${totalIndent})` : undefined,
          }}
        >
          {renderPrimaryPrefix ? prefix : null}
          {autoSubPrefix ? (
            <span className="font-bold text-slate-900 mr-1">{autoSubPrefix}</span>
          ) : null}
          {renderTextSegment(cleanLine)}
        </div>
      );
      i++;
    }

    return <div className="space-y-1 my-0.5">{blocks}</div>;
  };

  if (isMultiColumn) {
    const columnParts = processedText.split(columnDelimiterRegex).filter(p => p.trim().length > 0);
    if (columnParts.length > 1) {
      const colCount = columnParts.length;
      const gridColsClass = colCount === 2 
        ? 'grid-cols-2 gap-6' 
        : colCount === 3 
          ? 'grid-cols-3 gap-4' 
          : 'grid-cols-2 lg:grid-cols-4 gap-3';

      return (
        <div className={`grid ${gridColsClass} my-2 pt-1 font-contract-serif text-[14px] leading-[1.5] text-slate-800`}>
          {columnParts.map((colText, colIdx) => (
            <div 
              key={colIdx} 
              className={`space-y-1 ${colIdx > 0 && colCount <= 3 ? 'border-l border-slate-200/60 pl-3 md:pl-4' : ''}`}
            >
              {renderColumnLines(colText, colIdx, true)}
            </div>
          ))}
        </div>
      );
    }
  }

  // If there's a single line, no title, no tabs, not a pipe table, and no auto-numbering needed, render inline with prefix
  if (
    lines.length <= 1 &&
    !processedText.includes('\t') &&
    !hasTitle &&
    !prefix &&
    !processedText.startsWith('~') &&
    !isPipeTableLine(processedText)
  ) {
    return <>{renderTextSegment(processedText)}</>;
  }

  return renderColumnLines(processedText, 0, false);
};
