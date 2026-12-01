import { describe, it, expect } from 'vitest';
import {
  buildClauseForSave,
  buildFolderTree,
  buildInsertion,
  createNewClauseDraft,
  hasColumnSeparators,
  indentLines,
  insertColumnSeparator,
  isPreviewUnnumbered,
  parseList,
  removeColumnSeparators,
  toggleLinePrefix,
  wrapSelection,
} from './clauseFormModel';
import type { Clause, FolderNode } from '../../../types';

describe('clauseFormModel: text transforms', () => {
  it('indents and outdents all selected lines and keeps the block selected', () => {
    const r = indentLines('a\nb\nc', 0, 3, 'increase');
    expect(r).toEqual({ text: '\ta\n\tb\nc', selectionStart: 0, selectionEnd: 5 });
    expect(indentLines(r.text, 0, 5, 'decrease').text).toBe('a\nb\nc');
  });

  it('moves the cursor with a single-line indent', () => {
    expect(indentLines('ab', 1, 1, 'increase')).toMatchObject({ text: '\tab', selectionStart: 2 });
    expect(indentLines('\tab', 2, 2, 'decrease')).toMatchObject({ text: 'ab', selectionStart: 1 });
    expect(indentLines('ab', 1, 1, 'decrease')).toMatchObject({ text: 'ab', selectionStart: 1 });
  });

  it('toggles bullets and dashes, keeping leading tabs and swapping markers', () => {
    expect(toggleLinePrefix('\tа', 0, 2, '• ').text).toBe('\t• а');
    expect(toggleLinePrefix('\t• а', 0, 4, '• ').text).toBe('\tа');
    expect(toggleLinePrefix('• а', 0, 3, '- ').text).toBe('- а');
    expect(toggleLinePrefix('— а', 0, 3, '- ').text).toBe('а');
  });

  it('builds insertions for variables, conditions and tags', () => {
    expect(buildInsertion('[', ']', '')).toBe('[Переменная]');
    expect(buildInsertion('[', ']', 'Цена')).toBe('[Цена]');
    expect(buildInsertion('{IF}', '', 'x')).toBe("{IF [ПЕРЕМЕННАЯ] == 'ЗНАЧЕНИЕ'} x {ENDIF}");
    expect(buildInsertion('{IF_ELSE}', '', '')).toContain('{ELSE} Альтернативный текст');
    expect(buildInsertion('<b>', '</b>', 'x')).toBe('<b>x</b>');
  });

  it('wraps the selection and puts the cursor after it', () => {
    expect(wrapSelection('a b c', 2, 3, '<i>', '</i>')).toEqual({ text: 'a <i>b</i> c', selectionStart: 10, selectionEnd: 10 });
  });

  it('counts columns when inserting separators and removes them again', () => {
    const two = insertColumnSeparator('AB', 1, 1);
    expect(two).toMatchObject({ text: 'A\n===\nB', columnsCount: 2, selectionStart: 6 });
    expect(insertColumnSeparator(two.text, two.text.length, two.text.length).columnsCount).toBe(3);
    expect(removeColumnSeparators('A\n===\nB\n|||\nC')).toBe('A\n\nB\n\nC');
    expect(hasColumnSeparators('A|||B')).toBe(true);
    expect(hasColumnSeparators(undefined)).toBe(false);
  });

  it('decides when the live preview is unnumbered', () => {
    expect(isPreviewUnnumbered({ contentRu: 'a' }, 'contentRu')).toBe(false);
    expect(isPreviewUnnumbered({ contentRu: 'a\n===\nb' }, 'contentRu')).toBe(true);
    expect(isPreviewUnnumbered({ contentRu: 'a', contentEn: 'x|||y' }, 'contentRu')).toBe(false);
    expect(isPreviewUnnumbered({ contentRu: 'a', columnsCount: 2 }, 'contentRu')).toBe(true);
  });
});

describe('clauseFormModel: saving and drafts', () => {
  const original = { id: 'c1', name: 'n', titleRu: ' T ', contentRu: ' x ', tags: ['a;b'], keywords: [] } as unknown as Clause;

  it('parses comma/semicolon separated lists', () => {
    expect(parseList(' a; b,,c ')).toEqual(['a', 'b', 'c']);
  });

  it('never trims text fields and keeps untouched tags', () => {
    const saved = buildClauseForSave({ form: { ...original }, original, targetMode: 'library', tagsInput: 'a;b', keywordsInput: '' });
    expect(saved.titleRu).toBe(' T ');
    expect(saved.contentRu).toBe(' x ');
    expect(saved.tags).toEqual(['a;b']);
  });

  it('marks clauses saved from a contract as ad hoc', () => {
    const saved = buildClauseForSave({ form: { id: 'x', name: 'n', contentRu: '' }, original: null, targetMode: 'document', tagsInput: '', keywordsInput: '' });
    expect(saved.isAdHoc).toBe(true);
    expect(saved.showTitle).toBe(false); // no title text
  });

  it('creates drafts for both modes', () => {
    expect(createNewClauseDraft('document', []).id).toMatch(/^adhoc-\d+$/);
    expect(createNewClauseDraft('library', [{ id: 'f9' } as FolderNode]).folderId).toBe('f9');
  });
});

describe('clauseFormModel: folder tree', () => {
  it('nests folders, hides deleted ones and survives cycles', () => {
    const tree = buildFolderTree([
      { id: 'a', name: 'A', parentId: '' },
      { id: 'b', name: 'B', parentId: 'a' },
      { id: 'd', name: 'D', parentId: 'a', deleted: true },
      { id: 'x', name: 'X', parentId: 'y' },
      { id: 'y', name: 'Y', parentId: 'x' },
    ] as FolderNode[]);
    expect(tree.map((n) => n.id)).toEqual(['a']);
    expect(tree[0].children!.map((n) => n.id)).toEqual(['b']);
  });
});
