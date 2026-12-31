import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Trash2,
  Columns2,
  Columns3,
  Split,
  Sparkles,
  AlertTriangle,
  FileText,
  FilePenLine,
  Plus,
  Type,
  SlidersHorizontal,
} from 'lucide-react';
import { Clause, FolderNode } from '../../types';
import { formatTimestampRu } from '../../services/firebaseService';
import { extractClauseVariablesFromClause, findOrphanedQuestions } from '../../utils/clauseFields';
import { ClauseQuestionsModal } from './ClauseQuestionsModal';
import { DslConditionBuilderModal } from './DslConditionBuilderModal';
import {
  EMPTY_CLAUSE_FORM,
  ClauseForm,
  buildClauseForSave,
  createNewClauseDraft,
  formFromClause,
  isNumberingOn,
  isPreviewUnnumbered,
  type TargetMode,
} from './clauseEditor/clauseFormModel';
import { useClauseTextEditing } from './clauseEditor/useClauseTextEditing';
import { ClauseBodyEditor, adjustTextareaHeight } from './clauseEditor/ClauseBodyEditor';
import { FolderPicker } from './clauseEditor/FolderPicker';
import { QuestionsMenu } from './clauseEditor/QuestionsMenu';
import { AttributesSection } from './clauseEditor/AttributesSection';

interface ClauseEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  clause: Clause | null;
  folders: FolderNode[];
  onSave: (clause: Clause, originalSnapshot?: Clause | null) => Promise<boolean | void> | boolean | void;
  targetMode?: TargetMode;
  onSaveToLibrary?: (clause: Clause, originalSnapshot?: Clause | null) => Promise<boolean | void> | boolean | void;
  documentClauses?: Clause[];
}

/**
 * Сучасний редактор пункту (бібліотека або відкритий договір) у королевско-синьому стилі з українськими підписами.
 */
export const ClauseEditModal: React.FC<ClauseEditModalProps> = ({
  isOpen,
  onClose,
  clause,
  folders,
  onSave,
  targetMode = 'library' as TargetMode,
  onSaveToLibrary,
  documentClauses = [],
}) => {
  const [saveAlsoToLibrary, setSaveAlsoToLibrary] = useState(false);
  const [form, setForm] = useState<ClauseForm>(EMPTY_CLAUSE_FORM);
  const [tagsInput, setTagsInput] = useState('');
  const [keywordsInput, setKeywordsInput] = useState('');
  const [formInitKey, setFormInitKey] = useState(0);

  const [isQuestionsModalOpen, setIsQuestionsModalOpen] = useState(false);
  const [isDslBuilderOpen, setIsDslBuilderOpen] = useState(false);
  const [showEnglishTitle, setShowEnglishTitle] = useState(false);
  const [showEnglishBody, setShowEnglishBody] = useState(false);
  const [textEditorMode, setTextEditorMode] = useState<'rich' | 'plain'>('plain');
  const [isSaving, setIsSaving] = useState(false);

  const textEditing = useClauseTextEditing(form, setForm);
  const { contentRuRef, contentEnRef, activeEditor, setActiveEditor } = textEditing;

  useEffect(() => {
    setSaveAlsoToLibrary(false);
    setFormInitKey((k) => k + 1);
    if (clause) {
      setForm(formFromClause(clause));
      setTagsInput((clause.tags || []).join(', '));
      setKeywordsInput((clause.keywords || []).join(', '));
      setShowEnglishTitle(!!clause.titleEn);
      setShowEnglishBody(!!clause.contentEn);
    } else {
      setForm(createNewClauseDraft(targetMode, folders));
      setTagsInput('');
      setKeywordsInput('');
      setShowEnglishTitle(false);
      setShowEnglishBody(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clause, isOpen, targetMode]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      adjustTextareaHeight(contentRuRef.current);
      if (showEnglishBody) {
        adjustTextareaHeight(contentEnRef.current);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [form.contentRu, form.contentEn, isOpen, showEnglishBody]);

  const extractedVariables = useMemo(
    () => extractClauseVariablesFromClause(form),
    [form.titleRu, form.titleEn, form.contentRu, form.contentEn, form.titleUk, form.contentUk]
  );

  const orphanedQuestions = useMemo(
    () => findOrphanedQuestions(form.questions, extractedVariables),
    [form.questions, extractedVariables]
  );

  if (!isOpen) return null;

  const openQuestions = () => setIsQuestionsModalOpen(true);
  const openDslBuilder = () => setIsDslBuilderOpen(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if ((!form.name && !form.titleRu) || form.contentRu === undefined) return;

    const fullClause = buildClauseForSave({ form, original: clause, targetMode, tagsInput, keywordsInput });

    setIsSaving(true);
    try {
      if (targetMode === 'document' && saveAlsoToLibrary && onSaveToLibrary) {
        const libResult = await onSaveToLibrary(fullClause, null);
        if (libResult === false) {
          return;
        }
      }

      const saveResult = await onSave(fullClause, clause);
      if (saveResult !== false) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const bodyEditorProps = (field: 'contentRu' | 'contentEn') => ({
    value: form[field] || '',
    onChange: (value: string) => setForm((prev) => ({ ...prev, [field]: value })),
    textareaRef: field === 'contentRu' ? contentRuRef : contentEnRef,
    isActive: activeEditor === field,
    onFocus: () => setActiveEditor(field),
    onBlur: () => {
      setTimeout(() => {
        setActiveEditor((prev) => (prev === field ? null : prev));
      }, 150);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => textEditing.handleKeyDown(e, field),
    actions: textEditing.actionsFor(field, openDslBuilder),
    textEditorMode,
    numberingOn: isNumberingOn(form),
    unnumberedPreview: isPreviewUnnumbered(form, field),
    documentClauses,
    currentClauseId: form.id,
  });

  const isAdHocMode = targetMode === 'document' && (!clause || form.id?.startsWith('adhoc-'));
  const isDocEditMode = targetMode === 'document' && !isAdHocMode;

  const labelCls = 'block text-[12px] font-medium text-slate-600 mb-1';
  const inputCls =
    'w-full h-9 px-3 bg-white border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors';

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 font-ui-sans">
      <div className="bg-[#F7F9FC] rounded-2xl max-w-[920px] w-full shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-[#E6EAF0] flex flex-col max-h-[92vh] overflow-hidden text-[#111827]">
        {/* Шапка вікна */}
        <div className="bg-white border-b border-[#E6EAF0] px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                isAdHocMode
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                  : 'bg-[#EEF4FF] border-[#BFDBFE] text-[#2563EB]'
              }`}
            >
              {isAdHocMode ? <FilePenLine className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold text-[#111827] leading-tight truncate">
                {isAdHocMode
                  ? 'Налаштування Ad hoc пункту'
                  : isDocEditMode
                    ? 'Редагування пункту в договорі'
                    : clause
                      ? 'Редагування пункту'
                      : 'Новий пункт'}
              </h2>
              <p className="text-[12px] text-slate-500 mt-0.5 truncate">
                {isAdHocMode
                  ? 'Зберігається безпосередньо в поточний договір'
                  : isDocEditMode
                    ? 'Зміни застосовуються лише до цього договору — бібліотека не зміниться'
                    : clause && typeof clause.rev === 'number' && clause.rev > 0
                      ? `rev ${clause.rev}${clause.updatedBy ? ` • ${clause.updatedBy}` : ''}${clause.updatedAt ? ` • ${formatTimestampRu(clause.updatedAt)}` : ''}`
                      : 'Новий пункт бібліотеки (rev 1)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-[#F7F9FC] text-slate-400 hover:text-[#111827] rounded-lg transition-colors cursor-pointer shrink-0"
            title="Закрити"
            aria-label="Закрити"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Попередження про застарілі питання анкети */}
        {orphanedQuestions.length > 0 && (
          <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-5 sm:px-6 py-2.5 flex items-start justify-between gap-3 text-[12px] text-[#92400E] shrink-0">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-semibold">
                  Невідповідність питань анкети та тексту пункту ({orphanedQuestions.length}):
                </span>{' '}
                питання посилаються на поля{' '}
                <span className="font-mono font-semibold">
                  {Array.from(new Set(orphanedQuestions.map((o) => `[${o.missingField}]`))).join(', ')}
                </span>
                , яких більше немає в тексті.
              </div>
            </div>
            <button
              type="button"
              onClick={openQuestions}
              className="h-7 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold text-[11.5px] shrink-0 transition-colors cursor-pointer whitespace-nowrap"
            >
              Перевірити питання
            </button>
          </div>
        )}

        {/* Прокручувана форма */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <form id="clause-form" onSubmit={handleSubmit} className="space-y-4">
            {/* Картка 1: Основні дані */}
            <section className="bg-white rounded-xl border border-[#E6EAF0] p-4 sm:p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <div>
                  <label htmlFor="clause-name-input" className={labelCls}>
                    Системна назва пункту <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="clause-name-input"
                    type="text"
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    className={`${inputCls} font-medium`}
                    placeholder="Системна назва пункту"
                  />
                </div>

                <FolderPicker
                  folders={folders}
                  folderId={form.folderId}
                  category={form.category}
                  onSelectFolder={(folder) =>
                    setForm((prev) =>
                      folder ? { ...prev, category: folder.name, folderId: folder.id } : { ...prev, folderId: '' }
                    )
                  }
                  onSelectCategory={(category) => setForm((prev) => ({ ...prev, category }))}
                />
              </div>
            </section>

            {/* Картка 2: Заголовок */}
            <section className="bg-white rounded-xl border border-[#E6EAF0] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="text-[13.5px] font-bold text-[#111827]">Заголовок пункту</h3>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <QuestionsMenu questionsCount={form.questions?.length || 0} onOpenQuestions={openQuestions} />
                  {!showEnglishTitle && (
                    <button
                      type="button"
                      onClick={() => setShowEnglishTitle(true)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#EEF4FF] hover:border-[#BFDBFE] text-[12px] font-medium text-slate-600 hover:text-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>English</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0 w-9">
                  <span className="bg-[#EEF4FF] border border-[#BFDBFE] text-[#1D4ED8] text-[10.5px] font-bold px-1.5 py-0.5 rounded-md w-full text-center">
                    UK
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, titleRu: '' }))}
                    className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded-md transition-colors cursor-pointer"
                    title="Очистити заголовок"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={1}
                  value={form.titleRu || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, titleRu: e.target.value }))}
                  className="flex-1 px-3 py-2 bg-white border border-[#E6EAF0] rounded-lg text-[13.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 resize-none font-medium transition-colors"
                  placeholder="Заголовок розділу в договорі"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-600 font-medium cursor-pointer select-none pl-11">
                <input
                  type="checkbox"
                  checked={form.showTitle !== false}
                  onChange={(e) => setForm((prev) => ({ ...prev, showTitle: e.target.checked }))}
                  className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 accent-[#2563EB] h-4 w-4 cursor-pointer"
                />
                <span>Показувати заголовок цього пункту в договорі</span>
              </label>

              {showEnglishTitle && (
                <div className="flex items-start gap-2.5 pt-3 border-t border-[#E6EAF0]">
                  <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0 w-9">
                    <span className="bg-[#EEF4FF] border border-[#BFDBFE] text-[#1D4ED8] text-[10.5px] font-bold px-1.5 py-0.5 rounded-md w-full text-center">
                      EN
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowEnglishTitle(false);
                        setForm((prev) => ({ ...prev, titleEn: '' }));
                      }}
                      className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded-md transition-colors cursor-pointer"
                      title="Видалити англійський заголовок"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={1}
                    value={form.titleEn || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, titleEn: e.target.value }))}
                    className="flex-1 px-3 py-2 bg-white border border-[#E6EAF0] rounded-lg text-[13.5px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 resize-none font-medium transition-colors"
                    placeholder="Title in English"
                  />
                </div>
              )}
            </section>

            {/* Картка 3: Текст пункту */}
            <section className="bg-white rounded-xl border border-[#E6EAF0] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="text-[13.5px] font-bold text-[#111827]">Текст пункту</h3>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <QuestionsMenu questionsCount={form.questions?.length || 0} onOpenQuestions={openQuestions} />
                  {!showEnglishBody && (
                    <button
                      type="button"
                      onClick={() => setShowEnglishBody(true)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#EEF4FF] hover:border-[#BFDBFE] text-[12px] font-medium text-slate-600 hover:text-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>English</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Панель параметрів нумерації, режиму та колонок */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-2 bg-[#F7F9FC] rounded-xl border border-[#E6EAF0] text-[12px]">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center bg-white rounded-lg p-0.5 border border-[#E6EAF0]">
                    <button
                      type="button"
                      onClick={() => setTextEditorMode('rich')}
                      className={`px-2.5 py-1 text-[11.5px] rounded-md transition-colors flex items-center gap-1 cursor-pointer select-none ${
                        textEditorMode === 'rich'
                          ? 'bg-[#EEF4FF] text-[#1D4ED8] font-semibold'
                          : 'text-slate-600 hover:text-[#111827]'
                      }`}
                      title="Інтерактивний режим із підсвіткою змінних, умов та автонумерацією"
                    >
                      <Sparkles className="w-3 h-3 text-[#2563EB]" />
                      <span>З підсвіткою</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTextEditorMode('plain')}
                      className={`px-2.5 py-1 text-[11.5px] rounded-md transition-colors flex items-center gap-1 cursor-pointer select-none ${
                        textEditorMode === 'plain'
                          ? 'bg-[#EEF4FF] text-[#1D4ED8] font-semibold'
                          : 'text-slate-600 hover:text-[#111827]'
                      }`}
                      title="Відображення чистого тексту без накладання розмітки"
                    >
                      <span>Чистий текст</span>
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(form.hideNumber)}
                      onChange={(e) => setForm((prev) => ({ ...prev, hideNumber: e.target.checked }))}
                      className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 accent-[#2563EB] h-3.5 w-3.5"
                    />
                    <span>Без номера пункту</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium select-none">
                    <input
                      type="checkbox"
                      checked={!form.noAutoSubnumbers}
                      onChange={(e) => setForm((prev) => ({ ...prev, noAutoSubnumbers: !e.target.checked }))}
                      className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 accent-[#2563EB] h-3.5 w-3.5"
                    />
                    <span>Автонумерація (1.1, 1.2…)</span>
                  </label>
                </div>

                {/* Колонки для реквізитів */}
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-[#E6EAF0]">
                  <span className="text-[11px] font-medium text-slate-500 px-1.5 flex items-center gap-1">
                    <Split className="w-3 h-3 text-[#2563EB]" />
                    <span>Колонки:</span>
                  </span>
                  <button
                    type="button"
                    onClick={textEditing.switchToOneColumn}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      !form.isMultiColumn || !form.columnsCount || form.columnsCount === 1
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:bg-[#F7F9FC]'
                    }`}
                    title="1 колонка (звичайний текст)"
                  >
                    1
                  </button>
                  <button
                    type="button"
                    onClick={() => textEditing.switchToColumns(2)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      form.isMultiColumn && form.columnsCount === 2
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:bg-[#F7F9FC]'
                    }`}
                    title="2 колонки (реквізити та підписи 2 сторін)"
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>2 (Реквізити)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => textEditing.switchToColumns(3)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      form.isMultiColumn && form.columnsCount === 3
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:bg-[#F7F9FC]'
                    }`}
                    title="3 колонки (реквізити та підписи 3 сторін)"
                  >
                    <Columns3 className="w-3 h-3" />
                    <span>3 (3 сторони)</span>
                  </button>
                </div>
              </div>

              <ClauseBodyEditor
                lang="ru"
                {...bodyEditorProps('contentRu')}
                onClear={() => setForm((prev) => ({ ...prev, contentRu: '' }))}
                required={!form.contentEn}
                containerClassName="flex items-start gap-2.5"
              />

              {showEnglishBody && (
                <ClauseBodyEditor
                  lang="en"
                  {...bodyEditorProps('contentEn')}
                  onClear={() => {
                    setShowEnglishBody(false);
                    setForm((prev) => ({ ...prev, contentEn: '' }));
                  }}
                  required={false}
                  containerClassName="flex items-start gap-2.5 pt-3 border-t border-[#E6EAF0]"
                />
              )}
            </section>

            {/* Картка 4: Властивості, правила та атрибути */}
            <section className="bg-white rounded-xl border border-[#E6EAF0] p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9]">
                <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-[13.5px] font-bold text-[#111827]">Властивості та правила</h3>
              </div>

              <AttributesSection
                key={formInitKey}
                isFavorite={Boolean(form.isFavorite)}
                onToggleFavorite={() => setForm((prev) => ({ ...prev, isFavorite: !prev.isFavorite }))}
                questionsCount={form.questions?.length || 0}
                orphanedCount={orphanedQuestions.length}
                onOpenQuestions={openQuestions}
                showSaveAlsoToLibrary={targetMode === 'document' && Boolean(onSaveToLibrary)}
                saveAlsoToLibrary={saveAlsoToLibrary}
                onSaveAlsoToLibraryChange={setSaveAlsoToLibrary}
                extractedVariables={extractedVariables}
                attributes={form.attributes || {}}
                onAddAttribute={(name, value) =>
                  setForm((prev) => ({ ...prev, attributes: { ...(prev.attributes || {}), [name]: value } }))
                }
                onRemoveAttribute={(name) =>
                  setForm((prev) => {
                    const next = { ...(prev.attributes || {}) };
                    delete next[name];
                    return { ...prev, attributes: next };
                  })
                }
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
                <div className="md:col-span-2">
                  <label className={labelCls}>Опис призначення</label>
                  <input
                    type="text"
                    value={form.description || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Короткий опис призначення пункту..."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Оцінка (Rate)</label>
                  <input
                    type="text"
                    value={form.rate || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, rate: e.target.value }))}
                    placeholder="Напр. 5"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Умова включення</label>
                <input
                  type="text"
                  value={form.conditionRule || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, conditionRule: e.target.value }))}
                  placeholder="Напр. [Тип] == 'поставка'"
                  className={`${inputCls} font-mono text-[12.5px]`}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>Теги (через кому)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="поставка, відповідальність"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Ключові слова (через кому)</label>
                  <input
                    type="text"
                    value={keywordsInput}
                    onChange={(e) => setKeywordsInput(e.target.value)}
                    placeholder="неустойка, пеня"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Внутрішні коментарі юриста</label>
                <textarea
                  value={form.comments || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, comments: e.target.value }))}
                  placeholder="Нотатки щодо застосування цього пункту..."
                  rows={2}
                  className="w-full p-3 bg-white border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 resize-y leading-relaxed transition-colors"
                />
              </div>
            </section>
          </form>
        </div>

        {/* Підмодалки */}
        <ClauseQuestionsModal
          isOpen={isQuestionsModalOpen}
          onClose={() => setIsQuestionsModalOpen(false)}
          questions={form.questions || []}
          availableVariables={extractedVariables}
          onSave={(updatedQuestions) => {
            setForm((prev) => ({ ...prev, questions: updatedQuestions }));
          }}
          clauseName={form.name}
        />

        <DslConditionBuilderModal
          isOpen={isDslBuilderOpen}
          onClose={() => setIsDslBuilderOpen(false)}
          availableVariables={extractedVariables}
          initialSelectedText={textEditing.selectedTextInActiveEditor()}
          onInsert={(dslText) => {
            textEditing.formatText(dslText, '');
          }}
        />

        {/* Нижня панель дій */}
        <div className="bg-white border-t border-[#E6EAF0] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="text-[12px] text-slate-500 hidden sm:block tabular-nums">
            {extractedVariables.length > 0
              ? `Знайдено полів у тексті: ${extractedVariables.length}`
              : 'Використовуйте [Назва] для змінних у тексті'}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="h-9 px-4 bg-white hover:bg-[#F7F9FC] text-slate-700 border border-[#E6EAF0] text-[13px] font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Скасувати
            </button>
            <button
              type="submit"
              form="clause-form"
              disabled={isSaving}
              className="h-9 px-5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold text-[13px] rounded-lg transition-colors cursor-pointer"
            >
              {isSaving ? 'Збереження…' : 'Зберегти'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
