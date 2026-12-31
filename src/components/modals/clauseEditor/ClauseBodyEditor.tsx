import React, { useRef, useState } from 'react';
import { Trash2, GitBranch, ListOrdered, List, Indent, Outdent, ChevronDown, Split, Link2, Undo2, Redo2 } from 'lucide-react';
import { Clause } from '../../../types';
import { getHierarchicalNumber, extractClauseSubItems, isClauseTitleVisible } from '../../../utils/numbering';
import { LivePreview } from './LivePreview';
import { useClickOutside } from '../../../hooks/ui/useClickOutside';

export type BodyLanguage = 'ru' | 'en';

/** Дії панелі форматування; діють на виділений текст у цьому полі. */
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
    clear: 'Очистити текст',
    numberingOn: 'Нумерацію увімкнено (натисніть, щоб вимкнути)',
    numberingOff: 'Увімкнути нумерацію (як у Word)',
    bullets: 'Маркований список (•)',
    dashes: 'Список із дефісом (-)',
    outdent: 'Зменшити рівень / Зсунути вліво (Shift+Tab)',
    indent: 'Збільшити рівень / Зсунути вправо (Tab)',
    bold: 'Жирний',
    italic: 'Курсив',
    underline: 'Підкреслений',
    superscript: 'Надрядковий (<sup>)',
    variable: 'Обрамити дужками або вставити [Змінна]',
    reference: 'Вставити посилання на інший пункт договору [ref:...]',
    referenceHeader: 'Оберіть пункт або підпункт:',
    referenceManual: 'Ввести вручну [ref:ID#номер]',
    sectionPrefix: 'п.',
    columnSeparator: 'Вставити роздільник колонок (===)',
    conditions: 'Умови та розгалуження DSL',
    conditionsLabel: 'Умови',
    dslBuilder: 'Конструктор умов DSL',
    ifSimple: 'Проста умова',
    ifElse: 'З розгалуженням',
    elseSeparator: 'Роздільник гілки',
    endIf: 'Кінець умови',
    undo: 'Скасувати',
    redo: 'Повторити',
    placeholder: 'Введіть текст умови пункту...',
  },
  en: {
    badge: 'EN',
    clear: 'Видалити англійську версію',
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

/** Автоматично підганяє висоту textarea під вміст (мін. 116 px). */
export function adjustTextareaHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  const minH = 116;
  const targetH = Math.max(minH, el.scrollHeight);
  el.style.height = `${targetH}px`;
}

interface ClauseBodyEditorProps {
  lang: BodyLanguage;
  value: string;
  onChange: (value: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  /** Показує панель форматування, поки поле у фокусі. */
  isActive: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onClear: () => void;
  actions: BodyEditorActions;
  textEditorMode: 'rich' | 'plain';
  numberingOn: boolean;
  /** Прев'ю без автонумерації (прихований номер, колонки, роздільники). */
  unnumberedPreview: boolean;
  required: boolean;
  documentClauses: Clause[];
  currentClauseId?: string;
  containerClassName: string;
}

/** Редактор тексту пункту однією мовою: сучасна панель форматування та чистий / підсвічений текст. */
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

  useClickOutside(dslDropdownRef, () => setIsDslOpen(false), isDslOpen);
  useClickOutside(refDropdownRef, () => setIsRefOpen(false), isRefOpen);

  const syncScroll = () => {
    if (textareaRef.current && previewRef.current) {
      previewRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const toolBtn =
    'h-7 px-1.5 min-w-[26px] text-slate-600 hover:bg-[#F7F9FC] hover:text-[#111827] rounded-md flex items-center justify-center transition-colors cursor-pointer';

  return (
    <div className={containerClassName}>
      <div className="flex flex-col items-center gap-1.5 pt-1 shrink-0 w-9">
        <span className="bg-[#EEF4FF] border border-[#BFDBFE] text-[#1D4ED8] text-[10.5px] font-bold px-1.5 py-0.5 rounded-md w-full text-center">
          {L.badge}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded-md transition-colors cursor-pointer"
          title={L.clear}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 min-w-0 relative">
        {/* Чиста біла панель форматування — з'являється, коли поле у фокусі */}
        {isActive && (
          <div className="mb-1.5 bg-white border border-[#E6EAF0] rounded-xl p-1 shadow-[0_6px_18px_rgba(15,23,42,0.06)] flex flex-wrap items-center gap-0.5 text-[12px] z-30 relative">
            <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[#E6EAF0]">
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.toggleNumbering(); }}
                className={`h-7 px-2 rounded-md font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  numberingOn
                    ? 'bg-[#EEF4FF] text-[#1D4ED8] border border-[#BFDBFE]'
                    : 'text-slate-600 hover:bg-[#F7F9FC] hover:text-[#111827]'
                }`}
                title={numberingOn ? L.numberingOn : L.numberingOff}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span>1.</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.toggleLinePrefix('• '); }}
                className={toolBtn}
                title={L.bullets}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.toggleLinePrefix('- '); }}
                className={`${toolBtn} font-bold`}
                title={L.dashes}
              >
                -
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.changeIndent('decrease'); }}
                className={toolBtn}
                title={L.outdent}
              >
                <Outdent className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.changeIndent('increase'); }}
                className={toolBtn}
                title={L.indent}
              >
                <Indent className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[#E6EAF0]">
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.format('<b>', '</b>'); }}
                className={`${toolBtn} font-bold`}
                title={L.bold}
              >
                B
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.format('<i>', '</i>'); }}
                className={`${toolBtn} italic font-semibold`}
                title={L.italic}
              >
                I
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.format('<u>', '</u>'); }}
                className={`${toolBtn} underline`}
                title={L.underline}
              >
                U
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.format('<sup>', '</sup>'); }}
                className={`${toolBtn} text-[11px] font-semibold`}
                title={L.superscript}
              >
                x<sup>2</sup>
              </button>
            </div>

            <div ref={refDropdownRef} className="flex items-center gap-1 pr-1.5 mr-1 border-r border-[#E6EAF0] relative">
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.format('[', ']'); }}
                className="h-7 px-2 text-[#1D4ED8] bg-[#EEF4FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-md font-mono text-[11.5px] font-semibold cursor-pointer transition-colors"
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
                className={`h-7 px-2 rounded-md font-mono text-[11px] font-semibold flex items-center gap-1 border cursor-pointer transition-colors ${
                  isRefOpen
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'text-[#1D4ED8] bg-white hover:bg-[#EEF4FF] border-[#E6EAF0]'
                }`}
                title={L.reference}
              >
                <Link2 className="w-3 h-3" />
                <span>ref</span>
                <ChevronDown className="w-2.5 h-2.5" />
              </button>

              {isRefOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-50 min-w-[300px] max-h-72 overflow-y-auto bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] py-1.5 flex flex-col text-left font-ui-sans text-[#111827]">
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-[#E6EAF0]">
                    {L.referenceHeader}
                  </div>
                  {documentClauses.filter((c) => c.id !== currentClauseId).map((cl, idx) => {
                    const fullIndex = documentClauses.findIndex((c) => c.id === cl.id);
                    const num = fullIndex !== -1 ? getHierarchicalNumber(documentClauses, fullIndex) : '';
                    const label = (num ? `${L.sectionPrefix} ${num} ` : '') + clauseLabel(cl);
                    const isTitleVis = isClauseTitleVisible(cl, true);
                    const subItems = extractClauseSubItems(cl, num, isTitleVis);
                    return (
                      <div key={cl.id || idx} className="border-b border-[#F1F5F9] last:border-0">
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            actions.format(`[ref:${cl.id}]`, '');
                            setIsRefOpen(false);
                          }}
                          className="px-3 py-1.5 text-left text-[12px] font-medium text-[#111827] hover:bg-[#EEF4FF] hover:text-[#1D4ED8] flex items-center justify-between w-full transition-colors cursor-pointer"
                        >
                          <span className="truncate max-w-[180px]" title={label}>{label}</span>
                          <span className="text-[10.5px] text-[#2563EB] font-mono ml-2 shrink-0 bg-[#EEF4FF] px-1.5 py-0.5 rounded">
                            [ref:{cl.id}]
                          </span>
                        </button>
                        {subItems.length > 0 && (
                          <div className="bg-[#F7F9FC] pl-4 pr-2 py-1 space-y-0.5">
                            {subItems.map((sub, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  actions.format(`[ref:${cl.id}#${sub.anchor}]`, '');
                                  setIsRefOpen(false);
                                }}
                                className="px-2 py-1 text-left text-[11px] text-slate-600 hover:bg-[#EEF4FF] hover:text-[#1D4ED8] rounded-md flex items-center justify-between w-full transition-colors cursor-pointer"
                                title={sub.previewText}
                              >
                                <span className="truncate max-w-[170px]">
                                  <strong className="font-mono text-[#1D4ED8]">{sub.number}</strong> {sub.previewText}
                                </span>
                                <span className="text-[9.5px] text-[#2563EB] font-mono ml-1 shrink-0">
                                  #{sub.anchor}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div className="border-t border-[#E6EAF0] mt-1 pt-1">
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        actions.format('[ref:', ']');
                        setIsRefOpen(false);
                      }}
                      className="px-3 py-1.5 text-left text-[11.5px] text-slate-500 hover:bg-[#F7F9FC] flex items-center gap-1.5 w-full cursor-pointer"
                    >
                      <span>{L.referenceManual}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center pr-1.5 mr-1 border-r border-[#E6EAF0]">
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); actions.insertColumnSeparator(); }}
                className="h-7 px-2 text-[#1D4ED8] hover:bg-[#EEF4FF] rounded-md font-mono text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                title={L.columnSeparator}
              >
                <Split className="w-3 h-3" />
                <span>===</span>
              </button>
            </div>

            <div ref={dslDropdownRef} className="flex items-center pr-1.5 mr-1 border-r border-[#E6EAF0] relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsDslOpen(!isDslOpen);
                }}
                className={`h-7 px-2 rounded-md font-semibold text-[11.5px] flex items-center gap-1 border transition-colors cursor-pointer ${
                  isDslOpen
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'text-[#1D4ED8] bg-[#EEF4FF] hover:bg-[#DBEAFE] border-[#BFDBFE]'
                }`}
                title={L.conditions}
              >
                <GitBranch className={`w-3.5 h-3.5 ${isDslOpen ? 'text-white' : 'text-[#2563EB]'}`} />
                <span>{L.conditionsLabel}</span>
                <ChevronDown className={`w-3 h-3 ${isDslOpen ? 'text-white' : 'text-[#2563EB]'}`} />
              </button>

              {isDslOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-50 min-w-[228px] bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] py-1.5 flex flex-col text-left font-ui-sans text-[#111827]">
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      actions.openDslBuilder();
                      setIsDslOpen(false);
                    }}
                    className="px-3 py-1.5 text-left text-[12px] text-[#1D4ED8] hover:bg-[#EEF4FF] flex items-center gap-2 w-full transition-colors font-semibold cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>{L.dslBuilder}</span>
                  </button>
                  <div className="h-px bg-[#E6EAF0] my-1" />
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      actions.format('{IF}', '');
                      setIsDslOpen(false);
                    }}
                    className="px-3 py-1.5 text-left text-[12px] text-slate-700 hover:bg-[#F7F9FC] flex items-center justify-between w-full transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[#1D4ED8] font-semibold">{'{IF}'}</span>
                    <span className="text-[11px] text-slate-400">{L.ifSimple}</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      actions.format('{IF_ELSE}', '');
                      setIsDslOpen(false);
                    }}
                    className="px-3 py-1.5 text-left text-[12px] text-slate-700 hover:bg-[#F7F9FC] flex items-center justify-between w-full transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[#2563EB] font-semibold">{'{IF_ELSE}'}</span>
                    <span className="text-[11px] text-slate-400">{L.ifElse}</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      actions.format('{ELSE}', '');
                      setIsDslOpen(false);
                    }}
                    className="px-3 py-1.5 text-left text-[12px] text-slate-700 hover:bg-[#F7F9FC] flex items-center justify-between w-full transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-amber-700 font-semibold">{'{ELSE}'}</span>
                    <span className="text-[11px] text-slate-400">{L.elseSeparator}</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      actions.format('{ENDIF}', '');
                      setIsDslOpen(false);
                    }}
                    className="px-3 py-1.5 text-left text-[12px] text-slate-700 hover:bg-[#F7F9FC] flex items-center justify-between w-full transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[#1D4ED8] font-semibold">{'{ENDIF}'}</span>
                    <span className="text-[11px] text-slate-400">{L.endIf}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-0.5 ml-auto">
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); document.execCommand('undo'); }}
                className={toolBtn}
                title={L.undo}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); document.execCommand('redo'); }}
                className={toolBtn}
                title={L.redo}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {textEditorMode === 'rich' ? (
          <div className="editor-wrapper relative w-full">
            <div ref={previewRef} className={`live-preview ${unnumberedPreview ? 'no-numbering' : ''}`}>
              <LivePreview text={value} />
            </div>
            <textarea
              ref={textareaRef}
              required={required}
              rows={4}
              value={value}
              onFocus={onFocus}
              onBlur={onBlur}
              onScroll={syncScroll}
              onChange={(e) => {
                onChange(e.target.value);
                adjustTextareaHeight(e.target);
                syncScroll();
              }}
              onKeyDown={onKeyDown}
              className={`textarea-body ${unnumberedPreview ? 'no-numbering' : ''}`}
              placeholder={L.placeholder}
            />
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            required={required}
            rows={5}
            value={value}
            onFocus={onFocus}
            onBlur={onBlur}
            onChange={(e) => {
              onChange(e.target.value);
              adjustTextareaHeight(e.target);
            }}
            onKeyDown={onKeyDown}
            className="w-full min-h-[120px] p-3.5 bg-white border border-[#E6EAF0] rounded-xl text-[13.5px] font-ui-sans text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 resize-y leading-[1.6] transition-colors"
            placeholder={L.placeholder}
          />
        )}
      </div>
    </div>
  );
};
