import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine, Plus, Star, ChevronUp, ChevronDown, Pencil } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Clause } from '../../types';
import { ClauseBodyView } from './ClauseBodyView';

interface ClauseCardProps {
  clause: Clause;
  inDocument: boolean;
  selectedClause?: Clause | null;
  selectedClauseNumber?: number | null;
  hasClauses?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleAdd: (clause: Clause, position?: 'above' | 'below' | 'start' | 'end', relativeToClauseId?: string) => void;
  onEdit: (clause: Clause) => void;
  onDelete: (clauseId: string) => void;
  /** Путь папки "A » B » C" (как в карточке Word) */
  folderPath?: string;
  /** Подсветка найденного */
  highlight?: RegExp | null;
  /** Язык текста: 'ru' — основной (в Word «Українська»), 'en' — English */
  lang?: 'ru' | 'en';
  /** Показать весь текст без сворачивания */
  expanded?: boolean;
}

function hl(text: string, re: RegExp | null | undefined): React.ReactNode {
  if (!re || !text) return text;
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  re.lastIndex = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.substring(last, m.index));
    out.push(<span key={m.index} className="cb-hit">{m[0]}</span>);
    last = m.index + m[0].length;
    if (!m[0].length) re.lastIndex++;
  }
  if (last < text.length) out.push(text.substring(last));
  return out;
}

/**
 * Карточка пункта — как в библиотеке Word-надстройки (template.html):
 * сиреневая шапка с названием и меню «...», путь папки, описание в рамке,
 * заголовок и текст пункта, справа — кнопка редактирования; «+» слева сверху — вставить.
 */
export const ClauseCard: React.FC<ClauseCardProps> = ({
  clause,
  inDocument,
  selectedClause,
  selectedClauseNumber,
  hasClauses,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onToggleAdd,
  onEdit,
  onDelete,
  folderPath,
  highlight,
  lang = 'ru',
  expanded = false,
}) => {
  const [showPopover, setShowPopover] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [open, setOpen] = useState(expanded);
  const [tall, setTall] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(expanded), [expanded]);

  useEffect(() => {
    if (!showPopover && !showMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) setShowPopover(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowMenu(false);
    };
    window.document.addEventListener('mousedown', handleClickOutside);
    return () => window.document.removeEventListener('mousedown', handleClickOutside);
  }, [showPopover, showMenu]);

  // Длинный текст сворачивается, как в Word («Показать полностью ▾»)
  useEffect(() => {
    if (bodyRef.current) setTall(bodyRef.current.scrollHeight > 190);
  }, [clause.contentRu, clause.contentEn, lang]);

  const noEn = lang === 'en' && !clause.titleEn && !clause.contentEn;
  const useEn = lang === 'en' && !noEn;
  const title = (useEn ? clause.titleEn : clause.titleRu) || '';
  const body = (useEn ? clause.contentEn : clause.contentRu) || (useEn ? '' : clause.contentUk || '');
  const desc = String(clause.description || '').trim();
  const attrs = clause.attributes ? Object.entries(clause.attributes).filter(([, v]) => v !== '' && v !== undefined) : [];

  const insert = () => {
    if (hasClauses || selectedClause) setShowPopover(!showPopover);
    else onToggleAdd(clause, 'end');
  };

  return (
    <div
      className={`cb-card-wrap${inDocument ? ' in-doc' : ''}`}
      id={`clause-${clause.id}`}
      data-favorite={clause.isFavorite ? '1' : '0'}
    >
      <div className="cb-add-anchor" ref={popoverRef}>
        <button
          type="button"
          aria-label="Вставить в договор"
          title="Вставить в договор"
          className="cb-add-button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            insert();
          }}
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>
        {/* Popover choice menu when document has clauses */}
        <AnimatePresence>
          {showPopover && (hasClauses || selectedClause) && (
            <motion.div
              key="clause-popover"
              initial={{ opacity: 0, scale: 0.95, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -4 }}
              transition={{ duration: 0.12 }}
              className="absolute top-4 left-0 z-50 w-56 bg-white rounded-xl shadow-2xl border border-slate-200 p-1.5 text-xs text-slate-800 font-sans"
              onClick={(e) => e.stopPropagation()}
            >
              {selectedClause ? (
                <>
                  <div className="px-2 py-1 bg-blue-50/80 rounded-lg border border-blue-100 mb-1">
                    <div className="text-[10px] font-bold text-blue-900 truncate">
                      {selectedClauseNumber ? `Выделен пункт № ${selectedClauseNumber}` : 'Выделен пункт'}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPopover(false);
                      onToggleAdd(clause, 'above', selectedClause.id);
                    }}
                    className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-700 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Выше пункта № {selectedClauseNumber || ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPopover(false);
                      onToggleAdd(clause, 'below', selectedClause.id);
                    }}
                    className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-700 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Ниже пункта № {selectedClauseNumber || ''}</span>
                  </button>

                  <div className="h-px bg-slate-100 my-1" />
                </>
              ) : (
                <div className="px-2 py-1 bg-slate-50 rounded-lg border border-slate-200 mb-1">
                  <div className="text-[10px] font-bold text-slate-600 truncate">
                    Выберите позицию в договоре
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPopover(false);
                  onToggleAdd(clause, 'start');
                }}
                className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
              >
                <ArrowUpToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>В начало договора</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPopover(false);
                  onToggleAdd(clause, 'end');
                }}
                className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 flex items-center space-x-2 font-medium cursor-pointer transition-colors text-xs"
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>В конец договора</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="cb-card">
        <div className="cb-card-head" onDoubleClick={insert} title="Двойной щелчок — вставить в договор">
          {clause.isFavorite && <Star className="cb-fav" />}
          <span className="cb-card-name">{hl(clause.name || clause.titleRu || `Пункт #${clause.id}`, highlight)}</span>
          {typeof clause.rev === 'number' && clause.rev > 0 && (
            <span className="cb-rev" title={clause.updatedBy ? `Изменил: ${clause.updatedBy}` : undefined}>v{clause.rev}</span>
          )}
          <div className="cb-head-right" ref={menuRef}>
            {(onMoveUp || onMoveDown) && (
              <>
                <button type="button" className="cb-icon-btn" disabled={!canMoveUp} title="Переместить выше в папке"
                  onClick={(e) => { e.stopPropagation(); onMoveUp?.(); }}>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" className="cb-icon-btn" disabled={!canMoveDown} title="Переместить ниже в папке"
                  onClick={(e) => { e.stopPropagation(); onMoveDown?.(); }}>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button type="button" className="cb-option-button" title="Действия"
              onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}>
              ...
            </button>
            {showMenu && (
              <div className="cb-dropdown">
                <a href="#" onClick={(e) => { e.preventDefault(); setShowMenu(false); insert(); }}>+ Вставить в договор</a>
                <a href="#" onClick={(e) => { e.preventDefault(); setShowMenu(false); onEdit(clause); }}>&#9998; Редактировать</a>
                <div className="sep" />
                <a href="#" className="danger" onClick={(e) => { e.preventDefault(); setShowMenu(false); onDelete(clause.id); }}>&#10005; Удалить пункт</a>
              </div>
            )}
          </div>
        </div>

        {folderPath && <div className="cb-card-path">{folderPath}</div>}
        {desc && (
          <div className="cb-card-desc" title="Описание пункта (в договор не вставляется)">
            {desc.split(/\r?\n/).map((l, i) => (
              <React.Fragment key={i}>
                {i > 0 && <br />}
                {hl(l, highlight)}
              </React.Fragment>
            ))}
          </div>
        )}
        {attrs.length > 0 && (
          <div className="cb-chips">
            {attrs.map(([k, v]) => (
              <span key={k} className="cb-chip-attr">
                {k}
                <span className="yes">{v === '1' ? '✓' : v}</span>
              </span>
            ))}
          </div>
        )}

        <div className="cb-card-main">
          <div className="cb-card-tools">
            <button type="button" className="cb-action-button" title="Редактировать"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEdit(clause); }}>
              <Pencil className="w-4 h-4" />
            </button>
          </div>
          {(title || noEn) && (
            <div className="cb-card-title" onDoubleClick={insert}>
              {hl(title, highlight)}
              {noEn && <span className="cb-no-en">нет EN</span>}
            </div>
          )}
          <div ref={bodyRef} className={`cb-card-body${tall && !open ? ' collapsed' : ''}`} onDoubleClick={insert}>
            <ClauseBodyView text={body} highlight={highlight} />
          </div>
        </div>
        {tall && (
          <a href="#" className="cb-card-more" onClick={(e) => { e.preventDefault(); setOpen(!open); }}>
            {open ? 'Свернуть ▴' : 'Показать полностью ▾'}
          </a>
        )}
      </div>
    </div>
  );
};
