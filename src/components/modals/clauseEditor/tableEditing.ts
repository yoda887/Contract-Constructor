/**
 * Editing of ClauseBuddy tables in the clause text (lines "| a | b |"), no React here.
 * Merged cells (">" = joined to the left, "^" = joined to the cell above) stay merged.
 */
import { isTableLine, parseTable, splitCells } from '../../../utils/clauseSyntax';
import type { TextEdit } from './clauseFormModel';

interface TableAtCursor {
  /** Lines of the table: [first, last]. */
  first: number;
  last: number;
  lines: string[];
  /** Cells as written, every row has the same number of them. */
  grid: string[][];
  row: number;
  col: number;
}

export type TableCommand = 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'deleteRow' | 'deleteCol' | 'deleteTable';

const lineStartOf = (lines: string[], index: number) => lines.slice(0, index).reduce((sum, l) => sum + l.length + 1, 0);

/** Positions of the "|" that separate cells (not those inside [a|b]). */
function pipesOf(line: string): number[] {
  const pipes: number[] = [];
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '[') depth++;
    else if (line[i] === ']' && depth > 0) depth--;
    else if (line[i] === '|' && depth === 0) pipes.push(i);
  }
  return pipes;
}

/** The table that has the cursor, or null. */
export function tableAt(text: string, pos: number): TableAtCursor | null {
  const lines = text.split('\n');
  const current = text.slice(0, pos).split('\n').length - 1;
  if (!isTableLine(lines[current])) return null;
  let first = current;
  let last = current;
  while (first > 0 && isTableLine(lines[first - 1])) first--;
  while (last < lines.length - 1 && isTableLine(lines[last + 1])) last++;

  const rows = lines.slice(first, last + 1).map(splitCells);
  const cols = Math.max(...rows.map((r) => r.length));
  const grid = rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] ?? ''));
  const offset = pos - lineStartOf(lines, current);
  const col = Math.min(cols - 1, Math.max(0, pipesOf(lines[current]).filter((p) => p < offset).length - 1));
  return { first, last, lines, grid, row: current - first, col };
}

const rowText = (cells: string[]) => `|${cells.map((c) => (c ? ` ${c} ` : '   ')).join('|')}|`;

/** Selection of the text of a cell; in an empty cell the cursor stands in its middle. */
function cellSelection(lines: string[], lineIndex: number, col: number) {
  const line = lines[lineIndex];
  const pipes = pipesOf(line);
  const from = pipes[col] + 1;
  const raw = line.slice(from, pipes[col + 1] ?? line.length);
  const base = lineStartOf(lines, lineIndex) + from;
  if (!raw.trim()) {
    const middle = base + Math.min(1, raw.length);
    return { selectionStart: middle, selectionEnd: middle };
  }
  const start = base + raw.length - raw.trimStart().length;
  return { selectionStart: start, selectionEnd: start + raw.trim().length };
}

/** Writes the grid in place of the table and puts the cursor into a cell. */
function withGrid(table: TableAtCursor, grid: string[][], row: number, col: number): TextEdit {
  const lines = [...table.lines.slice(0, table.first), ...grid.map(rowText), ...table.lines.slice(table.last + 1)];
  return { text: lines.join('\n'), ...cellSelection(lines, table.first + row, col) };
}

/** Inserts an empty table on an empty line, or below the line with the cursor. */
export function insertTable(text: string, pos: number, rows: number, cols: number): TextEdit {
  const lines = text.split('\n');
  const current = text.slice(0, pos).split('\n').length - 1;
  const onEmptyLine = !lines[current].trim();
  const before = lines.slice(0, onEmptyLine ? current : current + 1);
  const after = lines.slice(current + 1);
  // Neighbouring tables would become one
  if (before.length > 0 && isTableLine(before[before.length - 1])) before.push('');
  if (after.length > 0 && isTableLine(after[0])) after.unshift('');
  const table = Array.from({ length: rows }, () => rowText(Array(cols).fill('')));
  const next = [...before, ...table, ...after];
  return { text: next.join('\n'), ...cellSelection(next, before.length, 0) };
}

export function editTable(text: string, pos: number, command: TableCommand): TextEdit {
  const table = tableAt(text, pos);
  if (!table) return { text, selectionStart: pos, selectionEnd: pos };
  const { row, col } = table;
  const grid = table.grid.map((r) => [...r]);
  const cells = parseTable(table.lines.slice(table.first, table.last + 1)).cells;
  const rows = grid.length;
  const cols = grid[0].length;

  const insertRow = (at: number) => {
    // Inside a merged area the new cells belong to it
    const isMerged = (c: number) => at < rows && cells[at][c].owner && cells[at][c].owner!.r < at;
    grid.splice(at, 0, grid[0].map((_, c) => (isMerged(c) ? table.grid[at][c] : '')));
    return withGrid(table, grid, at, col);
  };
  const insertCol = (at: number) => {
    grid.forEach((r, i) => {
      const owner = at < cols ? cells[i][at].owner : undefined;
      r.splice(at, 0, owner && owner.c < at ? '>' : '');
    });
    return withGrid(table, grid, row, at);
  };

  const removesAll = command === 'deleteTable' || (command === 'deleteRow' && rows === 1) || (command === 'deleteCol' && cols === 1);
  if (removesAll) {
    const lines = [...table.lines.slice(0, table.first), ...table.lines.slice(table.last + 1)];
    const at = Math.min(lineStartOf(lines, table.first), lines.join('\n').length);
    return { text: lines.join('\n'), selectionStart: at, selectionEnd: at };
  }

  switch (command) {
    case 'rowAbove': return insertRow(row);
    case 'rowBelow': return insertRow(row + 1);
    case 'colLeft': return insertCol(col);
    case 'colRight': return insertCol(col + 1);
    case 'deleteRow':
      // The text of a cell merged downwards moves to what is left of it
      cells[row].forEach((cell, c) => { if (cell.rowspan > 1) grid[row + 1][c] = grid[row][c]; });
      grid.splice(row, 1);
      return withGrid(table, grid, Math.min(row, rows - 2), col);
    default:
      cells.forEach((r, i) => {
        if (r[col].colspan <= 1) return;
        for (let k = 0; k < r[col].rowspan; k++) grid[i + k][col + 1] = grid[i + k][col];
      });
      grid.forEach((r) => r.splice(col, 1));
      return withGrid(table, grid, row, Math.min(col, cols - 2));
  }
}

/** Moves to the next / previous cell (Tab) or to the cell below (Enter); a row is added after the last one. */
export function moveInTable(text: string, pos: number, direction: 'next' | 'previous' | 'down'): TextEdit | null {
  const table = tableAt(text, pos);
  if (!table) return null;
  const cells = parseTable(table.lines.slice(table.first, table.last + 1)).cells;
  const rows = cells.length;
  const cols = cells[0].length;
  const step = direction === 'previous' ? -1 : direction === 'next' ? 1 : cols;
  let index = table.row * cols + table.col + step;
  // Cells covered by a merged one are skipped
  while (index >= 0 && index < rows * cols && cells[Math.floor(index / cols)][index % cols].covered) index += step;
  if (index < 0) return { text, selectionStart: pos, selectionEnd: pos };

  const row = Math.floor(index / cols);
  const grid = row < rows ? table.grid : [...table.grid, Array(cols).fill('')];
  return withGrid(table, grid, Math.min(row, rows), index % cols);
}
