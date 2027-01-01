import { hasRequisitesClause } from '../utils/requisites';
import { ContractDocument } from '../types';
import { resolveDocumentText } from '../utils/variableResolver';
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

export function generateFullText(doc: ContractDocument): string {
  let text = `${doc.title}\n`;
  text += `${doc.city}                                              ${doc.date}\n\n`;
  text += `${doc.partyA.name} (${doc.partyA.role}), в особі ${doc.partyA.directorGenitive || doc.partyA.director}, з однієї сторони, та ${doc.partyB.name} (${doc.partyB.role}), в особі ${doc.partyB.directorGenitive || doc.partyB.director}, з іншої сторони, уклали цей Договір про таке:\n\n`;

  doc.clauses.forEach((clause, idx) => {
    const rawNum = getHierarchicalNumber(doc.clauses, idx, doc.includeTitleInClause);
    const num = doc.includeNumbering !== false ? rawNum : '';
    const title = getClauseTitle(clause, doc.includeTitleInClause);
    const hasTitle = Boolean(title);
    const rawContent = resolveDocumentText(clause.contentRu || clause.contentEn || clause.contentUk || '', doc);
    const content = formatContentWithSubnumbers(rawContent, num, hasTitle, clause.noAutoSubnumbers);

    if (title) {
      text += `${num ? `${num}. ` : ''}${title.toUpperCase()}\n`;
      text += `${content}\n\n`;
    } else {
      text += `${content}\n\n`;
    }
  });

  if (!hasRequisitesClause(doc)) {
    text += `РЕКВІЗИТИ ТА ПІДПИСИ СТОРІН:\n\n`;
    text += `${doc.partyA.role.toUpperCase()}:\n${doc.partyA.name}\nКод ЄДРПОУ: ${doc.partyA.code}\nАдреса: ${doc.partyA.address}\nДиректор: ${doc.partyA.director}\n\n`;
    text += `${doc.partyB.role.toUpperCase()}:\n${doc.partyB.name}\nКод ЄДРПОУ: ${doc.partyB.code}\nАдреса: ${doc.partyB.address}\nДиректор: ${doc.partyB.director}\n`;
  }

  return text;
}

export function copyDocumentToClipboard(doc: ContractDocument): Promise<void> {
  const text = generateFullText(doc);
  return navigator.clipboard.writeText(text);
}

export function printDocument() {
  window.print();
}
