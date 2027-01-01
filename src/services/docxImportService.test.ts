import { describe, it, expect, vi } from 'vitest';
import mammoth from 'mammoth';
import { parseDocxFile, cleanSectionTitle } from './docxImportService';

/** The text mammoth reads from the file: one paragraph per line. */
function importText(lines: string[]) {
  vi.spyOn(mammoth, 'extractRawText').mockResolvedValue({ value: lines.join('\n\n'), messages: [] });
  return parseDocxFile({ name: 'file.docx', arrayBuffer: async () => new ArrayBuffer(0) } as File);
}

describe('docxImportService', () => {
  it('recognises a Ukrainian contract', async () => {
    const result = await importText([
      'ДОГОВІР ОРЕНДИ', 'Орендодавець та Орендар уклали цей Договір.',
      'Стаття 1. Предмет договору', 'Передається [Приміщення].',
      'РОЗДІЛ 2. Строк дії', 'Один рік.',
    ]);
    expect(result).toMatchObject({
      documentTitle: 'ДОГОВІР ОРЕНДИ', category: 'Оренда', partyARole: 'Орендодавець', partyBRole: 'Орендар',
    });
    expect(result.clauses.map((c) => c.title)).toEqual(expect.arrayContaining(['Предмет договору', 'Строк дії']));
  });

  it('keeps the role names of a Russian contract, as its text uses them', async () => {
    const result = await importText(['ДОГОВОР', 'Поставщик и Покупатель заключили договор.', '1. Предмет', 'Товар.']);
    expect(result).toMatchObject({ category: 'Поставка', partyARole: 'Поставщик', partyBRole: 'Покупатель' });
  });

  it('removes the section word and number from a title', () => {
    expect(cleanSectionTitle('Стаття 3. Відповідальність')).toBe('Відповідальність');
    expect(cleanSectionTitle('Раздел 2. Цена')).toBe('Цена');
  });
});
