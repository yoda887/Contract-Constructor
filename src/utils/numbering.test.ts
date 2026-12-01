import { describe, it, expect } from 'vitest';
import {
  numberClauseLines,
  formatContentWithSubnumbers,
  extractClauseSubItems,
  getHierarchicalNumber,
  splitIndent,
} from './numbering';
import type { Clause } from '../types';

const numbers = (text: string, clauseNum = '3', hasTitle = false, disable = false) =>
  numberClauseLines(text, { clauseNum, hasTitle, disableAutoSubnumbers: disable })
    .filter((l) => l.kind !== 'blank')
    .map((l) => `${l.isClauseLine ? '*' : ''}${l.number}|${l.text}`);

describe('splitIndent', () => {
  it('counts tabs, or 4 / 2 leading spaces as one level', () => {
    expect(splitIndent('\t\tа')).toEqual({ tabCount: 2, text: 'а' });
    expect(splitIndent('    а')).toEqual({ tabCount: 1, text: 'а' });
    expect(splitIndent('  а')).toEqual({ tabCount: 1, text: 'а' });
    expect(splitIndent('а')).toEqual({ tabCount: 0, text: 'а' });
  });
});

describe('numberClauseLines: the rules', () => {
  it('untitled clause: the first content line carries the clause number, the rest are sub-items', () => {
    expect(numbers('Первый\nВторой\n\tТретий\n\t\tЧетвёртый')).toEqual([
      '*3|Первый', '3.1|Второй', '3.2|Третий', '3.2.1|Четвёртый',
    ]);
  });

  it('titled clause: every line is a sub-item', () => {
    expect(numbers('Первый\n\tВторой', '3', true)).toEqual(['3.1|Первый', '3.1.1|Второй']);
  });

  it('skips blank and "~" lines when looking for the first content line', () => {
    expect(numbers('\nПосле пустой\nВторой')).toEqual(['*3|После пустой', '3.1|Второй']);
    expect(numbers('~Без номера\nВторой\nТретий')).toEqual(['|Без номера', '*3|Второй', '3.1|Третий']);
  });

  it('an indented first line is still the clause line (no double number)', () => {
    expect(numbers('\tС отступом\nВторой')).toEqual(['*3|С отступом', '3.1|Второй']);
  });

  it('markers and manual prefixes are not numbered but can carry the clause number', () => {
    expect(numbers('• а\nТекст')).toEqual(['*|• а', '3.1|Текст']);
    expect(numbers('* звёздочка\nТекст')).toEqual(['*|звёздочка', '3.1|Текст']);
    expect(numbers('- дефис\nТекст')).toEqual(['*|- дефис', '3.1|Текст']);
  });

  it('maps ClauseBuddy explicit numbering to contract numbers', () => {
    expect(numbers('1. Явный\n1.1. Под\n2. Второй')).toEqual(['*3|Явный', '3.1|Под', '4|Второй']);
    expect(numbers('1. Явный', '3', true)).toEqual(['3.1|Явный']);
  });

  it('noAutoSubnumbers keeps the clause number but drops sub-numbers', () => {
    expect(numbers('Текст\nВторой', '3', false, true)).toEqual(['*3|Текст', '|Второй']);
  });

  it('numbers nothing in an unnumbered clause without title or in columns', () => {
    expect(numbers('Текст\nВторой', '')).toEqual(['*|Текст', '|Второй']);
    expect(numberClauseLines('А\nБ', { clauseNum: '3', hasTitle: false, multiColumn: true }).map((l) => l.number)).toEqual(['', '']);
  });
});

describe('formatContentWithSubnumbers (DOCX / clipboard)', () => {
  it('keeps ordinary clauses as before', () => {
    expect(formatContentWithSubnumbers('Первый\nВторой\n\tТретий', '3', false)).toBe('3. Первый\n3.1. Второй\n\t3.2. Третий');
    expect(formatContentWithSubnumbers('Первый\n\tВторой', '3', true)).toBe('3.1. Первый\n\t3.1.1. Второй');
  });

  it('fixes the cases where Word lost or misplaced the clause number', () => {
    expect(formatContentWithSubnumbers('~Без номера\nВторой\nТретий', '3', false)).toBe('Без номера\n3. Второй\n3.1. Третий');
    expect(formatContentWithSubnumbers('\nПосле пустой\nВторой', '3', false)).toBe('\n3. После пустой\n3.1. Второй');
    expect(formatContentWithSubnumbers('• а\n• б', '3', false)).toBe('3. • а\n• б');
    expect(formatContentWithSubnumbers('Текст\nВторой', '3', false, true)).toBe('3. Текст\nВторой');
  });
});

describe('extractClauseSubItems ([ref:…])', () => {
  const clause = (contentRu: string, extra: Partial<Clause> = {}) => ({ id: 'c', contentRu, titleRu: '', ...extra } as Clause);

  it('shows the same numbers as the contract', () => {
    const items = extractClauseSubItems(clause('~Без номера\nВторой\nТретий'), '3', false);
    expect(items.map((i) => `${i.previewText}=${i.number}`)).toEqual(['Второй=3', 'Третий=3.1', 'Третий=3.1']);
  });

  it('keeps the historical anchors so that existing references still resolve', () => {
    const items = extractClauseSubItems(clause('Первый\nВторой\n\tТретий'), '3', false);
        expect(items.map((i) => i.anchor)).toEqual(['1', '1', '2', '2', '3']);
    expect(items.map((i) => i.number)).toEqual(['3', '3.1', '3.1', '3.2', '3.2']);
  });
});

describe('getHierarchicalNumber', () => {
  const c = (id: string, extra: Partial<Clause> = {}) => ({ id, contentRu: 'Текст', titleRu: '', ...extra } as Clause);

  it('numbers top-level clauses and continues sub-numbering after a titled clause', () => {
    const clauses = [
      c('a', { titleRu: 'Предмет', contentRu: 'Первый\nВторой' }),
      c('b'),
      c('c', { titleRu: 'Оплата' }),
    ];
    expect(clauses.map((_, i) => getHierarchicalNumber(clauses, i))).toEqual(['1', '1.3', '2']);
  });

  it('skips clauses with hidden numbers', () => {
    const clauses = [c('a'), c('b', { hideNumber: true }), c('c')];
    expect(clauses.map((_, i) => getHierarchicalNumber(clauses, i))).toEqual(['1', '', '2']);
  });
});
