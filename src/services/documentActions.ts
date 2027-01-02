import { ContractDocument } from '../types';
import type { DownloadOptions } from '../components/common/DownloadMenu';
import { copyDocumentToClipboard } from './documentTextService';

/** Word file; by default it has exactly what the preview shows. */
export async function downloadDocx(document: ContractDocument, options: DownloadOptions, showToast: (msg: string) => void) {
  try {
    const { exportDocumentToDocx } = await import('./exportService');
    await exportDocumentToDocx(document, {
      exportAsContentControls: false,
      includeQuestionnairePage: false,
      includeDisabled: false,
      ...options,
    });
    showToast('Файл DOCX сформовано й завантажено');
  } catch (err) {
    console.error('DOCX Export Error:', err);
    showToast('Не вдалося сформувати DOCX');
  }
}

export async function copyDocumentText(document: ContractDocument, showToast: (msg: string) => void) {
  try {
    await copyDocumentToClipboard(document);
    showToast('Повний текст договору скопійовано в буфер обміну');
  } catch {
    showToast('Не вдалося скопіювати текст');
  }
}
