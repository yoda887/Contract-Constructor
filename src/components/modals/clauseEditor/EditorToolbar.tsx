import React, { useRef, useState } from 'react';
import {
  Braces, ChevronDown, Columns2, GitBranch, Highlighter, Indent, Link2, List, Outdent, Redo2, Undo2,
} from 'lucide-react';
import { Clause } from '../../../types';
import { extractClauseSubItems, getHierarchicalNumber, isClauseTitleVisible } from '../../../utils/numbering';
import { useClickOutside } from '../../../hooks/ui/useClickOutside';
import { useEscapeKey } from '../../../hooks/ui/useEscapeKey';

/** Дії панелі форматування; діють на виділений текст у полі, де був курсор. */
export interface BodyEditorActions {
  toggleLinePrefix: (prefix: '• ' | '- ') => void;
  changeIndent: (direction: 'increase' | 'decrease') => void;
  format: (startTag: string, endTag: string) => void;
  insertColumnSeparator: () => void;
  setColumns: (columns: 1 | 2 | 3) => void;
  undo: () => void;
  redo: () => void;
  openDslBuilder: () => void;
}

// Курсор і виділення в тексті не повинні зникати від натискання на панель
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

const ToolButton: React.FC<{ title: string; onClick: () => void; className?: string; children: React.ReactNode }> = ({
  title, onClick, className = '', children,
}) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onMouseDown={keepFocus}
    onClick={onClick}
    className={`h-8 min-w-8 px-1.5 rounded-md flex items-center justify-center text-[13px] text-slate-600 hover:bg-[#EEF4FF] hover:text-[#1D4ED8] transition-colors cursor-pointer ${className}`}
  >
    {children}
  </button>
);

const labelledBtn =
  'h-8 px-2 rounded-md flex items-center gap-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap';

const ToolMenu: React.FC<{
  label: string;
  title: string;
  icon: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
}> = ({ label, title, icon, children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setIsOpen(false);
  useClickOutside(ref, close, isOpen);
  useEscapeKey(close, isOpen);

  return (
    <div ref={ref} className="sm:relative">
      <button
        type="button"
        title={title}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onMouseDown={keepFocus}
        onClick={() => setIsOpen((v) => !v)}
        className={`${labelledBtn} ${isOpen ? 'bg-[#EEF4FF] text-[#1D4ED8]' : 'text-slate-700 hover:bg-[#EEF4FF] hover:text-[#1D4ED8]'}`}
      >
        {icon}
        <span>{label}</span>
        <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:block" />
      </button>
      {isOpen && (
        <div
          role="menu"
          className="absolute top-full mt-1 left-1 right-1 sm:left-0 sm:right-auto sm:w-[310px] max-h-72 overflow-y-auto z-30 p-1 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.14)]"
        >
          {children(close)}
        </div>
      )}
    </div>
  );
};

const MenuItem: React.FC<{ onClick: () => void; hint?: string; className?: string; children: React.ReactNode }> = ({
  onClick, hint, className = '', children,
}) => (
  <button
    type="button"
    role="menuitem"
    onMouseDown={keepFocus}
    onClick={onClick}
    className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[12.5px] text-[#111827] hover:bg-[#EEF4FF] hover:text-[#1D4ED8] transition-colors cursor-pointer ${className}`}
  >
    <span className="block truncate">{children}</span>
    {hint && <span className="block text-[11.5px] text-slate-500 truncate">{hint}</span>}
  </button>
);

const Divider = () => <span className="w-px h-5 bg-[#E6EAF0] mx-1 hidden sm:block" />;

interface EditorToolbarProps {
  actions: BodyEditorActions;
  highlight: boolean;
  onHighlightChange: (highlight: boolean) => void;
  documentClauses: Clause[];
  currentClauseId?: string;
}

/** Постійна панель форматування тексту пункту, спільна для обох мов. */
export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  actions, highlight, onHighlightChange, documentClauses, currentClauseId,
}) => {
  const referenceTargets = documentClauses.filter((c) => c.id !== currentClauseId);

  return (
    <div
      role="toolbar"
      aria-label="Форматування тексту"
      className="relative flex flex-wrap items-center gap-0.5 p-1 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_2px_8px_rgba(15,23,42,0.05)]"
    >
      <ToolButton title="Жирний" onClick={() => actions.format('<b>', '</b>')} className="font-bold">B</ToolButton>
      <ToolButton title="Курсив" onClick={() => actions.format('<i>', '</i>')} className="italic font-semibold">I</ToolButton>
      <ToolButton title="Підкреслений" onClick={() => actions.format('<u>', '</u>')} className="underline">U</ToolButton>
      <ToolButton title="Надрядковий" onClick={() => actions.format('<sup>', '</sup>')}><span>x<sup>2</sup></span></ToolButton>
      <Divider />
      <ToolButton title="Маркований список (•)" onClick={() => actions.toggleLinePrefix('• ')}><List className="w-4 h-4" /></ToolButton>
      <ToolButton title="Список із дефісом (-)" onClick={() => actions.toggleLinePrefix('- ')}>–</ToolButton>
      <ToolButton title="Зменшити рівень (Shift+Tab)" onClick={() => actions.changeIndent('decrease')}><Outdent className="w-4 h-4" /></ToolButton>
      <ToolButton title="Збільшити рівень (Tab)" onClick={() => actions.changeIndent('increase')}><Indent className="w-4 h-4" /></ToolButton>
      <Divider />

      <button
        type="button"
        title="Зробити виділений текст полем або вставити нове [Поле]"
        onMouseDown={keepFocus}
        onClick={() => actions.format('[', ']')}
        className={`${labelledBtn} text-[#1D4ED8] bg-[#EEF4FF] hover:bg-[#DBEAFE]`}
      >
        <Braces className="w-3.5 h-3.5" />
        <span>Поле</span>
      </button>

      {referenceTargets.length > 0 ? (
        <ToolMenu label="Посилання" title="Вставити посилання на інший пункт договору" icon={<Link2 className="w-3.5 h-3.5 hidden sm:block" />}>
          {(close) => referenceTargets.map((target) => {
            const number = getHierarchicalNumber(documentClauses, documentClauses.indexOf(target));
            const insert = (ref: string) => { actions.format(`[ref:${ref}]`, ''); close(); };
            return (
              <div key={target.id}>
                <MenuItem onClick={() => insert(target.id)} className="font-medium">
                  {number ? `п. ${number} ` : ''}{target.titleRu || target.name}
                </MenuItem>
                {extractClauseSubItems(target, number, isClauseTitleVisible(target, true)).map((sub) => (
                  <MenuItem key={sub.id} onClick={() => insert(`${target.id}#${sub.anchor}`)} className="pl-6 text-slate-600">
                    {sub.number} {sub.previewText}
                  </MenuItem>
                ))}
              </div>
            );
          })}
        </ToolMenu>
      ) : (
        <button
          type="button"
          title="Вставити посилання на пункт договору [ref:…]"
          onMouseDown={keepFocus}
          onClick={() => actions.format('[ref:', ']')}
          className={`${labelledBtn} text-slate-700 hover:bg-[#EEF4FF] hover:text-[#1D4ED8]`}
        >
          <Link2 className="w-3.5 h-3.5 hidden sm:block" />
          <span>Посилання</span>
        </button>
      )}

      <ToolMenu label="Умова" title="Текст, який з'являється лише за умови" icon={<GitBranch className="w-3.5 h-3.5 hidden sm:block" />}>
        {(close) => {
          const item = (run: () => void) => () => { run(); close(); };
          return (
            <>
              <MenuItem onClick={item(actions.openDslBuilder)} hint="Вибрати поле, порівняння і текст" className="font-semibold">Конструктор умов</MenuItem>
              <MenuItem onClick={item(() => actions.format('{IF}', ''))} hint="Показати текст, якщо умова виконана">Проста умова</MenuItem>
              <MenuItem onClick={item(() => actions.format('{IF_ELSE}', ''))} hint="Один текст або інший">Умова з альтернативою</MenuItem>
              <MenuItem onClick={item(() => actions.format('{ELSE}', ''))} hint="Початок альтернативного тексту">{'Вставити {ELSE}'}</MenuItem>
              <MenuItem onClick={item(() => actions.format('{ENDIF}', ''))} hint="Кінець умови">{'Вставити {ENDIF}'}</MenuItem>
            </>
          );
        }}
      </ToolMenu>

      <ToolMenu label="Колонки" title="Реквізити та підписи у 2–3 колонки" icon={<Columns2 className="w-3.5 h-3.5 hidden sm:block" />}>
        {(close) => {
          const item = (run: () => void) => () => { run(); close(); };
          return (
            <>
              <MenuItem onClick={item(() => actions.setColumns(1))} hint="Звичайний текст">1 колонка</MenuItem>
              <MenuItem onClick={item(() => actions.setColumns(2))} hint="Реквізити та підписи 2 сторін">2 колонки</MenuItem>
              <MenuItem onClick={item(() => actions.setColumns(3))} hint="Реквізити та підписи 3 сторін">3 колонки</MenuItem>
              <MenuItem onClick={item(actions.insertColumnSeparator)} hint="Текст після курсора піде в наступну колонку">{'Розділити тут (===)'}</MenuItem>
            </>
          );
        }}
      </ToolMenu>

      <div className="flex items-center gap-0.5 sm:ml-auto">
        <button
          type="button"
          aria-pressed={highlight}
          aria-label="Підсвітка"
          title={highlight ? 'Показати чистий текст без підсвітки' : 'Підсвітити поля, умови та номери'}
          onMouseDown={keepFocus}
          onClick={() => onHighlightChange(!highlight)}
          className={`${labelledBtn} ${highlight ? 'text-[#1D4ED8] bg-[#EEF4FF]' : 'text-slate-500 hover:bg-[#F7F9FC]'}`}
        >
          <Highlighter className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Підсвітка</span>
        </button>
        <ToolButton title="Скасувати (Ctrl+Z)" onClick={actions.undo}><Undo2 className="w-4 h-4" /></ToolButton>
        <ToolButton title="Повторити (Ctrl+Y)" onClick={actions.redo}><Redo2 className="w-4 h-4" /></ToolButton>
      </div>
    </div>
  );
};
