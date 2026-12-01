import { ContractDocument } from '../types';
import { resolveDocumentText } from '../utils/variableResolver';
import { getHierarchicalNumber, getClauseTitle, formatContentWithSubnumbers } from '../utils/numbering';

/**
 * Lightweight document actions (JSON download, plain text, clipboard, print).
 * Kept separate from exportService.ts so they do not pull the heavy `docx`
 * library into the main bundle — DOCX export is loaded on demand.
 */

export function exportDocumentToJson(doc: ContractDocument) {
  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
    JSON.stringify(doc, null, 2)
  )}`;
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', jsonString);
  downloadAnchor.setAttribute('download', `${doc.title.replace(/\s+/g, '_')}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function generateFullText(doc: ContractDocument): string {
  let text = `${doc.title}\n`;
  text += `${doc.city}                                              ${doc.date}\n\n`;
  text += `${doc.partyA.name} (${doc.partyA.role}), в лице ${doc.partyA.directorGenitive || doc.partyA.director}, с одной стороны, и ${doc.partyB.name} (${doc.partyB.role}), в лице ${doc.partyB.directorGenitive || doc.partyB.director}, с другой стороны, заключили настоящий Договор о нижеследующем:\n\n`;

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

  const hasCustomRequisitesClause = doc.clauses.some(c => 
    c.isMultiColumn || 
    (c.columnsCount !== undefined && c.columnsCount > 1) ||
    c.contentRu?.includes('===') ||
    c.contentRu?.includes('|||') ||
    (c.category === 'Реквизиты' || (c.titleRu && (c.titleRu.toLowerCase().includes('реквизит') || c.titleRu.toLowerCase().includes('подпис'))))
  );

  if (!hasCustomRequisitesClause) {
    text += `РЕКВИЗИТЫ И ПОДПИСИ СТОРОН:\n\n`;
    text += `${doc.partyA.role.toUpperCase()}:\n${doc.partyA.name}\nКод ЕГРПОУ: ${doc.partyA.code}\nАдрес: ${doc.partyA.address}\nДиректор: ${doc.partyA.director}\n\n`;
    text += `${doc.partyB.role.toUpperCase()}:\n${doc.partyB.name}\nКод ЕГРПОУ: ${doc.partyB.code}\nАдрес: ${doc.partyB.address}\nДиректор: ${doc.partyB.director}\n`;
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
