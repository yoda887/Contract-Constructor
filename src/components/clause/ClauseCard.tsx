import React, { useState, useRef, useEffect } from 'react';
import { Plus, Star, ChevronUp, ChevronDown, Pencil } from 'lucide-react';
import { motion } from 'motion/react';
import { Clause } from '../../types';
import { ClauseBodyView } from './ClauseBodyView';
import { highlightMatches } from '../../utils/highlightMatches';
import { InsertPositionMenu } from '../common/InsertPositionMenu';
import { useClickOutside } from '../../hooks/ui/useClickOutside';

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
  /** Without it the card has no insert actions. */
  onToggleAdd?: (clause: Clause, position?: 'above' | 'below' | 'start' | 'end', relativeToClauseId?: string) => void;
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

  useClickOutside(popoverRef, () => setShowPopover(false), showPopover);
  useClickOutside(menuRef, () => setShowMenu(false), showMenu);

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
    if (!onToggleAdd) return;
    if (hasClauses || selectedClause) setShowPopover(!showPopover);
    else onToggleAdd(clause, 'end');
  };

  return (
    <div
      className={`cb-card-wrap${inDocument ? ' in-doc' : ''}`}
      id={`clause-${clause.id}`}
      data-favorite={clause.isFavorite ? '1' : '0'}
    >
      {onToggleAdd && <div className="cb-add-anchor" ref={popoverRef}>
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
        <InsertPositionMenu
          open={showPopover && Boolean(hasClauses || selectedClause)}
          variant="card"
          motionKey="clause-popover"
          selectedClauseId={selectedClause?.id}
          selectedClauseNumber={selectedClauseNumber}
          onChoose={(position, relativeTo) => {
            setShowPopover(false);
            onToggleAdd(clause, position, relativeTo);
          }}
        />
      </div>}

      <div className="cb-card">
        <div className="cb-card-head" onDoubleClick={insert} title={onToggleAdd ? 'Двойной щелчок — вставить в договор' : undefined}>
          {clause.isFavorite && <Star className="cb-fav" />}
          <span className="cb-card-name">{highlightMatches(clause.name || clause.titleRu || `Пункт #${clause.id}`, highlight)}</span>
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
                {onToggleAdd && <a href="#" onClick={(e) => { e.preventDefault(); setShowMenu(false); insert(); }}>+ Вставить в договор</a>}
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
                {highlightMatches(l, highlight)}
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
              {highlightMatches(title, highlight)}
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
