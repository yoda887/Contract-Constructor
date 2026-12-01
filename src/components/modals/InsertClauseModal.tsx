import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Clause, ContractDocument } from '../../types';
import { fieldsOf, parseOptions, placeholderLabel, FieldOption } from '../../utils/clauseSyntax';
import { ClauseBodyView } from '../clause/ClauseBodyView';

export interface InsertClauseSettings {
  showTitle: boolean;
  showNumbering: boolean;
  isBullet: boolean;
  language: 'ru' | 'uk' | 'en';
  relativeToClauseId?: string;
  position?: 'above' | 'below' | 'start' | 'end';
  isLinkedToLibrary?: boolean;
  /** Уровень пункта в договоре: 0 — авто (как в библиотеке), 1..5 */
  level?: number;
  /** Заголовок прописными буквами */
  upperTitle?: boolean;
}

interface InsertClauseModalProps {
  isOpen: boolean;
  clause: Clause | null;
  document: ContractDocument;
  selectedClauseId?: string | null;
  initialPosition?: 'above' | 'below' | 'start' | 'end';
  onClose: () => void;
  onInsert: (clause: Clause, adaptedVariables: Record<string, string>, settings: InsertClauseSettings) => void;
}

/** Плоский список вариантов поля: "Компанія ТОВ" и т. п. */
function flatOptions(opts: FieldOption[]): string[] {
  const out: string[] = [];
  for (const o of opts) {
    if (o.children && o.children.length) {
      for (const c of flatOptions(o.children)) out.push(`${o.label} ${c}`.trim());
    } else out.push(o.label);
  }
  return out;
}

const LEVELS = [0, 1, 2, 3, 4, 5];

/**
 * Окно вставки пункта — как в Word-надстройке (insert_temp.html):
 * сверху панель (Назад, Вставить, UK/EN, заголовок, нумерация, уровень),
 * слева только поля, справа предпросмотр с номерами и подсветкой полей.
 */
export const InsertClauseModal: React.FC<InsertClauseModalProps> = ({
  isOpen,
  clause,
  document,
  selectedClauseId,
  initialPosition = 'below',
  onClose,
  onInsert,
}) => {
  const [language, setLanguage] = useState<'ru' | 'en'>('ru');
  const [showTitle, setShowTitle] = useState(true);
  const [upperTitle, setUpperTitle] = useState(true);
  const [showNumbering, setShowNumbering] = useState(true);
  const [isBullet, setIsBullet] = useState(false);
  const [isLinkedToLibrary, setIsLinkedToLibrary] = useState(true);
  const [level, setLevel] = useState(0);
  const [position, setPosition] = useState<'above' | 'below' | 'start' | 'end'>(initialPosition);
  const [values, setValues] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | HTMLSelectElement | null>>({});

  const hasEn = !!(clause && (clause.titleEn || clause.contentEn));
  const rawText = useMemo(() => {
    if (!clause) return '';
    if (language === 'en' && clause.contentEn) return clause.contentEn;
    return clause.contentRu || clause.contentUk || clause.contentEn || '';
  }, [clause, language]);
  const rawTitle = useMemo(() => {
    if (!clause) return '';
    if (language === 'en' && clause.titleEn) return clause.titleEn;
    return clause.titleRu || '';
  }, [clause, language]);

  // Все поля, как в Word: обычные и с вариантами; ссылки [ref:..] не поля
  const fields = useMemo(() => fieldsOf(`${rawTitle}\n${rawText}`, true), [rawTitle, rawText]);

  useEffect(() => {
    if (!isOpen || !clause) return;
    setPosition(selectedClauseId ? initialPosition : initialPosition === 'start' ? 'start' : 'end');
    setLevel(0);
    setActive(null);
    setLanguage('ru');
    // Значения, уже заданные в договоре, подставляются; остальные поля остаются пустыми (жёлтыми)
    const init: Record<string, string> = {};
    fieldsOf(`${clause.titleRu || ''}\n${clause.contentRu || ''}\n${clause.titleEn || ''}\n${clause.contentEn || ''}`, true).forEach((k) => {
      const v = document.customVariables?.[k];
      if (v !== undefined && v !== '' && v !== k) init[k] = v;
    });
    setValues(init);
  }, [isOpen, clause, document, initialPosition, selectedClauseId]);

  const confirmRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        confirmRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !clause) return null;

  const autoLevel = Math.max(1, (clause.level || 0) + 1);
  const effLevel = level || autoLevel;
  const titleShown = showTitle && !!rawTitle.trim();
  const baseNumber = Array.from({ length: effLevel }, () => '1').join('.');

  const confirm = () => {
    const filled: Record<string, string> = {};
    (Object.entries(values) as [string, string][]).forEach(([k, v]) => {
      if (v !== undefined && v.trim() !== '' && v !== k) filled[k] = v.trim();
    });
    onInsert(clause, filled, {
      showTitle,
      showNumbering,
      isBullet,
      language,
      relativeToClauseId: selectedClauseId || undefined,
      position,
      isLinkedToLibrary,
      level,
      upperTitle,
    });
    onClose();
  };
  confirmRef.current = confirm;

  const focusField = (f: string) => {
    setActive(f);
    const el = inputs.current[f];
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest' });
    }
  };

  const nextField = (f: string) => {
    const i = fields.indexOf(f);
    if (i >= 0 && i < fields.length - 1) focusField(fields[i + 1]);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 cb-ui">
      <div className="bg-white rounded-xl w-full max-w-[1100px] h-[88vh] shadow-2xl border border-[#ddd8f7] flex flex-col overflow-hidden text-[#333]">
        {/* Панель как в Word */}
        <div className="cb-topbar flex-wrap" style={{ padding: '9px 12px' }}>
          <button type="button" className="cb-btn" onClick={onClose} title="Закрыть без вставки (Esc)">
            <ArrowLeft className="w-3.5 h-3.5 inline -mt-0.5" /> Назад
          </button>
          <button type="button" className="cb-btn green" style={{ padding: '5px 22px', fontWeight: 600 }} onClick={confirm} title="Вставить пункт в договор (Ctrl+Enter)">
            Вставить
          </button>
          <span className="inline-flex">
            <button type="button" className={`cb-ibtn${language === 'ru' ? ' active' : ''}`} onClick={() => setLanguage('ru')} title="Українська">UK</button>
            <button type="button" className={`cb-ibtn${language === 'en' ? ' active' : ''}`} onClick={() => setLanguage('en')} disabled={!hasEn} title={hasEn ? 'English' : 'Нет английского текста'}>EN</button>
          </span>
          <span className="inline-flex">
            <button type="button" className={`cb-ibtn${showTitle ? ' active' : ''}`} onClick={() => setShowTitle(!showTitle)} title="Вставлять заголовок"><b>H</b></button>
            <button type="button" className={`cb-ibtn${upperTitle ? ' active' : ''}`} onClick={() => setUpperTitle(!upperTitle)} title="Заголовок прописными буквами"><b>АБ</b></button>
          </span>
          <span className="inline-flex">
            <button type="button" className={`cb-ibtn${showNumbering ? ' active' : ''}`} onClick={() => setShowNumbering(!showNumbering)} title="Нумерация пунктов (1. 1.1.)">1.</button>
            <button type="button" className={`cb-ibtn${isBullet ? ' active' : ''}`} onClick={() => setIsBullet(!isBullet)} title="Маркеры вместо номеров">•</button>
          </span>
          <label className="text-[13.5px] text-[#4a3bb5] flex items-center gap-1.5" title="Уровень, который пункт займёт в договоре">
            Уровень:
            <select className="cb-select" value={level} onChange={(e) => setLevel(parseInt(e.target.value, 10))}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>{l === 0 ? `Авто (${autoLevel})` : l}</option>
              ))}
            </select>
          </label>
          <label className="text-[13.5px] text-[#4a3bb5] flex items-center gap-1.5" title="Куда вставить пункт">
            Куда:
            <select className="cb-select" value={position} onChange={(e) => setPosition(e.target.value as typeof position)}>
              {selectedClauseId && <option value="above">выше выделенного</option>}
              {selectedClauseId && <option value="below">ниже выделенного</option>}
              <option value="start">в начало</option>
              <option value="end">в конец</option>
            </select>
          </label>
          <label className="text-[13px] text-[#555] flex items-center gap-1 ml-auto cursor-pointer" title="Пункт в договоре остаётся связанным с пунктом библиотеки">
            <input type="checkbox" checked={isLinkedToLibrary} onChange={(e) => setIsLinkedToLibrary(e.target.checked)} />
            связь с библиотекой
          </label>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* Слева — только поля */}
          <div className="w-[300px] min-w-[260px] bg-[#f7f6fd] border-r border-[#e4e0f8] overflow-y-auto p-2.5">
            <div className="text-[12.5px] text-[#666] uppercase tracking-wide px-1 pb-1.5">
              Поля {fields.length ? `(${fields.length})` : ''}
            </div>
            {fields.length === 0 && <div className="text-[13px] text-[#888] px-1">В пункте нет полей.</div>}
            {fields.map((f) => {
              const opts = flatOptions(parseOptions(f));
              const v = values[f] || '';
              return (
                <div key={f} className={`bg-white border rounded-lg p-2.5 mb-2 ${active === f ? 'border-[#5b3fd1] shadow-[0_0_0_1px_#5b3fd1]' : 'border-[#e4e0f8]'}`}>
                  <div className="flex items-center justify-between text-[13.5px] mb-1.5">
                    <span className="truncate" title={f}>{placeholderLabel(f)}</span>
                    {v && (
                      <button type="button" className="text-[#999] hover:text-[#b91c1c]" title="Очистить" onClick={() => setValues({ ...values, [f]: '' })}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {opts.length ? (
                    <select
                      ref={(el) => { inputs.current[f] = el; }}
                      className="w-full px-2.5 py-1.5 border border-[#e2dca8] rounded-lg bg-[#fffde7] text-[14px]"
                      value={v}
                      onFocus={() => setActive(f)}
                      onChange={(e) => { setValues({ ...values, [f]: e.target.value }); nextField(f); }}
                    >
                      <option value="">— выберите —</option>
                      {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      ref={(el) => { inputs.current[f] = el; }}
                      type="text"
                      className="w-full px-2.5 py-1.5 border border-[#e2dca8] rounded-lg bg-[#fffde7] text-[14px] focus:outline-none focus:border-[#5b3fd1]"
                      placeholder={f}
                      value={v}
                      onFocus={() => setActive(f)}
                      onChange={(e) => setValues({ ...values, [f]: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); nextField(f); } }}
                    />
                  )}
                </div>
              );
            })}
            <div className="text-[12px] text-[#888] leading-[17px] px-1 pt-2">
              Незаполненные поля остаются подсвеченными в договоре; значения запоминаются в договоре.
              Щелчок по полю в тексте — перейти к нему. Enter — следующее поле, Ctrl+Enter — вставить.
            </div>
          </div>

          {/* Справа — предпросмотр */}
          <div className="flex-1 overflow-y-auto px-6 py-5 text-[15px] leading-[24px]">
            {titleShown && (
              <div className="font-bold mb-2" style={{ paddingLeft: (effLevel - 1) * 22 }}>
                {showNumbering && <span className="mr-2">{isBullet ? '•' : baseNumber + '.'}</span>}
                {upperTitle ? rawTitle.toUpperCase() : rawTitle}
              </div>
            )}
            <div style={{ paddingLeft: (effLevel - 1) * 22 + (titleShown ? 24 : 0) }}>
              <ClauseBodyView
                text={rawText}
                mode="chips"
                values={values}
                activeField={active}
                onFieldClick={focusField}
                numbered={showNumbering}
                bullets={isBullet}
                baseNumber={baseNumber}
                titled={titleShown}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
