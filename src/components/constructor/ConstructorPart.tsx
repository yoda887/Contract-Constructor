import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Circle, CircleCheck, FileUp, FolderOpen, Layers, Link2, Loader2, Lock, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import type { ContractManager } from '../../hooks/useContractManager';
import type { TemplateSaveStatus } from '../../hooks/template/useTemplateEditor';
import { questionnaireLink } from '../../hooks/ui/useAppRoute';
import { Clause, SampleTemplate } from '../../types';
import { toMillis } from '../../services/firebaseService';
import { downloadDocx } from '../../services/documentActions';
import { ClauseLibrary } from '../clause/ClauseLibrary';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ContractConflictBanner } from '../common/ContractConflictBanner';
import { DocumentTable } from '../common/DocumentTable';
import { HomeLayout, type AppPart } from '../common/HomeLayout';
import type { InsertPosition } from '../common/InsertPositionMenu';
import { ModalLoading } from '../common/ModalLoading';
import { PaperPane } from '../common/PaperPane';
import type { UserMenuProps } from '../common/UserMenu';
import { WorkspaceHeader } from '../common/WorkspaceHeader';
import { InsertClauseModal, InsertClauseSettings } from '../modals/InsertClauseModal';
import { FillingView } from '../questionnaire/FillingView';
import { DocumentOutlineSidebar } from '../workspace/DocumentOutlineSidebar';
import { TemplateCanvas } from './TemplateCanvas';

const loadClauseEditModal = () => import('../modals/ClauseEditModal');
const ClauseEditModal = lazy(() => loadClauseEditModal().then((m) => ({ default: m.ClauseEditModal })));
const DocxImportModal = lazy(() => import('../modals/DocxImportModal').then((m) => ({ default: m.DocxImportModal })));
const XmlImportModal = lazy(() => import('../modals/XmlImportModal').then((m) => ({ default: m.XmlImportModal })));

export type ConstructorScreen = 'home' | 'template';
type TemplateTab = 'text' | 'questionnaire' | 'preview';

interface ConstructorPartProps {
  manager: ContractManager;
  userMenu: UserMenuProps;
  screen: ConstructorScreen;
  onScreenChange: (screen: ConstructorScreen) => void;
  onPartChange: (part: AppPart) => void;
  onOpenTrash: () => void;
  onExportXml: () => void;
}

const SECTIONS = [
  { id: 'templates', label: 'Шаблони', hint: 'Натисніть на шаблон, щоб змінити його текст і питання анкети', icon: Layers },
  { id: 'library', label: 'Бібліотека пунктів', icon: FolderOpen },
] as const;

const TABS = [
  { id: 'text', label: 'Текст шаблону' },
  { id: 'questionnaire', label: 'Перевірка анкети' },
  { id: 'preview', label: 'Перегляд' },
] as const;

const SAVE_STATUS: Record<TemplateSaveStatus, { label: string; className: string; icon: React.ReactNode }> = {
  new: { label: 'Ще не збережено', className: 'text-amber-700', icon: <Circle className="w-2.5 h-2.5 fill-amber-500 text-amber-500 shrink-0" /> },
  dirty: { label: 'Є незбережені зміни', className: 'text-amber-700', icon: <Circle className="w-2.5 h-2.5 fill-amber-500 text-amber-500 shrink-0" /> },
  saving: { label: 'Збереження…', className: 'text-[#2563EB]', icon: <Loader2 className="w-3.5 h-3.5 text-[#2563EB] animate-spin shrink-0" /> },
  saved: { label: 'Збережено', className: 'text-slate-500', icon: <CircleCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" /> },
  readonly: { label: 'Лише читання', className: 'text-slate-500', icon: <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" /> },
};

/** Building templates: the text, the rules, the questions, and trying the questionnaire out. */
export const ConstructorPart: React.FC<ConstructorPartProps> = ({
  manager, userMenu, screen, onScreenChange, onPartChange, onOpenTrash, onExportXml,
}) => {
  const { templates, clauses, folders, showToast, templateEditor: editor } = manager;
  const { trial, template } = editor;
  const { canWrite } = userMenu;

  const [section, setSection] = useState<'templates' | 'library'>('templates');
  const [tab, setTab] = useState<TemplateTab>('text');
  /** Opening another template while this one has unsaved changes waits for an answer. */
  const [pendingOpen, setPendingOpen] = useState<(() => void) | null>(null);
  const [showDocxImport, setShowDocxImport] = useState(false);
  const [showXmlImport, setShowXmlImport] = useState(false);
  const [editTarget, setEditTarget] = useState<'library' | 'document'>('document');
  const [clauseToInsert, setClauseToInsert] = useState<Clause | null>(null);
  const [place, setPlace] = useState<{ position: InsertPosition; relativeToClauseId?: string }>({ position: 'end' });

  // The clause editor is opened often: fetch its chunk in the background once the app is idle
  useEffect(() => {
    const timer = window.setTimeout(() => void loadClauseEditModal().catch(() => {}), 3000);
    return () => window.clearTimeout(timer);
  }, []);

  const showTab = (next: TemplateTab) => {
    if (next !== 'text') trial.refresh();
    setTab(next);
  };

  const openTemplate = (open: () => void) => {
    const go = () => {
      open();
      setTab('text');
      onScreenChange('template');
    };
    if (editor.hasUnsavedWork) setPendingOpen(() => go);
    else go();
  };

  const editClause = (target: 'library' | 'document', clause: Clause | null) => {
    manager.setClauseToEdit(clause);
    setEditTarget(target);
    manager.setShowEditModal(true);
  };

  const libraryProps: React.ComponentProps<typeof ClauseLibrary> = {
    clauses,
    folders,
    selectedCategory: manager.selectedCategory,
    onSelectCategory: manager.setSelectedCategory,
    selectedFolderId: manager.selectedFolderId,
    onSelectFolder: manager.setSelectedFolderId,
    expandedFolderIds: manager.expandedFolderIds,
    onToggleExpandFolder: (id) =>
      manager.setExpandedFolderIds((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id])),
    searchQuery: manager.searchQuery,
    onSearchChange: manager.setSearchQuery,
    onlyFavorites: manager.onlyFavorites,
    onToggleOnlyFavorites: () => manager.setOnlyFavorites(!manager.onlyFavorites),
    onEditClause: (clause) => editClause('library', clause),
    onDeleteClause: manager.handleDeleteClauseFromLibrary,
  };

  const insertClause = (clause: Clause, adaptedVariables: Record<string, string>, settings: InsertClauseSettings) => {
    editor.setDocument((prev) => ({ ...prev, customVariables: { ...prev.customVariables, ...adaptedVariables } }));

    const isLinked = settings.isLinkedToLibrary !== false;
    const fallbackContent = clause.contentRu || clause.contentEn || clause.contentUk || '';
    // As when inserting in Word: language, title (capitals), numbering and level are chosen in the window
    const useEn = settings.language === 'en' && Boolean(clause.titleEn || clause.contentEn);
    const up = (t: string) => (settings.upperTitle ? t.toUpperCase() : t);
    const titleMain = useEn ? (clause.titleEn || clause.titleRu || '') : (clause.titleRu || '');
    editor.handleAddClauseToDocument(
      {
        ...clause,
        titleRu: settings.showTitle ? up(titleMain) : '',
        titleUk: settings.showTitle ? up(clause.titleUk || titleMain) : '',
        titleEn: settings.showTitle ? up(clause.titleEn || titleMain) : '',
        contentRu: useEn ? (clause.contentEn || fallbackContent) : (clause.contentRu || fallbackContent),
        contentEn: clause.contentEn || fallbackContent,
        level: settings.level ? settings.level - 1 : clause.level,
        showTitle: settings.showTitle && Boolean(titleMain.trim()),
        hideNumber: !settings.showNumbering,
        isLinkedToLibrary: isLinked,
        libraryClauseId: isLinked ? clause.id : undefined,
        isAdHoc: !isLinked,
      },
      undefined,
      settings.relativeToClauseId || place.relativeToClauseId,
      settings.position || place.position
    );
  };

  const copyLink = async () => {
    if (!template) return;
    if (editor.status === 'new') {
      showToast('Спочатку збережіть шаблон: анкета відкриває збережену версію');
      return;
    }
    const link = questionnaireLink(template.id);
    try {
      await navigator.clipboard.writeText(link);
      showToast('Посилання на анкету скопійовано');
    } catch {
      showToast(`Посилання на анкету: ${link}`);
    }
  };

  const isEditing = screen === 'template' && template !== null;
  const shownDocument = tab === 'text' ? editor.document : trial.document;

  return (
    <>
      {isEditing ? (
        <>
          <WorkspaceHeader
            title={
              <input
                type="text"
                value={template.name}
                readOnly={!canWrite}
                onChange={(e) => editor.updateInfo({ name: e.target.value })}
                aria-label="Назва шаблону"
                title="Назва шаблону"
                placeholder="Назва шаблону"
                className="min-w-0 flex-1 max-w-[520px] h-9 -ml-2 px-2 rounded-lg border border-transparent hover:border-[#D5DCE6] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 focus:outline-none bg-transparent text-[16px] sm:text-[18px] font-bold text-[#111827] tracking-tight truncate"
              />
            }
            onBack={() => onScreenChange('home')}
            backTitle="До списку шаблонів"
            status={SAVE_STATUS[editor.status]}
            primary={canWrite && (
              <button
                type="button"
                onClick={() => void editor.save()}
                disabled={editor.status === 'saved' || editor.status === 'saving' || editor.conflict !== null}
                className="h-9 px-3.5 sm:px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-default text-white rounded-lg text-[13px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Зберегти
              </button>
            )}
            menuItems={[
              { label: 'Посилання на анкету', icon: Link2, action: () => void copyLink() },
              { label: 'Аудит шаблону', icon: ShieldCheck, action: () => manager.handleRunAudit(shownDocument) },
            ]}
            onDownloadDocx={(options) => void downloadDocx(shownDocument, options, showToast)}
            tabs={TABS}
            activeTab={tab}
            onTabChange={showTab}
            userMenu={userMenu}
          />

          {editor.conflict && (
            <ContractConflictBanner
              kind="template"
              conflict={editor.conflict}
              onTakeRemote={editor.conflictActions.takeRemote}
              onOverwrite={editor.conflictActions.overwrite}
              onSaveCopy={editor.conflictActions.saveCopy}
            />
          )}

          {tab === 'text' ? (
            <TemplateCanvas
              editor={editor}
              library={libraryProps}
              onEditClause={(clause) => editClause('document', clause)}
              onCreateClause={(position = 'end', relativeToClauseId) => {
                setPlace({ position, relativeToClauseId });
                editClause('document', null);
              }}
              onInsertClause={(clause, position = 'end', relativeToClauseId) => {
                setPlace({ position, relativeToClauseId });
                setClauseToInsert(clause);
              }}
              showToast={showToast}
            />
          ) : tab === 'questionnaire' ? (
            <FillingView
              isTrial
              document={trial.document}
              qaAnswers={trial.qaAnswers}
              onAnswerChange={trial.handleQaAnswerChange}
              onVariableChange={trial.handleVariableChange}
              onUpdateDocument={trial.setDocument}
              showToast={showToast}
              notice={
                <div className="shrink-0 px-4 sm:px-5 py-2.5 bg-[#F5F8FF] border-b border-[#DBEAFE] flex items-center justify-between gap-3 text-[12.5px] text-[#1E3A8A]">
                  <span>Так анкету побачить той, хто заповнює. Ці відповіді не потрапляють у шаблон.</span>
                  <button
                    type="button"
                    onClick={trial.clear}
                    className="shrink-0 inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Очистити
                  </button>
                </div>
              }
            />
          ) : (
            <main className="flex-1 min-h-0 flex overflow-hidden">
              <PaperPane document={trial.document} onVariableChange={trial.handleVariableChange} />
              <aside className="hidden lg:flex w-[268px] shrink-0 border-l border-[#E6EAF0] bg-white">
                <DocumentOutlineSidebar document={trial.document} title="Структура документа" includeDisabled={false} className="w-full" />
              </aside>
            </main>
          )}
        </>
      ) : (
        <HomeLayout<'templates' | 'library'>
          part="constructor"
          onPartChange={onPartChange}
          sections={SECTIONS}
          section={section}
          onSectionChange={setSection}
          trashCount={manager.deletedFolders.length + manager.deletedClauses.length + manager.deletedTemplates.length}
          onOpenTrash={onOpenTrash}
          goBack={template && (editor.hasUnsavedWork || section === 'library')
            ? { label: 'До шаблону', title: `Повернутися до шаблону «${template.name}»`, onClick: () => onScreenChange('template') }
            : undefined}
          isFullHeight={section === 'library'}
          userMenu={userMenu}
        >
          {section === 'library' ? (
            <div className="flex-1 min-h-[420px] bg-white border border-[#E6EAF0] rounded-xl p-3.5 flex flex-col overflow-hidden">
              <ClauseLibrary
                {...libraryProps}
                wide
                onCreateFolder={manager.handleCreateFolder}
                onRenameFolder={manager.handleRenameFolder}
                onDeleteFolder={manager.handleDeleteFolderCascade}
                onReorderLibraryClause={manager.handleReorderLibraryClause}
                onOpenNewClauseModal={() => editClause('library', null)}
                onOpenXmlImportModal={() => setShowXmlImport(true)}
                onExportXml={onExportXml}
              />
            </div>
          ) : (
            <DocumentTable
              icon={Layers}
              detailsLabel="Категорія"
              sizeLabel="Обсяг"
              searchPlaceholder="Пошук шаблонів..."
              emptyText="Шаблонів поки немає. Створіть новий або імпортуйте договір із Word."
              rows={templates.map((t) => ({
                id: t.id,
                title: t.name || 'Без назви',
                details: t.category || '',
                size: `${t.clauses?.length || t.clauseIds?.length || 0} п.`,
                updatedAt: toMillis(t.updatedAt) ?? 0,
                isOpen: editor.hasUnsavedWork && template?.id === t.id,
                // The template with unsaved changes opens with them
                open: () => (editor.hasUnsavedWork && template?.id === t.id ? onScreenChange('template') : openTemplate(() => editor.open(t))),
                remove: canWrite ? () => void manager.handleDeleteTemplate(t.id) : undefined,
              }))}
              actions={canWrite && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDocxImport(true)}
                    className="h-10 px-4 bg-white hover:bg-[#F5F8FF] border border-[#BFDBFE] text-[#2563EB] rounded-lg text-[13.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap flex-1"
                  >
                    <FileUp className="w-4 h-4" />
                    Імпорт із Word
                  </button>
                  <button
                    type="button"
                    onClick={() => openTemplate(() => editor.openNew())}
                    className="h-10 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-[13.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap flex-1"
                  >
                    <Plus className="w-4 h-4 stroke-[2.2]" />
                    Новий шаблон
                  </button>
                </>
              )}
            />
          )}
        </HomeLayout>
      )}

      {manager.showEditModal && (
        <Suspense fallback={<ModalLoading />}>
          <ClauseEditModal
            isOpen
            onClose={() => manager.setShowEditModal(false)}
            clause={manager.clauseToEdit}
            folders={folders}
            targetMode={editTarget}
            documentClauses={editor.document.clauses}
            onSave={
              editTarget === 'document'
                ? (saved) => editor.handleSaveClauseToDocument(saved, place.relativeToClauseId, place.position)
                : manager.handleSaveClauseToLibrary
            }
            onSaveToLibrary={manager.handleSaveClauseToLibrary}
          />
        </Suspense>
      )}

      <InsertClauseModal
        isOpen={clauseToInsert !== null}
        clause={clauseToInsert}
        document={editor.document}
        selectedClauseId={place.relativeToClauseId || editor.selectedClauseId}
        initialPosition={place.position}
        onClose={() => setClauseToInsert(null)}
        onInsert={insertClause}
      />

      {showDocxImport && (
        <Suspense fallback={<ModalLoading />}>
          <DocxImportModal
            isOpen
            onClose={() => setShowDocxImport(false)}
            onSaveAsTemplate={(tpl) => void manager.handleSaveTemplate(tpl)}
            onOpenInConstructor={(tpl: SampleTemplate) => openTemplate(() => editor.openNew(tpl))}
          />
        </Suspense>
      )}

      {showXmlImport && (
        <Suspense fallback={<ModalLoading />}>
          <XmlImportModal isOpen onClose={() => setShowXmlImport(false)} showToast={showToast} />
        </Suspense>
      )}

      {pendingOpen && template && (
        <ConfirmDialog
          title="Відкрити без збереження?"
          text={`У шаблоні «${template.name}» є незбережені зміни. Якщо відкрити інший, вони зникнуть.`}
          confirmLabel="Відкрити без збереження"
          cancelLabel="Повернутися до шаблону"
          onCancel={() => { setPendingOpen(null); onScreenChange('template'); }}
          onConfirm={() => { setPendingOpen(null); pendingOpen(); }}
        />
      )}
    </>
  );
};
