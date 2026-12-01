import { Clause } from '../types';
import { isPipeTableLine } from './clauseTables';
import { parseLine, contractLineNumber, type ParsedLine } from './clauseSyntax';

// ===========================================================================
// Line numbering inside one clause — the SINGLE source of truth used by the
// on-screen contract, DOCX/clipboard export, [ref:…] references and the
// numbering of the following clauses.
//
// Rules:
// - Blank lines and "~" lines (explicitly unnumbered) are skipped.
// - Untitled clause: its own number goes on the FIRST content line; every
//   following plain line gets a sub-number (tab 0/1 → 3.1, tab 2 → 3.1.1).
// - Titled clause: every plain line gets a sub-number (tab 0 → 3.1, tab 1 → 3.1.1).
// - ClauseBuddy explicit numbering ("1.", "1.1.") maps to contract numbers;
//   markers ("*", "а)", "-", "•") and pipe-table rows get no number.
// - disableAutoSubnumbers turns off sub-numbers only (the clause number stays).
// ===========================================================================

/** Leading tabs as levels; 4 or 2 leading spaces count as one level. */
export function splitIndent(rawLine: string): { tabCount: number; text: string } {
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
  return { tabCount, text: cleanLine.trimStart() };
}

/** Manually typed prefixes ("1)", "а.", "-", "—", "•") — such lines are not auto-numbered. */
const MANUAL_PREFIX_RE = /^(\d+(\.\d+)*[\.\)]|\b[a-zA-Zа-яА-Я][\.\)]|[\-—•])\s/;

export type ClauseLineKind =
  | 'blank'
  | 'table'        // pipe-table row
  | 'unnumbered'   // "~ text"
  | 'numbered'     // ClauseBuddy "1." / "1.1."
  | 'continuation' // repeated ClauseBuddy number (same paragraph continues)
  | 'marker'       // bullet / letter / roman / manual prefix
  | 'text';        // plain line (auto-numbered)

export interface ClauseLine {
  index: number;
  raw: string;
  kind: ClauseLineKind;
  /** Indentation level for plain / unnumbered / manual-marker lines. */
  tabCount: number;
  /** Text without indentation, "~" and the ClauseBuddy prefix. */
  text: string;
  /** ClauseBuddy parse result for numbered / continuation / marker lines. */
  parsed?: ParsedLine;
  /** The clause's own number is shown on this line (untitled clauses only). */
  isClauseLine: boolean;
  /** Number shown before the line, without trailing dot ("3", "3.1"); '' if none. */
  number: string;
}

export interface ClauseLineNumberingOptions {
  /** Number of the clause, e.g. "3" or "2.1" ('' when the clause is unnumbered). */
  clauseNum: string;
  /** The clause title is shown (lines are then all sub-items). */
  hasTitle: boolean;
  disableAutoSubnumbers?: boolean;
  /** Requisites / signatures columns: no numbering at all. */
  multiColumn?: boolean;
}

export function numberClauseLines(text: string, options: ClauseLineNumberingOptions): ClauseLine[] {
  const { clauseNum, hasTitle, disableAutoSubnumbers = false, multiColumn = false } = options;
  const base = (clauseNum || '').replace(/\.$/, '');
  const autoSubnumbers = !disableAutoSubnumbers && !multiColumn && Boolean(base || hasTitle);
  const subCounters: number[] = [];
  const nextSubNumber = (depth: number): string => {
    while (subCounters.length < depth) subCounters.push(1);
    if (subCounters.length <= depth) subCounters.push(0);
    subCounters.length = depth + 1;
    subCounters[depth] += 1;
    const sub = subCounters.join('.');
    return base ? `${base}.${sub}` : sub;
  };

  const lines: ClauseLine[] = [];
  let lastNum = '';
  let clauseLineClaimed = hasTitle || multiColumn;

  (text || '').split('\n').forEach((raw, index) => {
    const line: ClauseLine = { index, raw, kind: 'text', tabCount: 0, text: raw, isClauseLine: false, number: '' };
    lines.push(line);

    if (!raw.trim()) {
      line.kind = 'blank';
      return;
    }
    if (isPipeTableLine(raw)) {
      line.kind = 'table';
      line.text = raw.trim();
      return;
    }

    const { tabCount, text: clean } = splitIndent(raw);
    line.tabCount = tabCount;
    line.text = clean;

    if (clean.startsWith('~')) {
      line.kind = 'unnumbered';
      line.text = clean.replace(/^~\s*/, '');
      return;
    }

    const claimClauseLine = () => {
      if (!clauseLineClaimed) {
        clauseLineClaimed = true;
        line.isClauseLine = true;
      }
    };

    if (!multiColumn) {
      const cb = parseLine(raw, lastNum, false, true);
      if (cb && cb.prefixType !== 'none') {
        line.parsed = cb;
        line.text = cb.cleanText;
        if (cb.prefixType === 'number') {
          if (cb.isContinuation) {
            line.kind = 'continuation';
            return;
          }
          lastNum = cb.rawNum;
          line.kind = 'numbered';
          line.number = (disableAutoSubnumbers ? cb.rawNum : contractLineNumber(cb.rawNum, clauseNum, hasTitle)).replace(/\.$/, '');
        } else {
          line.kind = 'marker';
        }
        claimClauseLine();
        return;
      }
    }

    if (MANUAL_PREFIX_RE.test(clean)) {
      line.kind = 'marker';
      claimClauseLine();
      return;
    }

    line.kind = 'text';
    if (!clauseLineClaimed) {
      claimClauseLine();
      line.number = base;
      return;
    }
    if (autoSubnumbers) {
      line.number = nextSubNumber(hasTitle ? tabCount : (tabCount > 0 ? tabCount - 1 : 0));
    }
  });

  // A clause made only of table rows: the clause number goes on the table
  if (!clauseLineClaimed) {
    const first = lines.find((l) => l.kind === 'table');
    if (first) first.isClauseLine = true;
  }
  return lines;
}

/**
 * Counters after a clause whose own number is `counters`: its numbered lines
 * (as shown in the contract) are taken into account, so that following
 * deeper clauses continue the numbering.
 */
function continueCountersAfterClause(counters: number[], content: string, hasTitle: boolean): number[] {
  let next = counters;
  for (const line of numberClauseLines(content, { clauseNum: counters.join('.'), hasTitle })) {
    if (line.number) {
      next = line.number.split('.').map((n) => parseInt(n, 10) || 0);
    }
  }
  return next;
}

/**
 * Computes hierarchical numbering (e.g., "1", "1.1", "1.1.1", "2", "2.1")
 * for a clause at targetIndex in an array of Clauses based on their indentation levels
 * and title presence (untitled clauses after a titled parent clause become sub-clauses).
 */
export function getHierarchicalNumber(
  clauses: Clause[],
  targetIndex: number,
  defaultIncludeTitle: boolean = true
): string {
  if (targetIndex < 0 || targetIndex >= clauses.length) return '';

  let counters: number[] = [];
  let activeTitleAtLevel: boolean[] = [];

  for (let i = 0; i <= targetIndex; i++) {
    const clause = clauses[i];
    if (clause.hideNumber || clause.formatAsTitle) {
      if (i === targetIndex) {
        return '';
      }
      continue;
    }

    const declLevel = Math.max(0, clause.level || 0);
    const hasTitle = isClauseTitleVisible(clause, defaultIncludeTitle);

    if (hasTitle) {
      activeTitleAtLevel = activeTitleAtLevel.slice(0, declLevel + 1);
      activeTitleAtLevel[declLevel] = true;

      while (counters.length <= declLevel) {
        counters.push(0);
      }
      counters = counters.slice(0, declLevel + 1);
      counters[declLevel] += 1;

      if (i === targetIndex) {
        return counters.join('.');
      }

      // Count all sub-lines in this titled clause so subsequent untitled clauses can continue numbering
      if (!clause.noAutoSubnumbers) {
        counters = continueCountersAfterClause(counters, clause.contentRu || '', true);
      }
    } else {
      let parentHasTitle = false;
      let deepestTitleLevel = 0;
      for (let l = activeTitleAtLevel.length - 1; l >= 0; l--) {
        if (activeTitleAtLevel[l]) {
          parentHasTitle = true;
          deepestTitleLevel = l;
          break;
        }
      }

      let effBaseLevel = declLevel;
      if (parentHasTitle) {
        effBaseLevel = (deepestTitleLevel + 1) + declLevel;
      }

      while (counters.length <= effBaseLevel) {
        counters.push(0);
      }
      counters = counters.slice(0, effBaseLevel + 1);
      counters[effBaseLevel] += 1;

      if (i === targetIndex) {
        return counters.join('.');
      }

      // Count subsequent sub-lines in this untitled clause
      if (!clause.noAutoSubnumbers) {
        counters = continueCountersAfterClause(counters, clause.contentRu || '', false);
      }
    }
  }

  return counters.join('.');
}

/**
 * Helper to determine if a clause title should be displayed.
 * Takes into account individual clause setting (showTitle) and document-wide default.
 * If clause has no title text in both RU and EN, it is treated as untitled (false).
 */
export function isClauseTitleVisible(clause: Clause, defaultIncludeTitle: boolean = true): boolean {
  if (clause.showTitle === false) {
    return false;
  }
  const hasTitleText = Boolean((clause.titleRu || '').trim() || (clause.titleEn || '').trim());
  if (!hasTitleText) {
    return false;
  }
  if (clause.showTitle === true) {
    return true;
  }
  return defaultIncludeTitle;
}

/**
 * Gets the title text for a clause if visible, otherwise empty string.
 */
export function getClauseTitle(
  clause: Clause,
  defaultIncludeTitle: boolean = true,
  lang: 'ru' | 'en' = 'ru'
): string {
  if (!isClauseTitleVisible(clause, defaultIncludeTitle)) {
    return '';
  }
  if (lang === 'en') {
    return clause.titleEn || clause.titleRu || clause.name || '';
  }
  return clause.titleRu || clause.name || '';
}

/**
 * Formats multi-line clause content so that paragraphs and tabbed sub-items
 * receive hierarchical sub-numbering (e.g. 1.1., 1.2., 1.2.1.) under clauseNum.
 * Supports ~ prefix to explicitly mark a line/paragraph as unnumbered.
 * If disableAutoSubnumbers is true or clauseNum is empty without title, outputs plain lines.
 */
export function formatContentWithSubnumbers(
  text: string,
  clauseNum: string,
  hasTitle: boolean,
  disableAutoSubnumbers: boolean = false
): string {
  if (!text) return '';
  const base = (clauseNum || '').replace(/\.$/, '');
  return numberClauseLines(text, { clauseNum, hasTitle, disableAutoSubnumbers })
    .map((line) => {
      const clausePrefix = line.isClauseLine && base && !line.number ? `${base}. ` : '';
      switch (line.kind) {
        case 'blank':
          return line.raw;
        case 'table':
          // Keep pipe-table rows intact without auto-numbering
          return line.raw.trim();
        case 'unnumbered':
          return `${'\t'.repeat(line.tabCount)}${line.text}`;
        case 'numbered':
        case 'continuation':
        case 'marker': {
          const cb = line.parsed;
          if (!cb) {
            // Manually typed prefix ("1)", "-", …): keep the line as is
            return `${'\t'.repeat(line.tabCount)}${clausePrefix}${line.text}`;
          }
          // Explicit ClauseBuddy numbering / markers — numbers as when inserted into Word, levels as tabs
          const tabs = '\t'.repeat(Math.max(0, cb.level - 1) + (hasTitle && cb.prefixType !== 'number' ? 1 : 0));
          if (line.kind === 'continuation') return `${tabs}${cb.cleanText}`;
          if (line.kind === 'numbered') return `${tabs}${line.number}. ${cb.cleanText}`;
          return `${tabs}${clausePrefix}${cb.prefixText} ${cb.cleanText}`;
        }
        default:
          return `${'\t'.repeat(line.tabCount)}${line.number ? `${line.number}. ` : ''}${line.text}`;
      }
    })
    .join('\n');
}

export interface ClauseSubItem {
  id: string; // e.g. `${clause.id}#${anchor}`
  anchor: string; // e.g. "1", "2", "2.1", or bookmark name
  number: string; // e.g. "4.1" or "4.2.1"
  previewText: string;
  isBookmark?: boolean;
}

/**
 * Extracts and calculates all sub-items / sub-points from a clause's content.
 */
export function extractClauseSubItems(
  clause: Clause,
  baseClauseNum: string,
  hasTitle: boolean = true
): ClauseSubItem[] {
  const content = clause.contentRu || clause.contentEn || '';
  if (!content) return [];

  const isTitle = isClauseTitleVisible(clause, hasTitle);

  // Numbers shown for each line — exactly as in the contract (screen / Word).
  // Anchors below keep their historical scheme so existing [ref:…] links still resolve.
  const canonical = numberClauseLines(content, {
    clauseNum: baseClauseNum,
    hasTitle: isTitle,
    disableAutoSubnumbers: clause.noAutoSubnumbers,
  });
  const base = (baseClauseNum || '').replace(/\.$/, '');
  const displayNumberAt = (index: number, fallback: string): string => {
    for (let i = index; i >= 0; i--) {
      if (canonical[i]?.number) return canonical[i].number;
    }
    return base || fallback;
  };

  const lines = content.split('\n');
  const subCounters: number[] = [];
  const items: ClauseSubItem[] = [];

  let lineCounter = 0;
  let lastNumS = '';

  lines.forEach((rawLine, lineIndex) => {
    if (!rawLine.trim()) return;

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

    // Check for inline bookmark: {#bookmark_name}
    const bookmarkMatch = cleanLine.match(/\{#([a-zA-Z0-9_\-]+)\}/);
    const bookmarkName = bookmarkMatch ? bookmarkMatch[1] : undefined;
    const cleanWithoutBookmark = cleanLine.replace(/\{#[a-zA-Z0-9_\-]+\}/g, '').trim();

    if (cleanWithoutBookmark.startsWith('~') || isPipeTableLine(cleanWithoutBookmark)) {
      return;
    }

    // Явная нумерация ClauseBuddy ("1.", "1.1."): номер как при вставке в Word; повтор номера — продолжение
    const cbN = parseLine(cleanWithoutBookmark, lastNumS);
    if (cbN && cbN.prefixType === 'number') {
      if (cbN.isContinuation) return;
      lastNumS = cbN.rawNum;
      lineCounter++;
      const anchorN = cbN.rawNum.replace(/\.$/, '');
      const numN = displayNumberAt(lineIndex, contractLineNumber(cbN.rawNum, baseClauseNum, isTitle).replace(/\.$/, ''));
      const textN = cbN.cleanText.replace(/<[^>]+>/g, '').replace(/\[[^\]]+\]/g, '...').trim();
      if (clause.id) {
        items.push({
          id: `${clause.id}#${anchorN}`,
          anchor: anchorN,
          number: numN,
          previewText: (textN.length > 50 ? textN.substring(0, 48) + '...' : textN) || `Подпункт ${numN}`,
          isBookmark: false,
        });
      }
      return;
    }

    lineCounter++;

    let subNumStr = '';
    if (isTitle) {
      const targetDepth = tabCount;
      while (subCounters.length < targetDepth) {
        subCounters.push(1);
      }
      if (subCounters.length <= targetDepth) {
        subCounters.push(0);
      }
      subCounters.length = targetDepth + 1;
      subCounters[targetDepth] += 1;

      subNumStr = subCounters.join('.');
    } else {
      if (lineCounter === 1 && tabCount === 0) {
        subNumStr = '';
      } else {
        const targetDepth = tabCount > 0 ? tabCount - 1 : 0;
        while (subCounters.length < targetDepth) {
          subCounters.push(1);
        }
        if (subCounters.length <= targetDepth) {
          subCounters.push(0);
        }
        subCounters.length = targetDepth + 1;
        subCounters[targetDepth] += 1;

        subNumStr = subCounters.join('.');
      }
    }

    const fullNum = displayNumberAt(lineIndex, `${lineCounter}`);

    const anchor = isTitle ? (subNumStr || `${lineCounter}`) : (subNumStr || `${lineCounter}`);
    const truncatedText = cleanWithoutBookmark.replace(/<[^>]+>/g, '').replace(/\[[^\]]+\]/g, '...').trim();
    const preview = truncatedText.length > 50 ? truncatedText.substring(0, 48) + '...' : truncatedText;

    if (clause.id) {
      // Add standard anchor (e.g. c-123#1 or c-123#2.1)
      items.push({
        id: `${clause.id}#${anchor}`,
        anchor: anchor,
        number: fullNum,
        previewText: preview || `Подпункт ${fullNum}`
      });

      // Also register plain line counter anchor if different
      if (`${lineCounter}` !== anchor) {
        items.push({
          id: `${clause.id}#${lineCounter}`,
          anchor: `${lineCounter}`,
          number: fullNum,
          previewText: preview || `Подпункт ${fullNum}`
        });
      }

      // If bookmark exists, add bookmark reference item
      if (bookmarkName) {
        items.push({
          id: `${clause.id}#${bookmarkName}`,
          anchor: bookmarkName,
          number: fullNum,
          previewText: preview || `Закладка: ${bookmarkName}`,
          isBookmark: true
        });
      }
    }
  });

  return items;
}
