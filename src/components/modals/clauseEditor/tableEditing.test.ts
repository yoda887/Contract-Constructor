import { describe, expect, it } from 'vitest';
import { editTable, insertTable, moveInTable, tableAt, TableCommand } from './tableEditing';
import { TextEdit } from './clauseFormModel';

/** "¦" marks the cursor; the result is the text with the selection in «». */
const at = (marked: string) => [marked.replace('¦', ''), marked.indexOf('¦')] as const;
const show = (e: TextEdit | null) => e && `${e.text.slice(0, e.selectionStart)}«${e.text.slice(e.selectionStart, e.selectionEnd)}»${e.text.slice(e.selectionEnd)}`;
const edit = (marked: string, command: TableCommand) => show(editTable(...at(marked), command));
const move = (marked: string, direction: 'next' | 'previous' | 'down') => show(moveInTable(...at(marked), direction));

describe('tableEditing', () => {
  it('finds the cell with the cursor; "|" inside [a|b] is not a border', () => {
    expect(tableAt(...at('текст ¦'))).toBeNull();
    expect(tableAt(...at('===\n|||¦'))).toBeNull(); // column separators
    expect(tableAt(...at('т\n| а | б |\n| [x|y] | в¦ |'))).toMatchObject({ row: 1, col: 1, grid: [['а', 'б'], ['[x|y]', 'в']] });
  });

  it('inserts a table on an empty line or below the current one, apart from other tables', () => {
    expect(show(insertTable(...at('¦'), 2, 2))).toBe('| «»  |   |\n|   |   |');
    expect(show(insertTable(...at('пер¦ший\nдругий'), 1, 2))).toBe('перший\n| «»  |   |\nдругий');
    expect(show(insertTable(...at('| а |\n¦\n| б |'), 1, 1))).toBe('| а |\n\n| «»  |\n\n| б |');
  });

  it('adds rows and columns', () => {
    const table = 'т\n| а¦ | б |\n| в | г |\nк';
    expect(edit(table, 'rowAbove')).toBe('т\n| «»  |   |\n| а | б |\n| в | г |\nк');
    expect(edit(table, 'rowBelow')).toBe('т\n| а | б |\n| «»  |   |\n| в | г |\nк');
    expect(edit(table, 'colLeft')).toBe('т\n| «»  | а | б |\n|   | в | г |\nк');
    expect(edit(table, 'colRight')).toBe('т\n| а | «»  | б |\n| в |   | г |\nк');
  });

  it('deletes rows, columns and the whole table', () => {
    const table = 'т\n| а | б |\n| в | г¦ |\nк';
    expect(edit(table, 'deleteRow')).toBe('т\n| а | «б» |\nк');
    expect(edit(table, 'deleteCol')).toBe('т\n| а |\n| «в» |\nк');
    expect(edit(table, 'deleteTable')).toBe('т\n«»к');
    expect(edit('т\n| а¦ |', 'deleteRow')).toBe('т«»');
  });

  it('keeps merged cells merged', () => {
    const merged = '| А¦ | > | б |\n| ^ | > | в |';
    expect(edit(merged, 'colRight')).toBe('| А | «>» | > | б |\n| ^ | > | > | в |');
    expect(edit(merged, 'rowBelow')).toBe('| А | > | б |\n| «^» | > |   |\n| ^ | > | в |');
    expect(edit(merged, 'deleteRow')).toBe('| «А» | > | в |');
    expect(edit(merged, 'deleteCol')).toBe('| «А» | б |\n| ^ | в |');
  });

  it('moves between cells, skips merged ones and adds a row at the end', () => {
    expect(move('| а¦ | > | б |', 'next')).toBe('| а | > | «б» |');
    expect(move('| а | > | б¦ |', 'previous')).toBe('| «а» | > | б |');
    expect(move('| ¦а | б |', 'previous')).toBe('| «»а | б |');
    expect(move('| а | б¦ |', 'next')).toBe('| а | б |\n| «»  |   |');
    expect(move('| а | б¦ |\n| в | г |', 'down')).toBe('| а | б |\n| в | «г» |');
    expect(move('| а | б¦ |', 'down')).toBe('| а | б |\n|   | «»  |');
    expect(move('текст¦', 'next')).toBeNull();
  });
});
