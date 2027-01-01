import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useEscapeKey } from '../../hooks/ui/useEscapeKey';
import { ArrowLeft, Check, ListOrdered, List, Link2, Trash2, SlidersHorizontal, FileText } from 'lucide-react';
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
  /** Рівень пункту в договорі: 0 — авто (як у бібліотеці), 1..5 */
  level?: number;
  /** Заголовок великими літерами */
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

/** Плоский список варіантів поля: "Компанія ТОВ" тощо */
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
 * Вікно вставки пункту в договір:
 * зверху панель керування (Назад, Вставити, UK/EN, заголовок, нумерація, рівень, позиція),
 * ліворуч — поля для заповнення, праворуч — попередній перегляд на чистому аркуші.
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

  // Усі поля: звичайні та з варіантами; посилання [ref:..] не є полями
  const fields = useMemo(() => fieldsOf(`${rawTitle}\n${rawText}`, true), [rawTitle, rawText]);

  useEffect(() => {
    if (!isOpen || !clause) return;
    setPosition(selectedClauseId ? initialPosition : initialPosition === 'start' ? 'start' : 'end');
    setLevel(0);
    setActive(null);
    setLanguage('ru');
    // Значення, уже задані в договорі, підставляються автоматично; решта полів залишаються порожніми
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
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        confirmRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);
  useEscapeKey(onClose, isOpen);

  if (!isOpen || !clause) return null;

  const autoLevel = Math.max(1, (clause.level || 0) + 1);
  const effLevel = level || autoLevel;
  const titleShown = showTitle && !!rawTitle.trim();
  const baseNumber = Array.from({ length: effLevel }, () => '1').join('.');

  const filledCount = fields.filter((f) => Boolean(values[f]?.trim())).length;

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

  const toggleBtnClass = (isActive: boolean) =>
    `h-8 px-2.5 inline-flex items-center justify-center rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      isActive
        ? 'bg-[#EEF4FF] text-[#1D4ED8] border-[#BFDBFE]'
        : 'bg-white text-slate-600 border-[#E6EAF0] hover:bg-[#F7F9FC] hover:text-[#111827]'
    }`;

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] flex items-center justify-center p-4 font-ui-sans">
      <div className="bg-[#F7F9FC] rounded-2xl w-full max-w-[1140px] h-[88vh] shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] flex flex-col overflow-hidden text-[#111827]">
        {/* Верхня панель керування */}
        <div className="bg-white border-b border-[#E6EAF0] px-4 py-3 flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            title="Закрити без вставки (Esc)"
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F9FC] text-[13px] font-medium text-slate-700 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Назад</span>
          </button>

          <button
            type="button"
            onClick={confirm}
            title="Вставити пункт у договір (Ctrl+Enter)"
            className="h-8 px-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Вставити</span>
          </button>

          <div className="h-5 w-px bg-[#E6EAF0] mx-0.5 hidden sm:block" />

          {/* Мова */}
          <div className="inline-flex items-center gap-1 bg-[#F7F9FC] p-0.5 rounded-lg border border-[#E6EAF0]">
            <button
              type="button"
              onClick={() => setLanguage('ru')}
              title="Українська"
              className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                language === 'ru' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-500 hover:text-[#111827]'
              }`}
            >
              UK
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              disabled={!hasEn}
              title={hasEn ? 'English' : 'Немає англійського тексту'}
              className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                language === 'en' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-500 hover:text-[#111827]'
              }`}
            >
              EN
            </button>
          </div>

          {/* Заголовок */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowTitle(!showTitle)}
              title="Вставляти заголовок"
              className={toggleBtnClass(showTitle)}
            >
              H
            </button>
            <button
              type="button"
              onClick={() => setUpperTitle(!upperTitle)}
              title="Заголовок великими літерами"
              className={toggleBtnClass(upperTitle)}
            >
              АБ
            </button>
          </div>

          {/* Нумерація / маркери */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowNumbering(!showNumbering)}
              title="Нумерація пунктів (1. 1.1.)"
              className={toggleBtnClass(showNumbering)}
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsBullet(!isBullet)}
              title="Маркери замість номерів"
              className={toggleBtnClass(isBullet)}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-5 w-px bg-[#E6EAF0] mx-0.5 hidden md:block" />

          {/* Рівень */}
          <label className="text-[12.5px] text-slate-600 font-medium inline-flex items-center gap-1.5" title="Рівень, який пункт займе в договорі">
            <span>Рівень:</span>
            <select
              value={level}
              onChange={(e) => setLevel(parseInt(e.target.value, 10))}
              className="h-8 px-2.5 rounded-lg border border-[#E6EAF0] bg-white text-[12.5px] font-medium text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 tabular-nums cursor-pointer"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>{l === 0 ? `Авто (${autoLevel})` : l}</option>
              ))}
            </select>
          </label>

          {/* Позиція вставки */}
          <label className="text-[12.5px] text-slate-600 font-medium inline-flex items-center gap-1.5" title="Куди вставити пункт">
            <span>Куди:</span>
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value as typeof position)}
              className="h-8 px-2.5 rounded-lg border border-[#E6EAF0] bg-white text-[12.5px] font-medium text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 cursor-pointer"
            >
              {selectedClauseId && <option value="above">вище виділеного</option>}
              {selectedClauseId && <option value="below">нижче виділеного</option>}
              <option value="start">на початок</option>
              <option value="end">у кінець</option>
            </select>
          </label>

          {/* Зв'язок із бібліотекою */}
          <label
            className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-600 cursor-pointer select-none px-2.5 h-8 rounded-lg hover:bg-[#F7F9FC] transition-colors"
            title="Пункт у договорі залишається пов'язаним із пунктом бібліотеки"
          >
            <input
              type="checkbox"
              checked={isLinkedToLibrary}
              onChange={(e) => setIsLinkedToLibrary(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-[#2563EB] cursor-pointer"
            />
            <Link2 className="w-3.5 h-3.5 text-slate-400" />
            <span>зв'язок із бібліотекою</span>
          </label>
        </div>

        {/* Основний робочий простір: поля ліворуч, попередній перегляд праворуч */}
        <div className="flex-1 flex min-h-0 flex-col md:flex-row">
          {/* Панель полів */}
          <aside className="w-full md:w-[320px] md:min-w-[280px] bg-white border-b md:border-b-0 md:border-r border-[#E6EAF0] overflow-y-auto p-4 flex flex-col gap-3 shrink-0 max-h-[40vh] md:max-h-none">
            <div className="flex items-center justify-between pb-1 border-b border-[#E6EAF0]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
                <span className="text-[12px] font-semibold text-[#111827] uppercase tracking-wider">
                  Поля {fields.length ? `(${fields.length})` : ''}
                </span>
              </div>
              {fields.length > 0 && (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {filledCount} / {fields.length}
                </span>
              )}
            </div>

            {fields.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E6EAF0] bg-[#F7F9FC] p-4 text-center">
                <p className="text-[13px] font-medium text-slate-500">У пункті немає полів.</p>
                <p className="text-[11.5px] text-slate-400 mt-1">Текст буде вставлено без додаткових змінних.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {fields.map((f) => {
                  const opts = flatOptions(parseOptions(f));
                  const v = values[f] || '';
                  const isFocused = active === f;
                  return (
                    <div
                      key={f}
                      className={`rounded-xl border p-3 transition-colors ${
                        isFocused
                          ? 'bg-[#EEF4FF]/40 border-[#2563EB] ring-2 ring-[#2563EB]/10'
                          : 'bg-[#F7F9FC] border-[#E6EAF0] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[12px] font-semibold text-[#111827] truncate" title={f}>
                          {placeholderLabel(f)}
                        </span>
                        {v && (
                          <button
                            type="button"
                            className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer shrink-0"
                            title="Очистити"
                            onClick={() => setValues({ ...values, [f]: '' })}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {opts.length ? (
                        <select
                          ref={(el) => { inputs.current[f] = el; }}
                          className="w-full px-2.5 py-2 border border-[#E6EAF0] rounded-lg bg-white text-[13px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 cursor-pointer"
                          value={v}
                          onFocus={() => setActive(f)}
                          onChange={(e) => { setValues({ ...values, [f]: e.target.value }); nextField(f); }}
                        >
                          <option value="">— оберіть —</option>
                          {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input
                          ref={(el) => { inputs.current[f] = el; }}
                          type="text"
                          className="w-full px-2.5 py-2 border border-[#E6EAF0] rounded-lg bg-white text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                          placeholder={f}
                          value={v}
                          onFocus={() => setActive(f)}
                          onChange={(e) => setValues({ ...values, [f]: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                              e.preventDefault();
                              nextField(f);
                            }
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-auto pt-3 border-t border-[#E6EAF0] text-[11.5px] text-slate-500 leading-relaxed">
              Незаповнені поля залишаються підсвіченими в договорі; введені значення зберігаються в документі.
              Клікніть по полю в тексті, щоб перейти до нього. Enter — наступне поле, Ctrl+Enter — вставити.
            </div>
          </aside>

          {/* Попередній перегляд на чистому аркуші */}
          <div className="flex-1 overflow-y-auto p-5 md:p-8 flex justify-center items-start">
            <div className="w-full max-w-[760px] bg-white rounded-2xl border border-[#E6EAF0] shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
              <div className="px-6 py-3 bg-[#F7F9FC]/70 border-b border-[#E6EAF0] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span className="text-[12px] font-semibold text-slate-600 truncate">
                    Попередній перегляд · {clause.name || rawTitle || 'Пункт договору'}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
                  Рівень {effLevel}
                </span>
              </div>
              <div className="px-7 py-6 text-[15px] leading-[1.65] text-[#111827]">
                {titleShown && (
                  <div className="font-bold mb-2.5" style={{ paddingLeft: (effLevel - 1) * 20 }}>
                    {showNumbering && <span className="mr-2 tabular-nums">{isBullet ? '•' : `${baseNumber}.`}</span>}
                    {upperTitle ? rawTitle.toUpperCase() : rawTitle}
                  </div>
                )}
                <div style={{ paddingLeft: (effLevel - 1) * 20 + (titleShown ? 22 : 0) }}>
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
      </div>
    </div>
  );
};
