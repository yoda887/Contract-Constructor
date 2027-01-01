/**
 * Pure logic of the clause editor (no React): drafts, the clause object that is saved,
 * the folder tree and text transformations used by the body editor and its toolbar.
 */
import { Clause, FolderNode } from '../../../types';
import { generateRandomDocId, generateUniqueClauseId } from '../../../utils/idGenerator';
import { extractClauseVariablesFromClause } from '../../../utils/clauseFields';

export type ClauseForm = Partial<Clause>;
export type BodyField = 'contentRu' | 'contentEn';
export type TargetMode = 'library' | 'document';

/** Form state before the modal initialises it from the clause. */
export const EMPTY_CLAUSE_FORM: ClauseForm = {
  name: '',
  titleRu: '',
  titleEn: '',
  contentRu: '',
  contentEn: '',
  category: 'Поставка',
  folderId: '3',
  questions: [],
  isFavorite: false,
  conditionRule: '',
  rate: '',
  description: '',
  tags: [],
  keywords: [],
  attributes: {},
  comments: ''
};

/** Categories offered when there are no folders. */
export const FALLBACK_CATEGORIES = ['Поставка', 'Відповідальність', 'Приймання', 'Підряд', 'Загальні умови', 'ЕДО', 'Форс-мажор', 'Оренда'];

/** Form for editing an existing clause: variables are always re-derived from the text. */
export function formFromClause(clause: Clause): ClauseForm {
  return {
    ...clause,
    // Always derive variables from current text (ClauseBuddy may have edited text without updating variables)
    variables: extractClauseVariablesFromClause(clause),
  };
}

/** Draft of a brand-new clause: an ad hoc clause in a contract, or a library clause. */
export function createNewClauseDraft(targetMode: TargetMode, folders: FolderNode[]): ClauseForm {
  if (targetMode === 'document') {
    return {
      id: `adhoc-${Date.now()}`,
      name: 'Індивідуальний пункт (Ad hoc)',
      titleRu: 'Особливі умови',
      titleEn: '',
      contentRu: 'Сторони домовилися, що [Умова_1]. За порушення умов застосовується [Санкція].',
      contentEn: '',
      category: 'Загальні умови',
      folderId: '3',
      isFavorite: false,
      questions: [],
      conditionRule: '',
      rate: '',
      description: '',
      tags: [],
      keywords: [],
      attributes: {},
      comments: ''
    };
  }
  return {
    id: generateRandomDocId(16),
    name: 'Новий пункт бібліотеки',
    titleRu: 'Відповідальність сторін',
    titleEn: '',
    contentRu: 'У разі порушення [Постачальником] строків поставки [Продукції] [Постачальник] сплачує [Покупцю] неустойку в розмірі 0,5% за кожен день прострочення.',
    contentEn: '',
    category: 'Поставка',
    folderId: folders[0]?.id || '',
    isFavorite: false,
    questions: [],
    conditionRule: '',
    rate: '',
    description: '',
    tags: [],
    keywords: [],
    attributes: {},
    comments: ''
  };
}

/** Splits "a, b; c" into ['a', 'b', 'c']. */
export function parseList(input: string): string[] {
  return input
    .split(/[,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * Builds the clause that is passed to onSave.
 * - Text fields are saved byte-for-byte (never trimmed) — ClauseBuddy markup preservation.
 * - Tags/keywords keep the original arrays if their input fields were not edited.
 * - For an existing clause, optional fields it did not have stay undefined.
 */
export function buildClauseForSave(params: {
  form: ClauseForm;
  original: Clause | null;
  targetMode: TargetMode;
  tagsInput: string;
  keywordsInput: string;
}): Clause {
  const { form, original: clause, targetMode, tagsInput, keywordsInput } = params;

  const isAdHoc = targetMode === 'document' || form.isAdHoc || form.id?.startsWith('adhoc-');
  const originalTagsJoined = (clause?.tags || []).join(', ');
  const originalKeywordsJoined = (clause?.keywords || []).join(', ');
  const parsedTags =
    clause && tagsInput === originalTagsJoined ? (clause.tags || []) : parseList(tagsInput);
  const parsedKeywords =
    clause && keywordsInput === originalKeywordsJoined ? (clause.keywords || []) : parseList(keywordsInput);

  // Byte-for-byte preservation (Section 5): NEVER trim or alter titleRu/contentRu/titleEn/contentEn/description/comments!
  const titleRu = form.titleRu ?? '';
  const titleEn = form.titleEn ?? '';
  const contentRu = form.contentRu ?? '';
  const contentEn = form.contentEn ?? '';
  const description = form.description ?? '';
  const comments = form.comments ?? '';

  const fullClause: Clause = {
    ...form,
    id: form.id || (targetMode === 'document' ? generateUniqueClauseId('adhoc') : generateRandomDocId(16)),
    name: form.name ?? '',
    titleRu,
    titleEn,
    contentRu,
    contentEn,
    category: form.category !== undefined ? form.category : (clause ? undefined : ''),
    folderId: form.folderId ?? '',
    isFavorite: Boolean(form.isFavorite),
    showTitle:
      form.showTitle !== undefined
        ? form.showTitle
        : (clause ? undefined : Boolean(titleRu.trim() || titleEn.trim())),
    conditionRule: form.conditionRule !== undefined ? form.conditionRule : (clause ? undefined : ''),
    rate: form.rate !== undefined ? form.rate : (clause ? undefined : ''),
    description,
    tags: parsedTags,
    keywords: parsedKeywords,
    attributes: form.attributes || {},
    comments,
    isAdHoc: isAdHoc ? true : form.isAdHoc,
    questions: form.questions !== undefined ? form.questions : (clause ? undefined : []),
    hideNumber: form.hideNumber !== undefined ? form.hideNumber : (clause ? undefined : false),
    noAutoSubnumbers: form.noAutoSubnumbers !== undefined ? form.noAutoSubnumbers : (clause ? undefined : false),
  } as Clause;
  // Recompute in-memory variables strictly from the saved text (firebaseService does not persist variables)
  fullClause.variables = extractClauseVariablesFromClause(fullClause);
  return fullClause;
}

/** Active folders as a tree (cycle-safe). */
export function buildFolderTree(folders: FolderNode[]): FolderNode[] {
  const active = folders.filter((f) => !f.deleted);
  const byParent = new Map<string, FolderNode[]>();
  for (const f of active) {
    const pid = f.parentId || '';
    const arr = byParent.get(pid) || [];
    arr.push(f);
    byParent.set(pid, arr);
  }
  const buildNodes = (parentId: string, visited = new Set<string>()): FolderNode[] => {
    const list = byParent.get(parentId) || [];
    return list
      .filter((f) => !visited.has(f.id))
      .map((f) => {
        const nextVisited = new Set(visited);
        nextVisited.add(f.id);
        return {
          ...f,
          children: buildNodes(f.id, nextVisited),
        };
      });
  };
  return buildNodes('');
}

/** True if numbering is shown for the clause (neither the number nor sub-numbers are hidden). */
export function isNumberingOn(form: ClauseForm): boolean {
  return !form.hideNumber && !form.noAutoSubnumbers;
}

/** True if the body is rendered without auto-numbering in the live preview. */
export function isPreviewUnnumbered(form: ClauseForm, field: BodyField): boolean {
  const text = form[field];
  return Boolean(
    form.hideNumber ||
    form.noAutoSubnumbers ||
    form.isMultiColumn ||
    (form.columnsCount && form.columnsCount >= 2) ||
    text?.includes('===') ||
    text?.includes('|||')
  );
}

// ---------------------------------------------------------------------------
// Text transformations (toolbar / keyboard). Each returns the new text and selection.
// ---------------------------------------------------------------------------

export interface TextEdit {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

/** Start and end (exclusive) of the full lines touched by the selection. */
function lineBlock(text: string, start: number, end: number) {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = text.indexOf('\n', end);
  if (lineEnd === -1) lineEnd = text.length;
  return { lineStart, lineEnd };
}

/** Tab / Shift+Tab on the selected lines (toolbar indent buttons). */
export function indentLines(text: string, start: number, end: number, direction: 'increase' | 'decrease'): TextEdit {
  const { lineStart, lineEnd } = lineBlock(text, start, end);
  const splitLines = text.substring(lineStart, lineEnd).split('\n');
  const modifiedLines = splitLines.map(line => {
    if (direction === 'increase') return '\t' + line;
    return line.startsWith('\t') ? line.substring(1) : line;
  });
  const newBlock = modifiedLines.join('\n');
  const newText = text.substring(0, lineStart) + newBlock + text.substring(lineEnd);

  if (start === end) {
    // Simple cursor position adjustments
    const originalFirstLine = splitLines[0] || '';
    const hasTabToRemove = direction === 'decrease' && originalFirstLine.startsWith('\t');
    const offset = direction === 'increase' ? 1 : (hasTabToRemove ? -1 : 0);
    const pos = Math.max(lineStart, start + offset);
    return { text: newText, selectionStart: pos, selectionEnd: pos };
  }
  // Keep selection of the whole block
  return { text: newText, selectionStart: lineStart, selectionEnd: lineStart + newBlock.length };
}

/** Toggles "• " or "- " list markers on the selected lines (keeps leading tabs). */
export function toggleLinePrefix(text: string, start: number, end: number, prefixToToggle: '• ' | '- '): TextEdit {
  const { lineStart, lineEnd } = lineBlock(text, start, end);
  const modifiedLines = text.substring(lineStart, lineEnd).split('\n').map(line => {
    let tabs = '';
    let rest = line;
    while (rest.startsWith('\t')) {
      tabs += '\t';
      rest = rest.substring(1);
    }

    if (prefixToToggle === '• ') {
      if (rest.startsWith('• ') || rest.startsWith('•')) {
        rest = rest.replace(/^•\s*/, '');
      } else {
        rest = rest.replace(/^([\-—])\s*/, '');
        rest = '• ' + rest;
      }
    } else if (prefixToToggle === '- ') {
      if (rest.startsWith('- ') || rest.startsWith('— ')) {
        rest = rest.replace(/^[\-—]\s*/, '');
      } else {
        rest = rest.replace(/^•\s*/, '');
        rest = '- ' + rest;
      }
    }
    return tabs + rest;
  });
  const newBlock = modifiedLines.join('\n');
  return {
    text: text.substring(0, lineStart) + newBlock + text.substring(lineEnd),
    selectionStart: lineStart,
    selectionEnd: lineStart + newBlock.length,
  };
}

/**
 * What to insert for a toolbar action. Special tags: "[" + "]" with no selection inserts
 * a [Переменная] placeholder; "{IF}" / "{IF_ELSE}" insert condition templates.
 */
export function buildInsertion(startTag: string, endTag: string, selectedText: string): string {
  if (startTag === '[' && endTag === ']' && !selectedText) return '[Змінна]';
  if (startTag === '{IF}' && !selectedText) return "{IF [ЗМІННА] == 'ЗНАЧЕННЯ'} Текст {ENDIF}";
  if (startTag === '{IF_ELSE}' && !selectedText) return "{IF [ЗМІННА] == 'ЗНАЧЕННЯ'} Основний текст {ELSE} Альтернативний текст {ENDIF}";
  if (startTag === '{IF}' && selectedText) return `{IF [ЗМІННА] == 'ЗНАЧЕННЯ'} ${selectedText} {ENDIF}`;
  if (startTag === '{IF_ELSE}' && selectedText) return `{IF [ЗМІННА] == 'ЗНАЧЕННЯ'} ${selectedText} {ELSE} Альтернатива {ENDIF}`;
  return startTag + selectedText + endTag;
}

/** Wraps the selection (or inserts at the cursor); the cursor goes after the inserted text. */
export function wrapSelection(text: string, start: number, end: number, startTag: string, endTag: string): TextEdit {
  const inserted = buildInsertion(startTag, endTag, text.substring(start, end));
  const pos = start + inserted.length;
  return { text: text.substring(0, start) + inserted + text.substring(end), selectionStart: pos, selectionEnd: pos };
}

const COLUMN_SEPARATOR = '\n===\n';

/** Inserts a column separator; returns the new text and the resulting number of columns. */
export function insertColumnSeparator(text: string, start: number, end: number): TextEdit & { columnsCount: number } {
  const newText = text.substring(0, start) + COLUMN_SEPARATOR + text.substring(end);
  const countSeparators = (newText.match(/(?:={3,}|\|{3,})/g) || []).length;
  const pos = start + COLUMN_SEPARATOR.length;
  return { text: newText, selectionStart: pos, selectionEnd: pos, columnsCount: countSeparators >= 2 ? 3 : 2 };
}

/** Removes "===" / "|||" column separators (switch to one column). */
export function removeColumnSeparators(text: string): string {
  const delimiterRegex = /\n?\s*(?:={3,}|\|{3,})\s*\n?/g;
  return text.split(delimiterRegex).filter(Boolean).join('\n\n');
}

export function hasColumnSeparators(text: string | undefined): boolean {
  const t = text || '';
  return t.includes('===') || t.includes('|||');
}

/** Pre-filled requisites and signatures for 2 or 3 parties. */
export function requisitesTemplate(cols: 2 | 3): string {
  if (cols === 2) {
    return `<b>[ПОКУПЕЦЬ]:</b>\n[Сторона_А]\nКод ЄДРПОУ/ІПН: [Код_Сторони_А]\nАдреса: [Адреса_Сторони_А]\nБанк: [Банк_Сторони_А]\nР/р (IBAN): [Рахунок_Сторони_А]\nДиректор: [Директор_Сторони_А]\n\nМ.П. ___________________ / [Директор_Сторони_А] /\n===\n<b>[ПОСТАЧАЛЬНИК]:</b>\n[Сторона_Б]\nКод ЄДРПОУ/ІПН: [Код_Сторони_Б]\nАдреса: [Адреса_Сторони_Б]\nБанк: [Банк_Сторони_Б]\nР/р (IBAN): [Рахунок_Сторони_Б]\nДиректор: [Директор_Сторони_Б]\n\nМ.П. ___________________ / [Директор_Сторони_Б] /`;
  }
  return `<b>[ЗАМОВНИК / СТОРОНА 1]:</b>\n[Сторона_А]\nКод ЄДРПОУ/ІПН: [Код_Сторони_А]\nАдреса: [Адреса_Сторони_А]\nБанк: [Банк_Сторони_А]\nР/р: [Рахунок_Сторони_А]\nДиректор: [Директор_Сторони_А]\n\nМ.П. ___________________\n===\n<b>[ВИКОНАВЕЦЬ / СТОРОНА 2]:</b>\n[Сторона_Б]\nКод ЄДРПОУ/ІПН: [Код_Сторони_Б]\nАдреса: [Адреса_Сторони_Б]\nБанк: [Банк_Сторони_Б]\nР/р: [Рахунок_Сторони_Б]\nДиректор: [Директор_Сторони_Б]\n\nМ.П. ___________________\n===\n<b>[ГАРАНТ / ПЛАТНИК / СТОРОНА 3]:</b>\n[Сторона_В]\nКод ЄДРПОУ/ІПН: [Код_Сторони_В]\nАдреса: [Адреса_Сторони_В]\nБанк: [Банк_Сторони_В]\nР/р: [Рахунок_Сторони_В]\nДиректор: [Директор_Сторони_В]\n\nМ.П. ___________________`;
}
