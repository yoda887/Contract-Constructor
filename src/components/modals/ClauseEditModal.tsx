import React, { useState, useEffect, useMemo } from 'react';
import { X, Trash2, Columns2, Columns3, Split, Sparkles, AlertTriangle } from 'lucide-react';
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
 * Clause editor (library clause, or a clause of the open contract).
 * Pieces live in ./clauseEditor/: pure form logic and text transforms (clauseFormModel),
 * body editing operations (useClauseTextEditing), the RU/EN body editor with its toolbar
 * (ClauseBodyEditor), folder picker, questionnaire menu and attributes section.
 */
export const ClauseEditModal: React.FC<ClauseEditModalProps> = ({
  isOpen,
  onClose,
  clause,
  folders,
  onSave,
  targetMode = 'library' as TargetMode,
  onSaveToLibrary,
  documentClauses = []
}) => {
  const [saveAlsoToLibrary, setSaveAlsoToLibrary] = useState(false);
  const [form, setForm] = useState<ClauseForm>(EMPTY_CLAUSE_FORM);
  const [tagsInput, setTagsInput] = useState('');
  const [keywordsInput, setKeywordsInput] = useState('');
  // Bumped on every (re)initialisation so that sections with local input state start empty
  const [formInitKey, setFormInitKey] = useState(0);

  const [isQuestionsModalOpen, setIsQuestionsModalOpen] = useState(false);
  const [isDslBuilderOpen, setIsDslBuilderOpen] = useState(false);
  const [showEnglishTitle, setShowEnglishTitle] = useState(false);
  const [showEnglishBody, setShowEnglishBody] = useState(false);
  // Default to raw plain-text textarea to guarantee byte-for-byte ClauseBuddy markup preservation (Section 5)
  const [textEditorMode, setTextEditorMode] = useState<'rich' | 'plain'>('plain');
  const [isSaving, setIsSaving] = useState(false);

  const textEditing = useClauseTextEditing(form, setForm);
  const { contentRuRef, contentEnRef, activeEditor, setActiveEditor } = textEditing;

  // (Re)initialise the form whenever the edited clause or mode changes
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

  // Fit the body textareas to their content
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

  // Derived strictly from text (titleRu/titleEn/contentRu/contentEn + optional Uk), excluding [ref:..] and [a|b]
  const extractedVariables = useMemo(
    () => extractClauseVariablesFromClause(form),
    [form.titleRu, form.titleEn, form.contentRu, form.contentEn, form.titleUk, form.contentUk]
  );

  // Detect any Q&A questions whose affectsVariable no longer exists in the clause text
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

  /** Common props of the RU and EN body editors. */
  const bodyEditorProps = (field: 'contentRu' | 'contentEn') => ({
    value: form[field] || '',
    onChange: (value: string) => setForm(prev => ({ ...prev, [field]: value })),
    textareaRef: field === 'contentRu' ? contentRuRef : contentEnRef,
    isActive: activeEditor === field,
    onFocus: () => setActiveEditor(field),
    // Slight delay to allow clicking formatting buttons
    onBlur: () => {
      setTimeout(() => {
        setActiveEditor(prev => prev === field ? null : prev);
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans">
      <div className="bg-white rounded-xl max-w-[900px] w-full shadow-2xl border border-[#ddd8f7] flex flex-col max-h-[92vh] overflow-hidden text-slate-800 cb-ui">
        
        {/* Scrollable Content Container */}
        <div className="flex-1 overflow-y-auto bg-white">
          {/* Target Mode Banner */}
          {targetMode === 'document' ? (
            (!clause || form.id?.startsWith('adhoc-')) ? (
              <div className="bg-amber-500 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-xs">
                <span>⚡ Настройка Ad hoc пункта — сохраняется прямо в текущий договор (без добавления в библиотеку)</span>
                <span className="text-[11px] opacity-90 font-bold">Индивидуальный пункт (Ad hoc)</span>
              </div>
            ) : (
              <div className="bg-indigo-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-xs">
                <span>📝 Редактирование пункта в договоре — изменения применятся к этому договору (библиотека не затронется)</span>
                <span className="text-[11px] opacity-90 font-bold">Пункт в договоре</span>
              </div>
            )
          ) : (
            <div className="bg-[#ebe8fb] text-[#4a3bb5] px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[15px] font-semibold">{clause ? 'Редактирование пункта' : 'Новый пункт'}</span>
              <span className="text-[11px] text-[#8a80c9] font-mono">
                {clause && typeof clause.rev === 'number' && clause.rev > 0
                  ? `rev ${clause.rev}${clause.updatedBy ? ` • ${clause.updatedBy}` : ''}${clause.updatedAt ? ` • ${formatTimestampRu(clause.updatedAt)}` : ''}`
                  : 'Новый пункт (rev 1)'}
              </span>
            </div>
          )}

          {/* Orphaned Q&A Questions Warning Banner */}
          {orphanedQuestions.length > 0 && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-start justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    Несоответствие вопросов анкеты и текста пункта ({orphanedQuestions.length}):
                  </span>{' '}
                  вопросы ссылаются на поля{' '}
                  <span className="font-mono font-bold text-amber-900">
                    {Array.from(new Set(orphanedQuestions.map((o) => `[${o.missingField}]`))).join(', ')}
                  </span>
                  , которых больше нет в тексте (возможно, текст редактировался в ClauseBuddy).
                </div>
              </div>
              <button
                type="button"
                onClick={openQuestions}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-bold text-[11px] shrink-0 transition-colors cursor-pointer"
              >
                Проверить вопросы
              </button>
            </div>
          )}

          <form id="clause-form" onSubmit={handleSubmit} className="p-3">
            
            {/* NAME SECTION */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg flex flex-col justify-center">
                Name
              </div>
              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 flex items-center">
                <input
                  type="text"
                  required
                  value={form.name || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-[#fafafa] text-sm text-slate-800 focus:outline-none focus:border-[#2a6db5] focus:bg-white font-medium"
                  placeholder="Системное название клаузы"
                />
              </div>
            </div>

            {/* LOCATION SECTION */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg flex flex-col justify-start pt-3">
                Location
              </div>
              <FolderPicker
                folders={folders}
                folderId={form.folderId}
                category={form.category}
                onSelectFolder={(folder) =>
                  setForm(prev => (folder ? { ...prev, category: folder.name, folderId: folder.id } : { ...prev, folderId: '' }))
                }
                onSelectCategory={(category) => setForm(prev => ({ ...prev, category }))}
              />
            </div>

            {/* TITLE SECTION */}
            <div className="flex relative mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg flex flex-col justify-between">
                <span>Title</span>
                <QuestionsMenu questionsCount={form.questions?.length || 0} onOpenQuestions={openQuestions} />
              </div>

              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 space-y-2">
                <div className="flex items-start space-x-2">
                  <div className="flex flex-col items-center space-y-1">
                    <span className="bg-[#dce8f5] text-[#555] text-[11px] font-bold px-2 py-0.5 rounded min-w-[30px] text-center">
                      UK
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, titleRu: '' }))}
                      className="text-slate-400 hover:text-rose-600 p-0.5 transition-colors"
                      title="Очистить заголовок"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={1}
                    value={form.titleRu || ''}
                    onChange={(e) => setForm(prev => ({ ...prev, titleRu: e.target.value }))}
                    className="flex-1 p-2 border border-slate-300 rounded bg-[#fafafa] text-sm text-slate-800 focus:outline-none focus:border-[#2a6db5] focus:bg-white resize-none font-medium"
                    placeholder="Заголовок раздела в договоре"
                  />
                </div>

                <div className="flex items-center space-x-2 pt-1 pl-1">
                  <label className="flex items-center space-x-2 text-xs text-slate-600 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showTitle !== false}
                      onChange={(e) => setForm(prev => ({ ...prev, showTitle: e.target.checked }))}
                      className="rounded text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                    />
                    <span>Отображать заголовок этого пункта в договоре</span>
                  </label>
                </div>

                {showEnglishTitle && (
                  <div className="flex items-start space-x-2 pt-1 border-t border-slate-100">
                    <div className="flex flex-col items-center space-y-1">
                      <span className="bg-[#dce8f5] text-[#555] text-[11px] font-bold px-2 py-0.5 rounded min-w-[30px] text-center">
                        ENG
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEnglishTitle(false);
                          setForm(prev => ({ ...prev, titleEn: '' }));
                        }}
                        className="text-slate-400 hover:text-rose-600 p-0.5"
                        title="Удалить версию"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={1}
                      value={form.titleEn || ''}
                      onChange={(e) => setForm(prev => ({ ...prev, titleEn: e.target.value }))}
                      className="flex-1 p-2 border border-slate-300 rounded bg-[#fafafa] text-sm text-slate-800 focus:outline-none focus:border-[#2a6db5] focus:bg-white resize-none font-medium"
                      placeholder="Title in English"
                    />
                  </div>
                )}

                {!showEnglishTitle && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowEnglishTitle(true)}
                      className="bg-[#dce8f5] hover:bg-[#d3e2f2] text-[#334155] text-xs font-bold px-2.5 py-1 rounded-full transition-colors"
                    >
                      + English
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* BODY SECTION */}
            <div className="flex relative mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg flex flex-col justify-between">
                <span>Body</span>
                <QuestionsMenu questionsCount={form.questions?.length || 0} onOpenQuestions={openQuestions} />
              </div>

              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 space-y-3">
                {/* Numbering & Layout Mode Toggles for Body */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-2 bg-[#f8fafc] rounded-lg border border-slate-200/80 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Mode Switcher: Rich Highlighted vs Plain Text */}
                    <div className="inline-flex items-center bg-[#dce8f5] rounded-lg p-0.5 border border-[#b8d0ea]">
                      <button
                        type="button"
                        onClick={() => setTextEditorMode('rich')}
                        className={`px-2 py-0.5 text-xs rounded-md transition-all flex items-center gap-1 cursor-pointer select-none ${
                          textEditorMode === 'rich'
                            ? 'bg-white text-[#2a6db5] font-bold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Интерактивный вид с подсветкой переменных, условий и автонумерацией"
                      >
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        <span>С подсветкой</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTextEditorMode('plain')}
                        className={`px-2 py-0.5 text-xs rounded-md transition-all flex items-center gap-1 cursor-pointer select-none ${
                          textEditorMode === 'plain'
                            ? 'bg-white text-[#2a6db5] font-bold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Отображение чистого текста без наложения разметки и подсветки"
                      >
                        <span>📄 Чистый текст</span>
                      </button>
                    </div>

                    <div className="h-3.5 w-px bg-slate-300" />

                    <label className="flex items-center space-x-1.5 cursor-pointer text-slate-700 font-medium select-none hover:text-slate-900">
                      <input
                        type="checkbox"
                        checked={Boolean(form.hideNumber)}
                        onChange={(e) => setForm(prev => ({ ...prev, hideNumber: e.target.checked }))}
                        className="rounded text-amber-600 focus:ring-amber-500 h-3.5 w-3.5"
                      />
                      <span>Без номера пункта</span>
                    </label>

                    <div className="h-3.5 w-px bg-slate-300" />

                    <label className="flex items-center space-x-1.5 cursor-pointer text-slate-700 font-medium select-none hover:text-slate-900">
                      <input
                        type="checkbox"
                        checked={!form.noAutoSubnumbers}
                        onChange={(e) => setForm(prev => ({ ...prev, noAutoSubnumbers: !e.target.checked }))}
                        className="rounded text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                      />
                      <span>Автонумерация (1.1, 1.2...)</span>
                    </label>
                  </div>

                  {/* Multi-column layout & Requisites template selector */}
                  <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-slate-200 shadow-2xs">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1 flex items-center gap-1">
                      <Split className="w-3 h-3 text-indigo-600" />
                      Колонки:
                    </span>
                    <button
                      type="button"
                      onClick={textEditing.switchToOneColumn}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        !form.isMultiColumn || (!form.columnsCount || form.columnsCount === 1)
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                      title="1 колонка (обычный текст)"
                    >
                      1
                    </button>
                    <button
                      type="button"
                      onClick={() => textEditing.switchToColumns(2)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                        form.isMultiColumn && form.columnsCount === 2
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                      title="2 колонки (Реквизиты и подписи 2 сторон)"
                    >
                      <Columns2 className="w-3 h-3" />
                      <span>2 (Реквизиты)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => textEditing.switchToColumns(3)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                        form.isMultiColumn && form.columnsCount === 3
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                      title="3 колонки (Реквизиты и подписи 3 сторон)"
                    >
                      <Columns3 className="w-3 h-3" />
                      <span>3 (3 стороны)</span>
                    </button>
                  </div>
                </div>

                <ClauseBodyEditor
                  lang="ru"
                  {...bodyEditorProps('contentRu')}
                  onClear={() => setForm(prev => ({ ...prev, contentRu: '' }))}
                  required={!form.contentEn}
                  containerClassName="flex items-start space-x-2"
                />

                {showEnglishBody && (
                  <ClauseBodyEditor
                    lang="en"
                    {...bodyEditorProps('contentEn')}
                    onClear={() => {
                      setShowEnglishBody(false);
                      setForm(prev => ({ ...prev, contentEn: '' }));
                    }}
                    required={false}
                    containerClassName="flex items-start space-x-2 pt-2 border-t border-slate-100"
                  />
                )}

                {!showEnglishBody && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowEnglishBody(true)}
                      className="bg-[#dce8f5] hover:bg-[#d3e2f2] text-[#334155] text-xs font-bold px-2.5 py-1 rounded-full transition-colors cursor-pointer"
                    >
                      + English
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* DESCRIPTION SECTION (<description>) */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg">
                Description
              </div>
              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0">
                <input
                  type="text"
                  value={form.description || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Краткое описание назначения клаузы (например: Более «легкий» пункт для простых договоров)..."
                  className="w-full bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            </div>

            {/* CONDITION & RATE SECTION (<condition>, <rate>) */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg">
                Condition
              </div>
              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={form.conditionRule || ''}
                    onChange={(e) => setForm(prev => ({ ...prev, conditionRule: e.target.value }))}
                    placeholder="Условие включения (<condition>)"
                    className="w-full bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] font-bold text-slate-500 shrink-0">Rate:</span>
                  <input
                    type="text"
                    value={form.rate || ''}
                    onChange={(e) => setForm(prev => ({ ...prev, rate: e.target.value }))}
                    placeholder="Оценка (<rate>)"
                    className="w-full bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* TAGS & KEYWORDS SECTION (<tag>, <keywords>) */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg">
                Tags &amp; Keys
              </div>
              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Теги через запятую (<tag>)"
                  className="w-full bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors"
                />
                <input
                  type="text"
                  value={keywordsInput}
                  onChange={(e) => setKeywordsInput(e.target.value)}
                  placeholder="Ключевые слова через запятую (<keywords>)"
                  className="w-full bg-[#fafafa] border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            </div>

            {/* ATTRIBUTES SECTION (<favorite> & <attributes><attr .../></attributes>) */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg">
                Attributes
              </div>
              <AttributesSection
                key={formInitKey}
                isFavorite={Boolean(form.isFavorite)}
                onToggleFavorite={() => setForm(prev => ({ ...prev, isFavorite: !prev.isFavorite }))}
                questionsCount={form.questions?.length || 0}
                orphanedCount={orphanedQuestions.length}
                onOpenQuestions={openQuestions}
                showSaveAlsoToLibrary={targetMode === 'document' && Boolean(onSaveToLibrary)}
                saveAlsoToLibrary={saveAlsoToLibrary}
                onSaveAlsoToLibraryChange={setSaveAlsoToLibrary}
                extractedVariables={extractedVariables}
                attributes={form.attributes || {}}
                onAddAttribute={(name, value) =>
                  setForm(prev => ({ ...prev, attributes: { ...(prev.attributes || {}), [name]: value } }))
                }
                onRemoveAttribute={(name) =>
                  setForm(prev => {
                    const next = { ...(prev.attributes || {}) };
                    delete next[name];
                    return { ...prev, attributes: next };
                  })
                }
              />
            </div>

            {/* COMMENTS SECTION (<comments>) */}
            <div className="flex mb-2.5 cb-edit-section">
              <div className="w-[132px] min-w-[132px] bg-[#e3edf7] px-3.5 py-3 font-bold text-[15px] text-[#24497a] rounded-l-lg">
                Comments
              </div>
              <div className="flex-1 bg-[#f5f8fc] p-3 px-4 rounded-r-lg min-w-0">
                <textarea
                  value={form.comments || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, comments: e.target.value }))}
                  placeholder="Внутренние заметки и комментарии юриста по применению данной клаузы (<comments>)..."
                  rows={2}
                  className="w-full bg-[#fafafa] border border-slate-300 rounded p-2.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 transition-colors resize-y leading-relaxed font-sans"
                />
              </div>
            </div>

          </form>
        </div>

        {/* Modal for Clause Questions Q&A */}
        <ClauseQuestionsModal
          isOpen={isQuestionsModalOpen}
          onClose={() => setIsQuestionsModalOpen(false)}
          questions={form.questions || []}
          availableVariables={extractedVariables}
          onSave={(updatedQuestions) => {
            setForm(prev => ({ ...prev, questions: updatedQuestions }));
          }}
          clauseName={form.name}
        />

        {/* Modal for Graphic DSL Condition Builder */}
        <DslConditionBuilderModal
          isOpen={isDslBuilderOpen}
          onClose={() => setIsDslBuilderOpen(false)}
          availableVariables={extractedVariables}
          initialSelectedText={textEditing.selectedTextInActiveEditor()}
          onInsert={(dslText) => {
            textEditing.formatText(dslText, '');
          }}
        />

        {/* BOTTOM BUTTON BAR */}
        <div className="bg-[#e3edf7] p-3 px-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <button
              type="submit"
              form="clause-form"
              disabled={isSaving}
              className="bg-[#2a6db5] hover:bg-[#1a5a9a] disabled:opacity-50 text-white font-bold text-[15px] px-[22px] py-[7px] rounded-lg transition-colors cursor-pointer"
            >
              {isSaving ? 'Сохранение...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="bg-white hover:bg-[#eee] text-[#333] border border-[#bbb] text-[15px] px-[22px] py-[7px] rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-[#d3e2f2] text-slate-500 hover:text-slate-800 rounded transition-colors cursor-pointer"
            title="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

      </div>
    </div>
  );
};
