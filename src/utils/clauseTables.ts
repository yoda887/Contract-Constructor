import { parseTable } from './clauseSyntax';

/**
 * Shared parser for ClauseBuddy pipe-delimited tables (Section 5 specification):
 *   | a | b | c |
 *   | > | ^ | [opt1|opt2] |
 *
 * Rules:
 * - Lines starting with "|" (excluding multi-column separators like "|||") form table rows.
 * - "|" inside square brackets "[...]" (e.g. choice variants [a|b]) does NOT split cells.
 * - ">" merges horizontally into the cell to its left (colSpan).
 * - "^" merges vertically into the cell above (rowSpan).
 * - Empty cells are preserved so every row has the same column grid.
 */

export interface ParsedTableCell {
  text: string;
  colSpan: number;
  rowSpan: number;
  /** True for any cell absorbed by a horizontal (>) or vertical (^) merge (skip in HTML <td>). */
  skip: boolean;
  /** True when absorbed by a horizontal merge (>): omit <w:tc> in DOCX. */
  isHorizontalMergeSkip: boolean;
  /** True when absorbed by a vertical merge (^): emit <w:vMerge w:val="continue"/> in DOCX. */
  isVerticalMergeContinuation: boolean;
}

/**
 * Returns true if a line represents a ClauseBuddy pipe-table row.
 * Excludes multi-column layout delimiters consisting solely of 3+ consecutive pipes ("|||").
 */
export function isPipeTableLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  if (/^\|{3,}$/.test(trimmed)) return false;
  return true;
}

/**
 * Splits a ClauseBuddy table row "| a | [b|c] | d |" on "|" characters
 * that are OUTSIDE square brackets "[...]".
 */
export function splitTableRowCells(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
  const withoutTrailing = inner.endsWith('|') ? inner.slice(0, -1) : inner;

  const cells: string[] = [];
  let current = '';
  let bracketDepth = 0;

  for (let i = 0; i < withoutTrailing.length; i++) {
    const ch = withoutTrailing[i];
    if (ch === '[') {
      bracketDepth++;
      current += ch;
    } else if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
    } else if (ch === '|' && bracketDepth === 0) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Converts consecutive pipe-table lines into a normalized 2D cell matrix.
 * Merge rules are taken from the Word add-in (clauseSyntax.parseTable), so a table
 * looks the same in the web app, in the Word card and in the inserted Word table:
 * ">" extends the owner cell to the right, a row of "^" (and ">" under a wide cell)
 * extends it down; ">"/"^" with no owner becomes an empty cell.
 */
export function buildTableMatrix(rawRows: string[]): ParsedTableCell[][] {
  if (rawRows.length === 0) return [];
  const t = parseTable(rawRows);
  return t.cells.map((row, r) =>
    row.map((cell, c) => {
      if (!cell.covered || !cell.owner) {
        return {
          text: cell.text,
          colSpan: cell.colspan,
          rowSpan: cell.rowspan,
          skip: false,
          isHorizontalMergeSkip: false,
          isVerticalMergeContinuation: false,
        };
      }
      const owner = t.cells[cell.owner.r][cell.owner.c];
      // Строка ниже владельца, его первая колонка: в Word это ячейка с vMerge=continue и той же шириной
      const vertical = r > cell.owner.r && c === cell.owner.c;
      return {
        text: '',
        colSpan: vertical ? owner.colspan : 1,
        rowSpan: 1,
        skip: true,
        isHorizontalMergeSkip: !vertical,
        isVerticalMergeContinuation: vertical,
      };
    })
  );
}
