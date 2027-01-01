import React, { useRef, useState } from 'react';
import {
  BodyField,
  ClauseForm,
  TextEdit,
  hasColumnSeparators,
  indentLines,
  insertColumnSeparator as insertSeparatorText,
  isNumberingOn,
  removeColumnSeparators,
  requisitesTemplate,
  toggleLinePrefix as toggleLinePrefixText,
  wrapSelection,
} from './clauseFormModel';
import type { BodyEditorActions } from './ClauseBodyEditor';

type SetForm = React.Dispatch<React.SetStateAction<ClauseForm>>;

/**
 * Editing operations on the clause body (RU and EN textareas): toolbar actions,
 * Word-like keyboard handling and column layout. Text changes are computed by the
 * pure functions in clauseFormModel; this hook applies them and restores the cursor.
 */
export function useClauseTextEditing(form: ClauseForm, setForm: SetForm) {
  const contentRuRef = useRef<HTMLTextAreaElement>(null);
  const contentEnRef = useRef<HTMLTextAreaElement>(null);
  // The textarea that has focus (the formatting toolbar is shown only for it)
  const [activeEditor, setActiveEditor] = useState<BodyField | null>(null);

  const refFor = (field: BodyField) => (field === 'contentRu' ? contentRuRef : contentEnRef);
  const currentField = (): BodyField => activeEditor || 'contentRu';

  /** Applies a text edit to a field and restores focus and selection after React re-renders. */
  const applyEdit = (field: BodyField, edit: (text: string, start: number, end: number) => TextEdit, extra: Partial<ClauseForm> = {}) => {
    const ta = refFor(field).current;
    if (!ta) return;
    const result = edit(form[field] || '', ta.selectionStart, ta.selectionEnd);
    setForm(prev => ({ ...prev, [field]: result.text, ...extra }));
    setTimeout(() => {
      ta.focus();
      ta.selectionStart = result.selectionStart;
      ta.selectionEnd = result.selectionEnd;
    }, 0);
  };

  /** Turns numbering of the clause on/off (like the numbering button in Word). */
  const toggleNumbering = () => {
    if (isNumberingOn(form)) {
      setForm(prev => ({ ...prev, hideNumber: true, noAutoSubnumbers: true }));
    } else {
      setForm(prev => ({ ...prev, hideNumber: false, noAutoSubnumbers: false }));
    }
  };

  const formatText = (startTag: string, endTag: string, field: BodyField = currentField()) =>
    applyEdit(field, (text, start, end) => wrapSelection(text, start, end, startTag, endTag));

  const insertColumnSeparator = (field: BodyField = currentField()) => {
    const ta = refFor(field).current;
    if (!ta) return;
    const result = insertSeparatorText(form[field] || '', ta.selectionStart, ta.selectionEnd);
    applyEdit(field, () => result, { isMultiColumn: true, columnsCount: result.columnsCount, noAutoSubnumbers: true });
  };

  /** Toolbar actions bound to one textarea. */
  const actionsFor = (field: BodyField, openDslBuilder: () => void): BodyEditorActions => ({
    toggleNumbering,
    toggleLinePrefix: (prefix) => applyEdit(field, (text, start, end) => toggleLinePrefixText(text, start, end, prefix)),
    changeIndent: (direction) => applyEdit(field, (text, start, end) => indentLines(text, start, end, direction)),
    format: (startTag, endTag) => formatText(startTag, endTag, field),
    insertColumnSeparator: () => insertColumnSeparator(field),
    openDslBuilder,
  });

  /** Tab / Shift+Tab indent, Word-like Backspace at the start of a line. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, field: BodyField) => {
    const target = e.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const val = target.value;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;

    if (e.key === 'Tab') {
      e.preventDefault();

      if (!e.shiftKey) {
        // Add tab
        const newVal = val.substring(0, lineStart) + '\t' + val.substring(lineStart);
        setForm(prev => ({ ...prev, [field]: newVal }));
        setTimeout(() => {
          target.selectionStart = target.selectionEnd = start + 1;
        }, 0);
      } else {
        // Remove tab if exists
        if (val.substring(lineStart, lineStart + 1) === '\t') {
          const newVal = val.substring(0, lineStart) + val.substring(lineStart + 1);
          setForm(prev => ({ ...prev, [field]: newVal }));
          setTimeout(() => {
            target.selectionStart = target.selectionEnd = Math.max(lineStart, start - 1);
          }, 0);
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
          setForm(prev => ({ ...prev, [field]: newVal }));
          setTimeout(() => {
            target.selectionStart = target.selectionEnd = lineStart;
          }, 0);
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
        setForm(prev => ({ ...prev, [field]: newVal }));
        setTimeout(() => {
          target.selectionStart = target.selectionEnd = start - 1;
        }, 0);
      }
    }
  };

  // ---- Columns ----------------------------------------------------------------

  /** Pre-fills requisites and signatures for 2 or 3 parties. */
  const applyRequisitesTemplate = (cols: 2 | 3) => {
    const field = currentField();
    setForm(prev => ({
      ...prev,
      [field]: requisitesTemplate(cols),
      titleRu: prev.titleRu || (cols === 2 ? 'Адреси, банківські реквізити та підписи Сторін' : 'Адреси, реквізити та підписи Сторін'),
      category: 'Реквізити',
      columnsCount: cols,
      isMultiColumn: true,
      noAutoSubnumbers: true
    }));
  };

  /** One column: removes the separators from both languages. */
  const switchToOneColumn = () => {
    const cleanRu = removeColumnSeparators(form.contentRu || '');
    const cleanEn = form.contentEn ? removeColumnSeparators(form.contentEn) : '';
    setForm(prev => ({ ...prev, contentRu: cleanRu, contentEn: cleanEn, isMultiColumn: false, columnsCount: 1 }));
  };

  /** 2 or 3 columns: applies the requisites template if there are no separators yet. */
  const switchToColumns = (cols: 2 | 3) => {
    if (!hasColumnSeparators(form.contentRu)) {
      applyRequisitesTemplate(cols);
    } else {
      setForm(prev => ({ ...prev, isMultiColumn: true, columnsCount: cols, noAutoSubnumbers: true }));
    }
  };

  /** Text currently selected in the active textarea (for the DSL condition builder). */
  const selectedTextInActiveEditor = () => {
    const ta = (activeEditor === 'contentEn' ? contentEnRef : contentRuRef).current;
    return ta?.value.substring(ta.selectionStart, ta.selectionEnd) || '';
  };

  return {
    contentRuRef,
    contentEnRef,
    activeEditor,
    setActiveEditor,
    actionsFor,
    formatText,
    handleKeyDown,
    switchToOneColumn,
    switchToColumns,
    selectedTextInActiveEditor,
  };
}
