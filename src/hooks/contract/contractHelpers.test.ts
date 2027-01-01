import { describe, it, expect, vi } from 'vitest';

vi.mock('../../services/firebaseService', () => ({ generateContractId: () => 'ctr_test' }));

import {
  applyLibraryClause,
  applyLibraryClauseToTemplate,
  buildTemplateDraft,
  contractTitleForTemplate,
  createBlankDocument,
  isLinkedToLibraryClause,
  upsertQuestions,
} from './contractHelpers';

const q = (id: string, value?: any) => ({ id, value } as any);
const lib = (id: string, extra: any = {}) => ({ id, name: id, titleRu: id, contentRu: `текст ${id}`, ...extra } as any);
const tpl = (extra: any = {}) => ({
  id: 't1', name: 'Поставка', description: '', category: 'x',
  partyARole: 'Поставщик', partyBRole: 'Покупатель', clauseIds: [], questionnaire: [], ...extra,
} as any);

describe('contractHelpers', () => {
  it('creates a blank contract with a new id', () => {
    const doc = createBlankDocument();
    expect(doc.id).toBe('ctr_test');
    expect(doc.clauses).toEqual([]);
    expect(doc.partyA.shortName).toBe('Сторона А');
  });

  it('titles a contract from the template with the current year', () => {
    expect(contractTitleForTemplate(tpl(), new Date('2027-03-01'))).toBe('ДОГОВІР (ПОСТАВКА) № 2027/01');
    // the word is not repeated when the template name has it
    expect(contractTitleForTemplate(tpl({ name: 'Договір поставки' }), new Date('2027-03-01'))).toBe('ДОГОВІР ПОСТАВКИ № 2027/01');
  });

  describe('buildTemplateDraft', () => {
    it('takes clauses from the library by clauseIds, in template order', () => {
      const draft = buildTemplateDraft(tpl({ clauseIds: ['b', 'a', 'missing'] }), [lib('a'), lib('b')]);
      expect(draft.clauses.map((c) => c.id)).toEqual(['b', 'a']);
    });

    it('prefers the clause snapshot stored in the template', () => {
      const draft = buildTemplateDraft(tpl({ clauses: [lib('x')], clauseIds: ['a'] }), [lib('a')]);
      expect(draft.clauses.map((c) => c.id)).toEqual(['x']);
    });

    it('merges template and clause questions without duplicates and collects initial answers', () => {
      const draft = buildTemplateDraft(
        tpl({ clauseIds: ['a', 'b'], questionnaire: [q('q1', 'да'), q('q2')] }),
        [lib('a', { questions: [q('q2', 'из пункта'), q('q3', 5)] }), lib('b', { questions: [q('q3', 7)] })]
      );
      expect(draft.questionnaire.map((x) => x.id)).toEqual(['q1', 'q2', 'q3']);
      expect(draft.questionnaire[1].value).toBeUndefined(); // template question wins
      expect(draft.initialAnswers).toEqual({ q1: 'да', q3: 5 });
    });
  });

  it('upserts questions by id', () => {
    expect(upsertQuestions([q('a', 1), q('b', 2)], [q('b', 3), q('c', 4)])).toEqual([q('a', 1), q('b', 3), q('c', 4)]);
  });

  it('recognises linked clauses but not ad-hoc or unlinked copies', () => {
    expect(isLinkedToLibraryClause(lib('L'), 'L')).toBe(true);
    expect(isLinkedToLibraryClause(lib('i1', { libraryClauseId: 'L' }), 'L')).toBe(true);
    expect(isLinkedToLibraryClause(lib('i2', { libraryClauseId: 'L', isAdHoc: true }), 'L')).toBe(false);
    expect(isLinkedToLibraryClause(lib('i3', { libraryClauseId: 'L', isLinkedToLibrary: false }), 'L')).toBe(false);
  });

  it('applies library text but keeps the local placement and settings', () => {
    const local = lib('i1', { libraryClauseId: 'L', level: 2, showTitle: false, conditionRule: '[A]' });
    const saved = lib('L', { contentRu: 'новый', level: 0, conditionRule: '[B]' });
    const next = applyLibraryClause(local, saved);
    expect(next).toMatchObject({ id: 'i1', contentRu: 'новый', level: 2, conditionRule: '[A]', titleRu: '', libraryClauseId: 'L' });
  });

  it('updates a template only if it contains the clause', () => {
    const saved = lib('L', { contentRu: 'новый', questions: [q('qL')] });
    expect(applyLibraryClauseToTemplate(tpl({ clauses: [lib('other')] }), saved)).toBeNull();
    const updated = applyLibraryClauseToTemplate(tpl({ clauses: [lib('L')] }), saved)!;
    expect(updated.clauses![0].contentRu).toBe('новый');
    expect(updated.questionnaire.map((x: any) => x.id)).toEqual(['qL']);
  });
});
