import { hasRequisitesClause } from '../utils/requisites';
import { ContractDocument } from '../types';
import { getExpandedRenderedClauses, getNumberedClauses } from '../utils/variableResolver';
import { getHierarchicalNumber, getClauseTitle, formatContentWithSubnumbers } from '../utils/numbering';
import { downloadUrl } from '../utils/download';

/**
 * Lightweight document actions (JSON download, plain text, clipboard, print).
 * Kept separate from exportService.ts so they do not pull the heavy `docx`
 * library into the main bundle — DOCX export is loaded on demand.
 */

export function exportDocumentToJson(doc: ContractDocument) {
  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
    JSON.stringify(doc, null, 2)
  )}`;
  downloadUrl(jsonString, `${doc.title.replace(/\s+/g, '_')}.json`);
}

/** Removes the markup that only matters on screen: <b>, <i>, <u>, <sup>, and column separators. */
function toPlainText(text: string): string {
  return text
    .replace(/\n?[ \t]*(?:={3,}|\|{3,})[ \t]*\n?/g, '\n\n')
    .replace(/<\/?(?:b|strong|i|em|u|sup)>/gi, '');
}

/**
 * The contract as plain text. It has the same content as the preview and the usual DOCX:
 * clauses switched off by conditions are left out, repeated ones appear once per participant.
 */
export function generateFullText(doc: ContractDocument): string {
  const blocks: string[] = [];

  if (doc.printTitle !== false) {
    blocks.push(`${doc.title}\n${doc.city}                                              ${doc.date}`);
  }

  if (doc.showSystemPreamble === true) {
const blank = '___________';
    const side = (p: ContractDocument['partyA']) => `${p.name || blank} (${p.role}), в особі ${p.directorGenitive || p.director || blank}`;
    blocks.push(`${side(doc.partyA)}, що діє на підставі Статуту, з однієї сторони, та ${side(doc.partyB)}, з іншої сторони, уклали цей Договір про таке:`);
  }

  const items = getExpandedRenderedClauses(doc);
  const numbered = getNumberedClauses(items);
  items.forEach(({ clause, resolvedTextRu }, idx) => {
    const text = toPlainText(resolvedTextRu);
    if (clause.formatAsTitle) {
      blocks.push(text.toUpperCase());
      return;
    }
    const num = doc.includeNumbering !== false ? getHierarchicalNumber(numbered, idx, doc.includeTitleInClause) : '';
    const title = getClauseTitle(clause, doc.includeTitleInClause);
    const content = formatContentWithSubnumbers(text, num, Boolean(title), clause.noAutoSubnumbers);
    blocks.push(title ? `${num ? `${num}. ` : ''}${title.toUpperCase()}\n${content}` : content);
  });

  if (!hasRequisitesClause(doc)) {
    blocks.push('АДРЕСИ, РЕКВІЗИТИ ТА ПІДПИСИ СТОРІН');
    for (const party of [doc.partyA, doc.partyB]) {
      blocks.push([
        party.role.toUpperCase(),
        party.name,
        `Код ЄДРПОУ / ІПН: ${party.code || '—'}`,
        `Адреса: ${party.address || '—'}`,
        `Банк: ${party.bankName || '—'}`,
        `Рахунок/IBAN: ${party.bankAccount || '—'}`,
        `Директор: ${party.director || '—'}`,
        'М.П. ___________________',
      ].filter(Boolean).join('\n'));
    }
  }

  return `${blocks.join('\n\n')}\n`;
}

export function copyDocumentToClipboard(doc: ContractDocument): Promise<void> {
  const text = generateFullText(doc);
  return navigator.clipboard.writeText(text);
}

export function printDocument() {
  window.print();
}
