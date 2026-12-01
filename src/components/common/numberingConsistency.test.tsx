// @vitest-environment jsdom
/**
 * The contract on screen, the DOCX / clipboard text and [ref:…] references
 * must show the same numbers for every line of a clause.
 */
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { HighlightedClauseText } from './HighlightedClauseText';
import { formatContentWithSubnumbers, extractClauseSubItems } from '../../utils/numbering';
import type { Clause, ContractDocument } from '../../types';

afterEach(() => cleanup());

const doc = { id: 'd', title: '', partyA: {}, partyB: {}, clauses: [], customVariables: {}, questionnaire: [] } as unknown as ContractDocument;
const compact = (s: string) => s.replace(/\s+/g, '');

function screenLines(text: string, clauseNum: string, hasTitle: boolean, disable: boolean): string[] {
  const prefix = !hasTitle && clauseNum ? <span>{clauseNum}. </span> : null;
  const { container } = render(
    <HighlightedClauseText text={text} document={doc} clauseNum={clauseNum} hasTitle={hasTitle} disableAutoSubnumbers={disable} prefix={prefix} />
  );
  const rows = Array.from(container.querySelectorAll('.preview-line')).map((e) => compact(e.textContent || ''));
  return rows.length ? rows : [compact(container.textContent || '')].filter(Boolean);
}

function wordLines(text: string, clauseNum: string, hasTitle: boolean, disable: boolean): string[] {
  return formatContentWithSubnumbers(text, clauseNum, hasTitle, disable).split('\n').filter((l) => l.trim()).map(compact);
}

const TRICKY = [
  'Первый\nВторой\n\tТретий\n\t\tЧетвёртый',
  '\tС отступом\nВторой',
  '~Без номера\nВторой\nТретий',
  '\nПосле пустой\nВторой',
  '• а\n• б',
  '* звёздочка\n\tОтступ',
  '1. Явный\n1.1. Под\n2. Второй',
  '- дефис\nТекст\n    Пробелы',
  'а) буква\nТекст',
  '* звёздочка',
  'Один',
];

describe('numbering is the same on screen, in Word and in references', () => {
  for (const text of TRICKY) {
    for (const [clauseNum, hasTitle, disable] of [['3', false, false], ['3', true, false], ['2.1', false, false], ['3', false, true], ['', false, false]] as const) {
      it(`${JSON.stringify(text)} num=${clauseNum || '—'}${hasTitle ? ' title' : ''}${disable ? ' noAuto' : ''}`, () => {
        const screen = screenLines(text, clauseNum, hasTitle, disable);
        expect(screen).toEqual(wordLines(text, clauseNum, hasTitle, disable));

        if (!clauseNum) return;
        const shownNumbers = new Set(screen.join(' ').match(/\d+(?:\.\d+)*(?=\.)/g) || []);
        shownNumbers.add(clauseNum);
        const clause = { id: 'c', contentRu: text, titleRu: hasTitle ? 'Т' : '', noAutoSubnumbers: disable } as Clause;
        for (const item of extractClauseSubItems(clause, clauseNum, hasTitle)) {
          expect(shownNumbers.has(item.number)).toBe(true);
        }
      });
    }
  }
});
