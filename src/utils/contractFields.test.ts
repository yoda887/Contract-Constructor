import { describe, it, expect } from 'vitest';
import {
  allContractFieldAliases,
  findContractField,
  isContractFieldVariable,
  readContractField,
  writeContractField,
} from './contractFields';
import { resolveVariableValue, alignPartyVariablesWithPreamble } from './variableResolver';
import type { ContractDocument } from '../types';

const party = (p: string) => ({
  name: `ООО ${p}`, shortName: p, role: 'Роль', code: `код-${p}`, address: `адрес-${p}`, director: `дир-${p}`,
  directorGenitive: `дира-${p}`, bankAccount: `UA-${p}`, bankName: `банк-${p}`, mfo: '', email: '', phone: '',
});
const makeDoc = (): ContractDocument => ({
  id: 'd', title: 'ДОГОВОР № 7', number: '7', date: '2026-12-01', city: 'Киев',
  partyA: party('Альфа'), partyB: party('Бета'), clauses: [], customVariables: {}, questionnaire: [],
} as unknown as ContractDocument);

describe('contractFields', () => {
  it('finds fields case-insensitively, with or without brackets', () => {
    expect(findContractField('[Город]')).toEqual({ kind: 'doc', key: 'city' });
    expect(findContractField('ИНН СТОРОНЫ Б')).toEqual({ kind: 'party', party: 'partyB', key: 'code' });
    expect(findContractField('Цена')).toBeNull();
    expect(isContractFieldVariable('Сторона 1')).toBe(true);
  });

  it('reads "[Сторона А]" as the short name and "[Наименование стороны А]" as the full name', () => {
    const doc = makeDoc();
    expect(readContractField(doc, findContractField('Сторона А')!)).toBe('Альфа');
    expect(readContractField(doc, findContractField('Наименование стороны А')!)).toBe('ООО Альфа');
  });

  it('every alias reads back what was written through it (reading and writing cannot drift apart)', () => {
    for (const alias of allContractFieldAliases()) {
      const field = findContractField(alias)!;
      const doc = writeContractField({ ...makeDoc(), partyA: { ...party('Альфа'), shortName: '' }, partyB: { ...party('Бета'), shortName: '' } } as ContractDocument, field, 'НОВОЕ');
      expect(readContractField(doc, field), alias).toBe('НОВОЕ');
      expect(resolveVariableValue(alias, {}, doc), alias).toBe('НОВОЕ');
    }
  });

  it('replaces the number in the title and fills an empty short name', () => {
    expect(writeContractField(makeDoc(), findContractField('№')!, '15').title).toBe('ДОГОВОР № 15');
    const doc = { ...makeDoc(), partyB: { ...party('Бета'), shortName: '' } } as ContractDocument;
    expect(writeContractField(doc, findContractField('Сторона 2')!, 'ТОВ Гамма').partyB).toMatchObject({ name: 'ТОВ Гамма', shortName: 'ТОВ Гамма' });
  });

  it('does not override a value set explicitly in the contract variables', () => {
    expect(resolveVariableValue('Город', { 'Город': 'Львов' }, makeDoc())).toBe('Львов');
  });

  it('copies preamble data into standard variables', () => {
    expect(alignPartyVariablesWithPreamble(makeDoc())).toMatchObject({
      'Сторона А': 'Альфа', 'Сторона Б': 'Бета', 'Номер договора': '7', 'Дата договора': '2026-12-01', 'Город': 'Киев',
    });
  });
});
