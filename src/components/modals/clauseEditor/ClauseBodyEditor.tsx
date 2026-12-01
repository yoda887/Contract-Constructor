import React, { useEffect, useRef, useState } from 'react';
import { Trash2, GitBranch, ListOrdered, List, Indent, Outdent, ChevronDown, Split, Link2 } from 'lucide-react';
import { Clause } from '../../../types';
import { getHierarchicalNumber, extractClauseSubItems, isClauseTitleVisible } from '../../../utils/numbering';
import { LivePreview } from './LivePreview';

export type BodyLanguage = 'ru' | 'en';

/** Toolbar actions; they act on the selection of this editor's textarea. */
export interface BodyEditorActions {
  toggleNumbering: () => void;
  toggleLinePrefix: (prefix: '• ' | '- ') => void;
  changeIndent: (direction: 'increase' | 'decrease') => void;
  format: (startTag: string, endTag: string) => void;
  insertColumnSeparator: () => void;
  openDslBuilder: () => void;
}

const LABELS = {
  ru: {
    badge: 'UK',
    clear: 'Очистить текст',
    numberingOn: 'Нумерация включена (нажмите для отключения)',
    numberingOff: 'Включить нумерацию (как в Word)',
    bullets: 'Маркированный список (•)',
    dashes: 'Список с дефисом (-)',
    outdent: 'Уменьшить уровень / Сдвинуть влево (Shift+Tab)',
    indent: 'Увеличить уровень / Сдвинуть вправо (Tab)',
    bold: 'Жирный',
    italic: 'Курсив',
    underline: 'Подчеркнутый',
    superscript: 'Надстрочный (<sup>)',
    variable: 'Обрамить скобками или вставить [Переменная]',
    reference: 'Вставить ссылку на другой пункт договора [ref:...]',
    referenceHeader: 'Выберите пункт или подпункт:',
    referenceManual: 'Ввести вручную [ref:ID#номер]',
    sectionPrefix: 'п.',
    columnSeparator: 'Вставить разделитель колонок (===)',
    conditions: 'Условия и ветвление DSL',
    conditionsLabel: 'Условия',
    dslBuilder: 'Конструктор условий DSL',
    ifSimple: 'Простое условие',
    ifElse: 'С развилкой',
    elseSeparator: 'Разделитель ветки',
    endIf: 'Конец условия',
    undo: 'Отмена',
    redo: 'Повтор',
    placeholder: 'Укажите текст условия клаузы...',
  },
  en: {
    badge: 'ENG',
    clear: 'Удалить английскую версию',
    numberingOn: 'Numbering ON (click to disable)',
    numberingOff: 'Enable numbering (Word-like)',
    bullets: 'Bulleted list (•)',
    dashes: 'Dash list (-)',
    outdent: 'Decrease level / Outdent (Shift+Tab)',
    indent: 'Increase level / Indent (Tab)',
    bold: 'Bold',
    italic: 'Italic',
    underline: 'Underline',
    superscript: 'Superscript (<sup>)',
    variable: 'Wrap in brackets or insert [Variable]',
    reference: 'Insert cross-clause reference [ref:...]',
    referenceHeader: 'Select section or sub-clause:',
    referenceManual: 'Type manually [ref:ID#number]',
    sectionPrefix: 'Sec.',
    columnSeparator: 'Insert column separator (===)',
    conditions: 'Conditions and DSL branching',
    conditionsLabel: 'Conditions',
    dslBuilder: 'DSL Condition Builder',
    ifSimple: 'Simple condition',
    ifElse: 'With branch',
    elseSeparator: 'Branch separator',
    endIf: 'End of condition',
    undo: 'Undo',
    redo: 'Redo',
    placeholder: 'Clause body text in English...',
  },
} as const;

/** Grows a textarea to fit its content (min 100 px). */
export function adjustTextareaHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  const minH = 100;
  const targetH = Math.max(minH, el.scrollHeight);
  el.style.height = `${targetH}px`;
}

interface ClauseBodyEditorProps {
  lang: BodyLanguage;
  value: string;
  onChange: (value: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  /** True while this textarea has focus: the formatting toolbar is shown. */
  isActive: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onClear: () => void;
  actions: BodyEditorActions;
  textEditorMode: 'rich' | 'plain';
  numberingOn: boolean;
  /** Live preview without auto-numbering (number hidden, columns, separators). */
  unnumberedPreview: boolean;
  required: boolean;
  documentClauses: Clause[];
  currentClauseId?: string;
  containerClassName: string;
}

/** Body text editor of one language: formatting toolbar, plain or highlighted textarea. */
export const ClauseBodyEditor: React.FC<ClauseBodyEditorProps> = ({
  lang,
  value,
  onChange,
  textareaRef,
  isActive,
  onFocus,
  onBlur,
  onKeyDown,
  onClear,
  actions,
  textEditorMode,
  numberingOn,
  unnumberedPreview,
  required,
  documentClauses,
  currentClauseId,
  containerClassName,
}) => {
  const L = LABELS[lang];
  const clauseLabel = (cl: Clause) => (lang === 'en' ? cl.titleEn || cl.titleRu || cl.name : cl.titleRu || cl.name);

  const [isDslOpen, setIsDslOpen] = useState(false);
  const [isRefOpen, setIsRefOpen] = useState(false);
  const dslDropdownRef = useRef<HTMLDivElement>(null);
  const refDropdownRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  // Close the dropdowns on a click outside them
  useEffect(() => {
    const clickOutside = (e: MouseEvent) => {
      if (isDslOpen && dslDropdownRef.current && !dslDropdownRef.current.contains(e.target as Node)) {
        setIsDslOpen(false);
      }
      if (isRefOpen && refDropdownRef.current && !refDropdownRef.current.contains(e.target as Node)) {
        setIsRefOpen(false);
      }
    };
    window.document.addEventListener('mousedown', clickOutside);
    return () => window.document.removeEventListener('mousedown', clickOutside);
  }, [isDslOpen, isRefOpen]);

  // Keep the highlighted preview scrolled together with the textarea
  const syncScroll = () => {
    if (textareaRef.current && previewRef.current) {
      previewRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  return (
        <div className={containerClassName}>
          <div className="flex flex-col items-center space-y-1 pt-1">
            <span className="bg-[#dce8f5] text-[#555] text-[11px] font-bold px-2 py-0.5 rounded min-w-[30px] text-center">
              {L.badge}
            </span>
            <button
              type="button"
              onClick={onClear}
              className="text-slate-400 hover:text-rose-600 p-0.5"
              title={L.clear}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 relative">
            {/* Floating formatting toolbar — shown only while this textarea is focused */}
            {isActive && (
              <div className="absolute -top-11 left-0 right-0 z-30 bg-[#e2e8f0] border border-[#cbd5e1] rounded-md p-1 shadow-md flex items-center space-x-1 text-xs">
                <div className="border-r border-[#cbd5e1] pr-1.5 space-x-1 flex items-center">
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.toggleNumbering(); }}
                    className={`px-2 py-0.5 rounded font-bold flex items-center space-x-1 cursor-pointer transition-colors ${
                      numberingOn
                        ? 'bg-[#2a6db5] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-[#cbd5e1]'
                    }`}
                    title={numberingOn ? L.numberingOn : L.numberingOff}
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>1.</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.toggleLinePrefix('• '); }}
                    className="px-1.5 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded font-bold flex items-center cursor-pointer"
                    title={L.bullets}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.toggleLinePrefix('- '); }}
                    className="px-2 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded font-bold cursor-pointer"
                    title={L.dashes}
                  >
                    -
                  </button>
                  <div className="h-4 w-px bg-slate-300 mx-1" />
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.changeIndent('decrease'); }}
                    className="px-1.5 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded font-bold flex items-center cursor-pointer"
                    title={L.outdent}
                  >
                    <Outdent className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.changeIndent('increase'); }}
                    className="px-1.5 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded font-bold flex items-center cursor-pointer"
                    title={L.indent}
                  >
                    <Indent className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="border-r border-[#cbd5e1] pr-1.5 space-x-1">
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.format('<b>', '</b>'); }}
                    className="px-2 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded font-bold"
                    title={L.bold}
                  >
                    <b>B</b>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.format('<i>', '</i>'); }}
                    className="px-2 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded italic font-semibold"
                    title={L.italic}
                  >
                    <i>I</i>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.format('<u>', '</u>'); }}
                    className="px-2 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded underline"
                    title={L.underline}
                  >
                    <u>U</u>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.format('<sup>', '</sup>'); }}
                    className="px-1.5 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded font-semibold"
                    title={L.superscript}
                  >
                    x<sup>2</sup>
                  </button>
                </div>
                <div ref={refDropdownRef} className="border-r border-[#cbd5e1] pr-1.5 space-x-1 flex items-center relative">
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.format('[', ']'); }}
                    className="px-2 py-0.5 text-blue-700 hover:bg-[#cbd5e1] rounded font-mono font-bold bg-white/70"
                    title={L.variable}
                  >
                    [ _ ]
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (documentClauses && documentClauses.length > 0) {
                        setIsRefOpen(!isRefOpen);
                      } else {
                        actions.format('[ref:', ']');
                      }
                    }}
                    className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-bold flex items-center gap-0.5 border cursor-pointer transition-colors ${
                      isRefOpen
                        ? 'bg-blue-600 text-white border-blue-700'
                        : 'text-blue-800 bg-blue-50/80 hover:bg-blue-100 border-blue-200'
                    }`}
                    title={L.reference}
                  >
                    <Link2 className="w-3 h-3" />
                    <span>ref</span>
                    <ChevronDown className="w-2.5 h-2.5 ml-0.5" />
                  </button>

                  {isRefOpen && (
                    <div className="absolute left-0 top-full mt-1 z-50 min-w-[300px] max-h-72 overflow-y-auto bg-white border border-slate-200/80 rounded-md shadow-xl py-1 flex flex-col text-left font-sans text-slate-800">
                      <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 flex items-center justify-between">
                        <span>{L.referenceHeader}</span>
                      </div>
                      {documentClauses.filter(c => c.id !== currentClauseId).map((cl, idx) => {
                        const fullIndex = documentClauses.findIndex(c => c.id === cl.id);
                        const num = fullIndex !== -1 ? getHierarchicalNumber(documentClauses, fullIndex) : '';
                        const label = (num ? `${L.sectionPrefix} ${num} ` : '') + clauseLabel(cl);
                        const isTitleVis = isClauseTitleVisible(cl, true);
                        const subItems = extractClauseSubItems(cl, num, isTitleVis);
                        return (
                          <div key={cl.id || idx} className="border-b border-slate-50 last:border-0">
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                actions.format(`[ref:${cl.id}]`, '');
                                setIsRefOpen(false);
                              }}
                              className="px-3 py-1.5 text-left text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-900 flex items-center justify-between w-full transition-colors group"
                            >
                              <span className="truncate max-w-[180px]" title={label}>{label}</span>
                              <span className="text-[10px] text-blue-600 font-mono ml-2 shrink-0 bg-blue-50/80 group-hover:bg-blue-100 px-1 rounded">
                                [ref:{cl.id}]
                              </span>
                            </button>
                            {subItems.length > 0 && (
                              <div className="pl-3 pr-2 pb-1 space-y-0.5 bg-slate-50/60">
                                {subItems.map((sub, sIdx) => (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      actions.format(`[ref:${sub.id}]`, '');
                                      setIsRefOpen(false);
                                    }}
                                    className="px-2 py-1 text-left text-[11px] text-slate-600 hover:bg-blue-100/70 hover:text-blue-900 flex items-center justify-between w-full rounded transition-colors group/sub"
                                  >
                                    <span className="truncate max-w-[175px]" title={sub.previewText}>
                                      ↳ <strong className="font-medium text-slate-700">{L.sectionPrefix} {sub.number}</strong> <span className="text-slate-500">{sub.previewText}</span>
                                    </span>
                                    <span className="text-[9px] text-blue-500 font-mono ml-1 shrink-0 group-hover/sub:text-blue-700">
                                      #{sub.anchor}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <div className="h-px bg-slate-100 my-1" />
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          actions.format('[ref:', ']');
                          setIsRefOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs text-slate-500 hover:bg-slate-50 flex items-center justify-between w-full transition-colors italic"
                      >
                        <span>{L.referenceManual}</span>
                      </button>
                    </div>
                  )}
                </div>
                <div className="border-r border-[#cbd5e1] pr-1.5 space-x-1 flex items-center">
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); actions.insertColumnSeparator(); }}
                    className="px-1.5 py-0.5 text-indigo-700 hover:bg-[#cbd5e1] rounded font-mono text-[11px] font-bold flex items-center gap-0.5"
                    title={L.columnSeparator}
                  >
                    <Split className="w-3 h-3" />
                    <span>===</span>
                  </button>
                </div>
                <div ref={dslDropdownRef} className="border-r border-[#cbd5e1] pr-1.5 flex items-center relative">
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsDslOpen(!isDslOpen);
                    }}
                    className={`px-1.5 py-0.5 rounded font-bold text-[11px] flex items-center space-x-1 border shadow-2xs transition-all cursor-pointer ${
                      isDslOpen
                        ? 'bg-purple-700 text-white border-purple-800 shadow-inner'
                        : 'text-purple-900 bg-purple-100 hover:bg-purple-200 border-purple-300'
                    }`}
                    title={L.conditions}
                  >
                    <GitBranch className={`w-3.5 h-3.5 ${isDslOpen ? 'text-white' : 'text-purple-700'}`} />
                    <span>{L.conditionsLabel}</span>
                    <ChevronDown className={`w-3 h-3 ml-0.5 ${isDslOpen ? 'text-white' : 'text-purple-700'}`} />
                  </button>

                  {isDslOpen && (
                    <div className="absolute left-0 top-full mt-1 z-50 min-w-[210px] bg-white border border-slate-200/80 rounded-md shadow-xl py-1 flex flex-col text-left font-sans text-slate-800">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          actions.openDslBuilder();
                          setIsDslOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs text-purple-900 hover:bg-purple-50 flex items-center space-x-2 w-full transition-colors font-semibold"
                      >
                        <GitBranch className="w-3.5 h-3.5 text-purple-700" />
                        <span>{L.dslBuilder}</span>
                      </button>
                      <div className="h-px bg-slate-100 my-1" />
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          actions.format('{IF}', '');
                          setIsDslOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between w-full transition-colors"
                      >
                        <span className="font-mono text-purple-800 font-bold">{'{IF}'}</span>
                        <span className="text-[10px] text-slate-400 font-sans">{L.ifSimple}</span>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          actions.format('{IF_ELSE}', '');
                          setIsDslOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between w-full transition-colors"
                      >
                        <span className="font-mono text-indigo-800 font-bold">{'{IF_ELSE}'}</span>
                        <span className="text-[10px] text-slate-400 font-sans">{L.ifElse}</span>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          actions.format('{ELSE}', '');
                          setIsDslOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between w-full transition-colors"
                      >
                        <span className="font-mono text-amber-800 font-bold">{'{ELSE}'}</span>
                        <span className="text-[10px] text-slate-400 font-sans">{L.elseSeparator}</span>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          actions.format('{ENDIF}', '');
                          setIsDslOpen(false);
                        }}
                        className="px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between w-full transition-colors"
                      >
                        <span className="font-mono text-purple-800 font-bold">{'{ENDIF}'}</span>
                        <span className="text-[10px] text-slate-400 font-sans">{L.endIf}</span>
                      </button>
                    </div>
                  )}
                </div>
                <div className="space-x-1">
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); document.execCommand('undo'); }}
                    className="px-2 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded"
                    title={L.undo}
                  >
                    ↶
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); document.execCommand('redo'); }}
                    className="px-2 py-0.5 text-slate-700 hover:bg-[#cbd5e1] rounded"
                    title={L.redo}
                  >
                    ↷
                  </button>
                </div>
              </div>
            )}

            {/* Plain textarea, or a textarea over the highlighted live preview */}
            {textEditorMode === 'plain' ? (
              <textarea
                ref={textareaRef}
                required={required}
                value={value}
                onFocus={onFocus}
                onBlur={onBlur}
                onKeyDown={onKeyDown}
                onChange={(e) => {
                  onChange(e.target.value);
                  adjustTextareaHeight(e.target);
                }}
                rows={6}
                className="w-full p-3 border border-slate-300 rounded-lg bg-[#fafafa] focus:bg-white text-sm text-slate-800 font-mono resize-y min-h-[140px] focus:outline-none focus:border-[#2a6db5] focus:ring-1 focus:ring-[#2a6db5] leading-relaxed shadow-inner"
                placeholder={L.placeholder}
              />
            ) : (
              <div className="editor-wrapper">
                <div
                  ref={previewRef}
                  className={`live-preview ${unnumberedPreview ? 'no-numbering' : ''}`}
                >
                  <LivePreview text={value} />
                </div>

                <textarea
                  ref={textareaRef}
                  required={required}
                  value={value}
                  onFocus={onFocus}
                  onBlur={onBlur}
                  onScroll={syncScroll}
                  onKeyDown={onKeyDown}
                  onChange={(e) => {
                    onChange(e.target.value);
                    adjustTextareaHeight(e.target);
                  }}
                  className={`textarea-body ${unnumberedPreview ? 'no-numbering' : ''}`}
                  placeholder={L.placeholder}
                />
              </div>
            )}
          </div>
        </div>
  );
};
