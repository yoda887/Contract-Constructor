import type { Clause, ContractDocument } from '../types';

const REQUISITES_TITLE = /рекв[іи]зит|п[іо]дпис/i;

/** True if the contract has its own requisites / signatures clause, so the standard block is not added. */
export function hasRequisitesClause(doc: ContractDocument): boolean {
  return doc.clauses.some((c: Clause) =>
    c.isMultiColumn ||
    (c.columnsCount !== undefined && c.columnsCount > 1) ||
    c.contentRu?.includes('===') ||
    c.contentRu?.includes('|||') ||
    c.category === 'Реквизиты' ||
    c.category === 'Реквізити' ||
    REQUISITES_TITLE.test(c.titleRu || '')
  );
}
