import { describe, expect, it } from 'vitest';
import { createBlankDocument } from '../hooks/contract/contractHelpers';
import type { Clause } from '../types';
import { countUnfilled, fieldsToFill } from './fillingProgress';

const doc = (clause: Partial<Clause>, extra: object = {}) => ({
  ...createBlankDocument(),
  clauses: [{ id: 'c', name: 'П', titleRu: 'П', ...clause } as Clause],
  ...extra,
});
const keys = (d: ReturnType<typeof doc>) => fieldsToFill(d).map((v) => v.key);

describe('fieldsToFill', () => {
  it('asks only for fields of the shown languages', () => {
    const clause = { contentRu: '[Товар]', contentEn: '[Goods]' };
    expect(keys(doc(clause))).toEqual(['Товар']);
    expect(keys(doc(clause, { bilingual: true })).sort()).toEqual(['Goods', 'Товар']);
    expect(keys(doc({ contentEn: '[Goods]' }))).toEqual(['Goods']); // the only text there is
  });

  it('keeps a field in the list after it is filled in, and case forms together', () => {
    const clause = { contentRu: '[Товар], без [Товару]' };
    expect(keys(doc(clause))).toHaveLength(1);
    expect(keys(doc(clause, { customVariables: { Товар: 'Цемент' } }))).toContain('Товар');
  });

  it('a field named by its usual value is offered, but is not missing', () => {
    const d = doc({ contentRu: 'протягом [14] днів, до [31.12.2027], [Ціна]' });
    expect(keys(d)).toHaveLength(3);
    expect(countUnfilled(d, {}).fields).toBe(1);
  });
});
