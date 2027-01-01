import React, { useState, useEffect, useMemo } from 'react';
import { X, ChevronRight, Languages, Star } from 'lucide-react';
import { Clause, FolderNode } from '../../types';
import { formatTimestampRu } from '../../services/firebaseService';
import { extractClauseVariablesFromClause, findOrphanedQuestions } from '../../utils/clauseFields';
import { getHierarchicalNumber, isClauseTitleVisible } from '../../utils/numbering';
import { useEscapeKey } from '../../hooks/ui/useEscapeKey';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ClauseQuestionsModal } from './ClauseQuestionsModal';
import { DslConditionBuilderModal } from './DslConditionBuilderModal';
import {
  BodyField,
  EMPTY_CLAUSE_FORM,
  ClauseForm,
  buildClauseForSave,
  clauseNameFor,
  createNewClauseDraft,
  formFromClause,
  isInColumns,
  type TargetMode,
} from './clauseEditor/clauseFormModel';
import { useClauseTextEditing } from './clauseEditor/useClauseTextEditing';
import { EditorToolbar } from './clauseEditor/EditorToolbar';
import { ClauseSheet } from './clauseEditor/ClauseSheet';
import { FieldQuestions } from './clauseEditor/FieldQuestions';
import { FolderPicker } from './clauseEditor/FolderPicker';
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

interface Draft {
  form: ClauseForm;
  tags: string;
  keywords: string;
}

const labelCls = 'block text-[12px] font-medium text-slate-600 mb-1';
const fieldCls =
  'w-full px-3 bg-white border border-[#E6EAF0] rounded-lg text-[13px] text-[#111827] placeholder:text-slate-400 focus:outline-hidden focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors';
const inputCls = `${fieldCls} h-9`;
const sectionCls = 'py-4 border-t border-[#E6EAF0]';
const checkboxCls = 'h-4 w-4 shrink-0 accent-[#2563EB] cursor-pointer';

const Checkbox: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 text-[13px] text-slate-700 cursor-pointer select-none">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className={checkboxCls} />
    <span>{label}</span>
  </label>
);

/**
 * Редактор пункту (бібліотека або відкритий договір): текст займає головне місце,
 * налаштування — у колонці праворуч, на телефоні — в окремій вкладці.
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
  const [form, setForm] = useState<ClauseForm>(EMPTY_CLAUSE_FORM);
  const [tagsInput, setTagsInput] = useState('');
  const [keywordsInput, setKeywordsInput] = useState('');
  const [savedDraft, setSavedDraft] = useState('');
  const [formInitKey, setFormInitKey] = useState(0);
  const [saveAlsoToLibrary, setSaveAlsoToLibrary] = useState(false);

  const [tab, setTab] = useState<'text' | 'settings'>('text');
  const [showEnglish, setShowEnglish] = useState(false);
  const [highlight, setHighlight] = useState(true);
  const [showTextError, setShowTextError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [isQuestionsModalOpen, setIsQuestionsModalOpen] = useState(false);
  const [isDslBuilderOpen, setIsDslBuilderOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | 'close' | 'removeEnglish' | 2 | 3>(null);

  const textEditing = useClauseTextEditing(form, setForm);
  const patch = (changes: Partial<ClauseForm>) => setForm((prev) => ({ ...prev, ...changes }));

  useEffect(() => {
    const draft: Draft = clause
      ? { form: formFromClause(clause), tags: (clause.tags || []).join(', '), keywords: (clause.keywords || []).join(', ') }
      : { form: createNewClauseDraft(targetMode, folders), tags: '', keywords: '' };
    setForm(draft.form);
    setTagsInput(draft.tags);
    setKeywordsInput(draft.keywords);
    setSavedDraft(JSON.stringify(draft));
    setShowEnglish(Boolean(clause?.titleEn || clause?.contentEn));
    setSaveAlsoToLibrary(false);
    setShowTextError(false);
    setConfirm(null);
    setTab('text');
    setFormInitKey((k) => k + 1);
    textEditing.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clause, isOpen, targetMode]);

  const isDirty = useMemo(
    () => isOpen && savedDraft !== '' && JSON.stringify({ form, tags: tagsInput, keywords: keywordsInput } satisfies Draft) !== savedDraft,
    [isOpen, savedDraft, form, tagsInput, keywordsInput]
  );

  const extractedVariables = useMemo(
    () => extractClauseVariablesFromClause(form),
    [form.titleRu, form.titleEn, form.contentRu, form.contentEn, form.titleUk, form.contentUk]
  );

  const orphanedQuestions = useMemo(
    () => findOrphanedQuestions(form.questions, extractedVariables),
    [form.questions, extractedVariables]
  );

  const requestClose = () => {
    if (isSaving) return;
    if (isDirty) setConfirm('close');
    else onClose();
  };
  useEscapeKey(requestClose, isOpen);

  const save = async () => {
    if (isSaving) return;
    if (!form.contentRu?.trim() && !form.contentEn?.trim()) {
      setShowTextError(true);
      setTab('text');
      setTimeout(() => textEditing.contentRuRef.current?.focus(), 0);
      return;
    }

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

  // Ctrl+S / Cmd+S. e.code: the key is the same in the Ukrainian layout
  const hasDialogOnTop = isQuestionsModalOpen || isDslBuilderOpen || confirm !== null;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.code !== 'KeyS') return;
      e.preventDefault();
      if (!hasDialogOnTop) void save();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The browser asks before the page is closed with unsaved text
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  if (!isOpen) return null;

  const isAdHocMode = targetMode === 'document' && (!clause || form.id?.startsWith('adhoc-'));
  const isNew = !clause;

  const heading = isNew
    ? (targetMode === 'document' ? 'Новий пункт договору' : 'Новий пункт')
    : targetMode === 'document' ? 'Редагування пункту в договорі' : 'Редагування пункту';
  const subtitle = targetMode === 'document'
    ? (isAdHocMode ? 'Індивідуальний пункт: є лише в цьому договорі' : 'Зміни лише в цьому договорі, бібліотека не зміниться')
    : isNew
      ? 'З\'явиться в бібліотеці після збереження'
      : [
          clause.rev ? `Версія ${clause.rev}` : '',
          clause.updatedBy || '',
          clause.updatedAt ? formatTimestampRu(clause.updatedAt) : '',
        ].filter(Boolean).join(' • ');

  // In the library a clause has no number of its own: the lines are shown as 1.1, 1.2…
  const clauseIndex = targetMode === 'document' ? documentClauses.findIndex((c) => c.id === form.id) : -1;
  const clauseNumber = form.hideNumber ? '' : (clauseIndex >= 0 && getHierarchicalNumber(documentClauses, clauseIndex)) || '1';

  const sheetProps = (titleField: 'titleRu' | 'titleEn', field: BodyField) => ({
    title: form[titleField] || '',
    onTitleChange: (title: string) => patch({ [titleField]: title }),
    isTitleHidden: form.showTitle === false,
    text: form[field] || '',
    onTextChange: (text: string) => patch({ [field]: text }),
    onFocus: () => textEditing.handleFocus(field),
    onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => textEditing.handleKeyDown(e, field),
    highlight,
    numbering: {
      clauseNum: clauseNumber,
      hasTitle: isClauseTitleVisible(form as Clause),
      disableAutoSubnumbers: form.noAutoSubnumbers,
      multiColumn: isInColumns(form, field),
    },
  });

  const removeEnglish = () => {
    setShowEnglish(false);
    textEditing.reset();
    if (form.titleEn || form.contentEn) patch({ titleEn: '', contentEn: '' });
  };

  const extraCount = [form.description, form.comments, form.rate, tagsInput, keywordsInput].filter((v) => v?.trim()).length
    + Object.keys(form.attributes || {}).length;

  const tabCls = (active: boolean) =>
    `flex-1 h-10 text-[13.5px] font-semibold border-b-2 cursor-pointer ${active ? 'border-[#2563EB] text-[#1D4ED8]' : 'border-transparent text-slate-500'}`;

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[2px] flex items-center justify-center sm:p-4 font-ui-sans">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clause-editor-heading"
        className="bg-[#F7F9FC] sm:rounded-2xl w-full max-w-[1440px] h-full shadow-[0_20px_60px_rgba(15,23,42,0.16)] sm:border border-[#E6EAF0] flex flex-col overflow-hidden text-[#111827]"
      >
        <div className="bg-white border-b border-[#E6EAF0] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="clause-editor-heading" className="text-[16px] font-bold leading-tight truncate">{heading}</h2>
            {subtitle && <p className="text-[12px] text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="p-2 hover:bg-[#F7F9FC] text-slate-500 hover:text-[#111827] rounded-lg transition-colors cursor-pointer shrink-0"
            title="Закрити (Esc)"
            aria-label="Закрити"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div role="tablist" className="lg:hidden flex bg-white border-b border-[#E6EAF0] shrink-0">
          <button type="button" role="tab" aria-selected={tab === 'text'} onClick={() => setTab('text')} className={tabCls(tab === 'text')}>
            Текст
          </button>
          <button type="button" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')} className={tabCls(tab === 'settings')}>
            Налаштування
            {orphanedQuestions.length > 0 && <span className="inline-block w-2 h-2 ml-1.5 rounded-full bg-amber-500" title="Є питання про поля, яких немає в тексті" />}
          </button>
        </div>

        <form
          id="clause-form"
          noValidate
          onSubmit={(e) => { e.preventDefault(); void save(); }}
          className="flex-1 min-h-0 flex"
        >
          {/* Текст */}
          <div className={`flex-1 min-w-0 overflow-y-auto ${tab === 'text' ? '' : 'hidden lg:block'}`}>
            <div className="min-h-full flex flex-col gap-3 p-3 sm:p-5">
              <div className="sticky top-0 z-20 -mt-3 pt-3 sm:-mt-5 sm:pt-5 bg-[#F7F9FC]">
                <EditorToolbar
                  actions={{
                    ...textEditing.actions,
                    openDslBuilder: () => setIsDslBuilderOpen(true),
                    setColumns: (columns) => {
                      if (columns !== 1 && textEditing.columnsReplaceText()) setConfirm(columns);
                      else textEditing.setColumns(columns);
                    },
                  }}
                  highlight={highlight}
                  onHighlightChange={setHighlight}
                  documentClauses={documentClauses}
                  currentClauseId={form.id}
                />
              </div>

              <div className={`flex-1 grid gap-3 ${showEnglish ? 'xl:grid-cols-2' : ''}`}>
                <ClauseSheet
                  {...sheetProps('titleRu', 'contentRu')}
                  language={showEnglish ? 'Українська' : undefined}
                  titlePlaceholder="Заголовок пункту"
                  textPlaceholder="Введіть текст пункту. Кожен новий рядок — окремий підпункт."
                  textareaRef={textEditing.contentRuRef}
                  error={showTextError && !form.contentRu?.trim() && !form.contentEn?.trim() ? 'Додайте текст пункту, щоб зберегти його' : undefined}
                />
                {showEnglish && (
                  <ClauseSheet
                    {...sheetProps('titleEn', 'contentEn')}
                    language="Англійська"
                    onRemove={() => (form.titleEn?.trim() || form.contentEn?.trim() ? setConfirm('removeEnglish') : removeEnglish())}
                    titlePlaceholder="Заголовок англійською"
                    textPlaceholder="Введіть текст пункту англійською"
                    textareaRef={textEditing.contentEnRef}
                  />
                )}
              </div>

              {!showEnglish && (
                <button
                  type="button"
                  onClick={() => setShowEnglish(true)}
                  className="self-start h-8 px-2.5 flex items-center gap-1.5 rounded-lg text-[12.5px] font-semibold text-slate-600 hover:text-[#1D4ED8] hover:bg-[#EEF4FF] cursor-pointer"
                >
                  <Languages className="w-4 h-4" />
                  Додати переклад англійською
                </button>
              )}
            </div>
          </div>

          {/* Налаштування */}
          <aside
            aria-label="Налаштування пункту"
            className={`w-full lg:w-[340px] shrink-0 overflow-y-auto bg-white lg:border-l border-[#E6EAF0] px-4 sm:px-5 ${tab === 'settings' ? '' : 'hidden lg:block'}`}
          >
            <div className="py-4 space-y-3">
              <div>
                <label htmlFor="clause-name-input" className={labelCls}>Назва в бібліотеці</label>
                <div className="flex gap-2">
                  <input
                    id="clause-name-input"
                    type="text"
                    value={form.name || ''}
                    onChange={(e) => patch({ name: e.target.value })}
                    className={`${inputCls} min-w-0 font-medium`}
                    placeholder={clauseNameFor(form) || 'Як у заголовку'}
                  />
                  <button
                    type="button"
                    aria-pressed={Boolean(form.isFavorite)}
                    aria-label="Вибране"
                    title={form.isFavorite ? 'Прибрати з вибраного' : 'Додати до вибраного'}
                    onClick={() => patch({ isFavorite: !form.isFavorite })}
                    className={`w-9 h-9 shrink-0 flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                      form.isFavorite ? 'bg-[#FFFBEB] border-[#FDE68A]' : 'bg-white border-[#E6EAF0] hover:bg-[#F7F9FC]'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${form.isFavorite ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-slate-400'}`} />
                  </button>
                </div>
              </div>
              <FolderPicker
                folders={folders}
                folderId={form.folderId}
                category={form.category}
                onSelectFolder={(folder) => patch(folder ? { category: folder.name, folderId: folder.id } : { folderId: '' })}
                onSelectCategory={(category) => patch({ category })}
              />
            </div>

            <div className={sectionCls}>
              <FieldQuestions
                fields={extractedVariables}
                questions={form.questions || []}
                orphaned={orphanedQuestions}
                onChange={(questions) => patch({ questions })}
                onOpenQuestions={() => setIsQuestionsModalOpen(true)}
              />
            </div>

            <div className={`${sectionCls} space-y-2.5`}>
              <h3 className="text-[13px] font-bold">Вигляд у договорі</h3>
              <Checkbox label="Показувати заголовок" checked={form.showTitle !== false} onChange={(showTitle) => patch({ showTitle })} />
              <Checkbox label="Показувати номер пункту" checked={!form.hideNumber} onChange={(shown) => patch({ hideNumber: !shown })} />
              <Checkbox label="Нумерувати підпункти (1.1, 1.2…)" checked={!form.noAutoSubnumbers} onChange={(on) => patch({ noAutoSubnumbers: !on })} />
            </div>

            <div className={sectionCls}>
              <label htmlFor="clause-condition-input" className="block text-[13px] font-bold mb-1.5">Умова включення</label>
              <input
                id="clause-condition-input"
                type="text"
                value={form.conditionRule || ''}
                onChange={(e) => patch({ conditionRule: e.target.value })}
                placeholder="Напр. [Тип] == 'поставка'"
                className={inputCls}
              />
              <p className="text-[12px] text-slate-500 mt-1.5 leading-relaxed">Якщо порожньо, пункт є в договорі завжди.</p>
            </div>

            <details className={`${sectionCls} group`}>
              <summary className="flex items-center gap-1.5 text-[13px] font-bold cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <ChevronRight className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-90" />
                Додатково
                {extraCount > 0 && <span className="font-medium text-slate-500">· заповнено: {extraCount}</span>}
              </summary>
              <div className="pt-3 space-y-3">
                <div>
                  <label htmlFor="clause-description-input" className={labelCls}>Опис призначення</label>
                  <input
                    id="clause-description-input"
                    type="text"
                    value={form.description || ''}
                    onChange={(e) => patch({ description: e.target.value })}
                    placeholder="Для чого цей пункт"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="clause-tags-input" className={labelCls}>Теги (через кому)</label>
                  <input
                    id="clause-tags-input"
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="поставка, відповідальність"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="clause-keywords-input" className={labelCls}>Ключові слова (через кому)</label>
                  <input
                    id="clause-keywords-input"
                    type="text"
                    value={keywordsInput}
                    onChange={(e) => setKeywordsInput(e.target.value)}
                    placeholder="неустойка, пеня"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="clause-comments-input" className={labelCls}>Внутрішні коментарі юриста</label>
                  <textarea
                    id="clause-comments-input"
                    value={form.comments || ''}
                    onChange={(e) => patch({ comments: e.target.value })}
                    placeholder="Коли застосовувати, на що звернути увагу"
                    rows={3}
                    className={`${fieldCls} py-2 resize-y leading-relaxed`}
                  />
                </div>
                <AttributesSection
                  key={formInitKey}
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
                <div>
                  <label htmlFor="clause-rate-input" className={labelCls}>Оцінка (для обміну XML)</label>
                  <input
                    id="clause-rate-input"
                    type="text"
                    value={form.rate || ''}
                    onChange={(e) => patch({ rate: e.target.value })}
                    placeholder="Напр. 5"
                    className={inputCls}
                  />
                </div>
              </div>
            </details>
          </aside>
        </form>

        <div className="bg-white border-t border-[#E6EAF0] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-2.5 shrink-0">
          <div className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            {targetMode === 'document' && onSaveToLibrary && (
              <Checkbox label="Зберегти також у бібліотеку" checked={saveAlsoToLibrary} onChange={setSaveAlsoToLibrary} />
            )}
            {isDirty && <span className="text-[12.5px] text-slate-500">Є незбережені зміни</span>}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              disabled={isSaving}
              className="h-9 px-4 bg-white hover:bg-[#F7F9FC] text-slate-700 border border-[#D5DCE6] text-[13px] font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Скасувати
            </button>
            <button
              type="submit"
              form="clause-form"
              disabled={isSaving}
              title="Зберегти (Ctrl+S)"
              className="h-9 px-5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold text-[13px] rounded-lg transition-colors cursor-pointer"
            >
              {isSaving ? 'Збереження…' : 'Зберегти'}
            </button>
          </div>
        </div>
      </div>

      <ClauseQuestionsModal
        isOpen={isQuestionsModalOpen}
        onClose={() => setIsQuestionsModalOpen(false)}
        questions={form.questions || []}
        availableVariables={extractedVariables}
        onSave={(questions) => patch({ questions })}
        clauseName={clauseNameFor(form)}
      />

      <DslConditionBuilderModal
        isOpen={isDslBuilderOpen}
        onClose={() => setIsDslBuilderOpen(false)}
        availableVariables={extractedVariables}
        initialSelectedText={textEditing.selectedText()}
        onInsert={(dslText) => textEditing.formatText(dslText, '')}
      />

      {confirm === 'close' && (
        <ConfirmDialog
          title="Закрити без збереження?"
          text="Зміни в цьому пункті буде втрачено."
          confirmLabel="Не зберігати"
          cancelLabel="Продовжити редагування"
          onCancel={() => setConfirm(null)}
          onConfirm={onClose}
        />
      )}
      {confirm === 'removeEnglish' && (
        <ConfirmDialog
          title="Прибрати переклад?"
          text="Англійський заголовок і текст цього пункту буде видалено."
          confirmLabel="Прибрати"
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); removeEnglish(); }}
        />
      )}
      {(confirm === 2 || confirm === 3) && (
        <ConfirmDialog
          title="Замінити текст реквізитами?"
          text={`Замість поточного тексту буде шаблон реквізитів і підписів на ${confirm} колонки.`}
          confirmLabel="Замінити"
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); textEditing.setColumns(confirm); }}
        />
      )}
    </div>
  );
};
