import React, { useRef, useState } from 'react';
import {
  BodyField,
  ClauseForm,
  TextEdit,
  hasColumnSeparators,
  indentLines,
  insertColumnSeparator as insertSeparatorText,
  removeColumnSeparators,
  requisitesTemplate,
  toggleLinePrefix as toggleLinePrefixText,
  wrapSelection,
} from './clauseFormModel';
import { editTable, insertTable, moveInTable, tableAt } from './tableEditing';
import type { BodyEditorActions } from './EditorToolbar';

type SetForm = React.Dispatch<React.SetStateAction<ClauseForm>>;

/**
 * Editing operations on the clause body (RU and EN textareas): toolbar actions,
 * Word-like keyboard handling and column layout. Text changes are computed by the
 * pure functions in clauseFormModel; this hook applies them and restores the cursor.
 */
export function useClauseTextEditing(form: ClauseForm, setForm: SetForm) {
  const contentRuRef = useRef<HTMLTextAreaElement>(null);
  const contentEnRef = useRef<HTMLTextAreaElement>(null);
  // The language the toolbar works on: the textarea that had the cursor last
  const [activeEditor, setActiveEditor] = useState<BodyField>('contentRu');
  // A textarea that never had the cursor is edited at its end, not at its start
  const visited = useRef(new Set<BodyField>());

  const refFor = (field: BodyField) => (field === 'contentRu' ? contentRuRef : contentEnRef);

  const handleFocus = (field: BodyField) => {
    visited.current.add(field);
    setActiveEditor(field);
  };

  /**
   * Puts the new text into a textarea as if it was typed, so Ctrl+Z can undo it,
   * and sets the selection. Only the changed part of the text is replaced.
   */
  const replaceText = (field: BodyField, { text, selectionStart, selectionEnd }: TextEdit) => {
    const ta = refFor(field).current;
    if (!ta) return;
    const old = ta.value;
    let from = 0;
    while (from < old.length && from < text.length && old[from] === text[from]) from++;
    let tail = 0;
    while (tail < old.length - from && tail < text.length - from && old[old.length - 1 - tail] === text[text.length - 1 - tail]) tail++;

    ta.focus({ preventScroll: true });
    ta.setSelectionRange(from, old.length - tail);
    const inserted = text.slice(from, text.length - tail);
    const typed = old === text || (typeof window.document.execCommand === 'function'
      && window.document.execCommand(inserted ? 'insertText' : 'delete', false, inserted));
    if (typed && ta.value === text) {
      ta.setSelectionRange(selectionStart, selectionEnd);
      return;
    }
    setForm(prev => ({ ...prev, [field]: text }));
    setTimeout(() => ta.setSelectionRange(selectionStart, selectionEnd), 0);
  };

  const applyEdit = <T extends TextEdit>(field: BodyField, edit: (text: string, start: number, end: number) => T): T | undefined => {
    const ta = refFor(field).current;
    if (!ta) return undefined;
    const end = ta.value.length;
    const result = visited.current.has(field)
      ? edit(ta.value, ta.selectionStart, ta.selectionEnd)
      : edit(ta.value, end, end);
    replaceText(field, result);
    return result;
  };

  const formatText = (startTag: string, endTag: string) =>
    applyEdit(activeEditor, (text, start, end) => wrapSelection(text, start, end, startTag, endTag));

  const insertColumnSeparator = () => {
    const result = applyEdit(activeEditor, insertSeparatorText);
    if (result) setForm(prev => ({ ...prev, isMultiColumn: true, columnsCount: result.columnsCount, noAutoSubnumbers: true }));
  };

  const undoOrRedo = (command: 'undo' | 'redo') => {
    refFor(activeEditor).current?.focus({ preventScroll: true });
    window.document.execCommand?.(command);
  };

  const actions: Omit<BodyEditorActions, 'openDslBuilder' | 'setColumns'> = {
    toggleLinePrefix: (prefix) => { applyEdit(activeEditor, (text, start, end) => toggleLinePrefixText(text, start, end, prefix)); },
    changeIndent: (direction) => { applyEdit(activeEditor, (text, start, end) => indentLines(text, start, end, direction)); },
    format: formatText,
    insertColumnSeparator,
    isInTable: () => {
      const ta = refFor(activeEditor).current;
      return Boolean(ta && visited.current.has(activeEditor) && tableAt(ta.value, ta.selectionStart));
    },
    insertTable: (rows, cols) => { applyEdit(activeEditor, (text, _start, end) => insertTable(text, end, rows, cols)); },
    editTable: (command) => { applyEdit(activeEditor, (text, start) => editTable(text, start, command)); },
    undo: () => undoOrRedo('undo'),
    redo: () => undoOrRedo('redo'),
  };

  /** Tab / Shift+Tab indent or move between table cells, Word-like Backspace at the start of a line. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, field: BodyField) => {
    const target = e.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const val = target.value;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;

    // In a table Tab goes to the next cell and Enter to the cell below: a line break would tear the row
    const isInsideRow = start > lineStart && val[start] !== undefined && val[start] !== '\n';
    const tableMove = e.key === 'Tab'
      ? moveInTable(val, start, e.shiftKey ? 'previous' : 'next')
      : e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && isInsideRow ? moveInTable(val, start, 'down') : null;
    if (tableMove) {
      e.preventDefault();
      replaceText(field, tableMove);
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();

      if (!e.shiftKey) {
        // Add tab
        const newVal = val.substring(0, lineStart) + '\t' + val.substring(lineStart);
        replaceText(field, { text: newVal, selectionStart: start + 1, selectionEnd: start + 1 });
      } else {
        // Remove tab if exists
        if (val.substring(lineStart, lineStart + 1) === '\t') {
          const newVal = val.substring(0, lineStart) + val.substring(lineStart + 1);
          const pos = Math.max(lineStart, start - 1);
          replaceText(field, { text: newVal, selectionStart: pos, selectionEnd: pos });
        }
      }
    } else if (e.key === 'Backspace' && start === end) {
      // Word-like Backspace at beginning of line
      const prefixBeforeCursor = val.substring(lineStart, start);

      // If cursor is at start of line
      if (prefixBeforeCursor === '') {
        const lineText = val.substring(lineStart);

        // If line has bullet, remove bullet
        if (/^([•\-—])\s*/.test(lineText)) {
          e.preventDefault();
          const cleanLine = lineText.replace(/^([•\-—])\s*/, '');
          const newVal = val.substring(0, lineStart) + cleanLine;
          replaceText(field, { text: newVal, selectionStart: lineStart, selectionEnd: lineStart });
          return;
        }

        // If numbering is active and user presses Backspace at the beginning of the clause / line 0
        if (lineStart === 0 && (!form.hideNumber || !form.noAutoSubnumbers)) {
          e.preventDefault();
          setForm(prev => ({ ...prev, hideNumber: true, noAutoSubnumbers: true }));
          return;
        }
      } else if (/^\t+$/.test(prefixBeforeCursor)) {
        // Cursor is after tabs at the beginning of content - remove one tab
        e.preventDefault();
        const newVal = val.substring(0, start - 1) + val.substring(start);
        replaceText(field, { text: newVal, selectionStart: start - 1, selectionEnd: start - 1 });
      }
    }
  };

  // ---- Columns ----------------------------------------------------------------

  /** True if choosing 2 or 3 columns would put the requisites template in place of the text. */
  const columnsReplaceText = () =>
    !hasColumnSeparators(form.contentRu) && Boolean((form[activeEditor] || '').trim());

  const setColumns = (columns: 1 | 2 | 3) => {
    if (columns === 1) {
      // Removes the separators from both languages
      setForm(prev => ({
        ...prev,
        contentRu: removeColumnSeparators(prev.contentRu || ''),
        contentEn: prev.contentEn ? removeColumnSeparators(prev.contentEn) : '',
        isMultiColumn: false,
        columnsCount: 1
      }));
    } else if (hasColumnSeparators(form.contentRu)) {
      setForm(prev => ({ ...prev, isMultiColumn: true, columnsCount: columns, noAutoSubnumbers: true }));
    } else {
      // Pre-fills requisites and signatures for 2 or 3 parties
      const text = requisitesTemplate(columns);
      replaceText(activeEditor, { text, selectionStart: 0, selectionEnd: 0 });
      setForm(prev => ({
        ...prev,
        titleRu: prev.titleRu || (columns === 2 ? 'Адреси, банківські реквізити та підписи Сторін' : 'Адреси, реквізити та підписи Сторін'),
        category: 'Реквізити',
        columnsCount: columns,
        isMultiColumn: true,
        noAutoSubnumbers: true
      }));
    }
  };

  /** Text currently selected in the active textarea (for the condition builder). */
  const selectedText = () => {
    const ta = refFor(activeEditor).current;
    return ta?.value.substring(ta.selectionStart, ta.selectionEnd) || '';
  };

  /** Forgets the cursor of the previous clause. */
  const reset = () => {
    visited.current.clear();
    setActiveEditor('contentRu');
  };

  return {
    contentRuRef, contentEnRef, actions, handleFocus, handleKeyDown,
    formatText, setColumns, columnsReplaceText, selectedText, reset,
  };
}
