import { describe, it, expect } from 'vitest';
import { generateFullText } from './documentTextService';
import type { ContractDocument } from '../types';

const clause = (id: string, extra: any = {}) => ({
  id, name: id, titleRu: `Пункт ${id}`, titleEn: '', contentRu: `Текст ${id}.`, contentEn: '', ...extra,
});
const party = (role: string) => ({ role, name: `ТОВ ${role}`, shortName: '', code: '1', address: 'Київ', bankName: 'Банк', bankAccount: 'UA1', director: 'Іваненко', directorGenitive: 'Іваненка' });
const makeDoc = (clauses: any[], extra: any = {}) => ({
  id: 'd', title: 'ДОГОВІР', number: '1', date: '1 січня 2027 р.', city: 'м. Київ',
  partyA: party('Постачальник'), partyB: party('Покупець'),
  clauses, customVariables: {}, questionnaire: [], ...extra,
} as unknown as ContractDocument);

describe('generateFullText', () => {
  it('leaves out clauses switched off by conditions and numbers the rest without gaps', () => {
    const doc = makeDoc([
      clause('A'),
      clause('B', { conditionRule: "[ЕДО] == 'так'" }),
      clause('C'),
    ], { customVariables: { 'ЕДО': 'ні' } });
    const text = generateFullText(doc);
    expect(text).not.toContain('Текст B');
    expect(text).toContain('1. ПУНКТ A');
    expect(text).toContain('2. ПУНКТ C');
    expect(generateFullText({ ...doc, customVariables: { 'ЕДО': 'так' } })).toContain('2. ПУНКТ B');
  });

  it('repeats a clause for every participant', () => {
    const text = generateFullText(makeDoc(
      [clause('A', { contentRu: 'Учасник: [Учасник].', repeatClauseField: 'Учасник' })],
      { repeatingLists: { 'Учасник': ['Альфа', 'Бета'] } },
    ));
    expect(text).toContain('Учасник: Альфа.');
    expect(text).toContain('Учасник: Бета.');
  });

  it('follows the document settings for the title and the preamble', () => {
    expect(generateFullText(makeDoc([clause('A')]))).not.toContain('уклали цей Договір');
    const text = generateFullText(makeDoc([clause('A')], { printTitle: false, showSystemPreamble: true }));
    expect(text.startsWith('ТОВ Постачальник (Постачальник), в особі Іваненка')).toBe(true);
  });

  it('has no markup', () => {
    const text = generateFullText(makeDoc([clause('A', { contentRu: '<b>Покупець:</b>\nЛівий\n===\nПравий' })]));
    expect(text).toContain('Покупець:');
    expect(text).not.toMatch(/<\/?b>|===/);
  });

  it('adds requisites only when no clause has them', () => {
    expect(generateFullText(makeDoc([clause('A')])).match(/Рахунок\/IBAN: UA1/g)).toHaveLength(2);
    expect(generateFullText(makeDoc([clause('A', { titleRu: 'Реквізити сторін' })]))).not.toContain('Рахунок/IBAN');
  });
});
