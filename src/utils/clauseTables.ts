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
 * Converts consecutive pipe-table lines into a normalized 2D cell matrix
 * with colSpan (>) and rowSpan (^) merges computed.
 */
export function buildTableMatrix(rawRows: string[]): ParsedTableCell[][] {
  if (rawRows.length === 0) return [];

  const rawCells = rawRows.map(splitTableRowCells);
  const colCount = Math.max(1, ...rawCells.map((r) => r.length));

  const matrix: ParsedTableCell[][] = rawCells.map((r) =>
    Array.from({ length: colCount }, (_, cIdx) => ({
      text: r[cIdx] ?? '',
      colSpan: 1,
      rowSpan: 1,
      skip: false,
      isHorizontalMergeSkip: false,
      isVerticalMergeContinuation: false,
    }))
  );

  // Horizontal merges: ">" merges with the cell to its left
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 1; c < colCount; c++) {
      if (matrix[r][c].text === '>') {
        matrix[r][c].skip = true;
        matrix[r][c].isHorizontalMergeSkip = true;
        let left = c - 1;
        while (left > 0 && matrix[r][left].isHorizontalMergeSkip) left--;
        matrix[r][left].colSpan++;
      }
    }
  }

  // Vertical merges: "^" merges with the cell above
  for (let c = 0; c < colCount; c++) {
    for (let r = 1; r < matrix.length; r++) {
      if (!matrix[r][c].isHorizontalMergeSkip && matrix[r][c].text === '^') {
        matrix[r][c].skip = true;
        matrix[r][c].isVerticalMergeContinuation = true;
        let up = r - 1;
        while (up > 0 && matrix[up][c].skip) up--;
        matrix[up][c].rowSpan++;
      }
    }
  }

  return matrix;
}
