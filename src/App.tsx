import React, { useState, useEffect, lazy, Suspense } from 'react';
import { AlertTriangle, LayoutGrid, ListTree, X } from 'lucide-react';
import { useContractManager } from './hooks/useContractManager';
import { Header, WorkspaceTab } from './components/common/Header';
import { ToastContainer } from './components/common/ToastContainer';
import { AuditModal } from './components/common/AuditModal';
import { ClauseLibrary } from './components/clause/ClauseLibrary';
import { TemplateClauseEditor } from './components/constructor/TemplateClauseEditor';
import { ContractPaper } from './components/common/ContractPaper';
import { DashboardView, type DashboardSection } from './components/workspace/DashboardView';
import { DocumentOutlineSidebar } from './components/workspace/DocumentOutlineSidebar';
import { QuestionnaireStepperView } from './components/workspace/QuestionnaireStepperView';
import { DocumentPreviewView } from './components/workspace/DocumentPreviewView';
import { SuccessView } from './components/workspace/SuccessView';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import type { DownloadOptions } from './components/common/DownloadMenu';
import { InsertClauseModal, InsertClauseSettings } from './components/modals/InsertClauseModal';
import { ConflictModal } from './components/modals/ConflictModal';
import { ContractConflictBanner } from './components/common/ContractConflictBanner';
import { LoginScreen } from './components/auth/LoginScreen';
import { useAuth } from './contexts/AuthContext';
import { Clause, SampleTemplate } from './types';
import { ModalLoading } from './components/common/ModalLoading';
import { downloadBlob } from './utils/download';
import { PREVIEW_STEP } from './utils/contractSteps';
import { copyDocumentToClipboard, printDocument } from './services/documentTextService';

const loadDocxExport = () => import('./services/exportService');

// Modals that are opened rarely (or pull heavy libraries such as mammoth for DOCX import)
// are loaded on first open instead of being part of the main bundle.
const loadClauseEditModal = () => import('./components/modals/ClauseEditModal');
const ClauseEditModal = lazy(() => loadClauseEditModal().then((m) => ({ default: m.ClauseEditModal })));
const DocxImportModal = lazy(() => import('./components/modals/DocxImportModal').then((m) => ({ default: m.DocxImportModal })));
const XmlImportModal = lazy(() => import('./components/modals/XmlImportModal').then((m) => ({ default: m.XmlImportModal })));
const ApiAccessModal = lazy(() => import('./components/modals/ApiAccessModal').then((m) => ({ default: m.ApiAccessModal })));
const MigrationModal = lazy(() => import('./components/modals/MigrationModal').then((m) => ({ default: m.MigrationModal })));
const TrashModal = lazy(() => import('./components/modals/TrashModal').then((m) => ({ default: m.TrashModal })));

type AppScreen = 'dashboard' | 'workspace' | 'success';

export default function App() {
  const { user, isAuthReady, isOwnerAdmin, isAuthorized, accessRole, logout } = useAuth();
  const canWrite = accessRole === 'owner' || accessRole === 'read_write';

  const {
    setActiveMainMode,
    templates,
    selectedTemplateId,
    selectedClauseId,
    setSelectedClauseId,
    document,
    setDocument,
    folders,
    deletedFolders,
    clauses,
    deletedClauses,
    schemaWarning,
    activeConflict,
    setActiveConflict,
    handleResolveConflictTakeRemote,
    handleResolveConflictOverwrite,
    handleResolveConflictSaveCopy,
    selectedFolderId,
    setSelectedFolderId,
    selectedCategory,
    setSelectedCategory,
    expandedFolderIds,
    setExpandedFolderIds,
    searchQuery,
    setSearchQuery,
    onlyFavorites,
    setOnlyFavorites,
    draftingTab,
    setDraftingTab,
    qaAnswers,
    toastMessage,
    showToast,
    showEditModal,
    setShowEditModal,
    clauseToEdit,
    setClauseToEdit,
    showAuditModal,
    setShowAuditModal,
    auditResult,
    handleRunAudit,
    handleApplyTemplate,
    handleImportContract,
    handleQaAnswerChange,
    handleVariableChange,
    handleAddClauseToDocument,
    handleRemoveClauseFromDocument,
    handleChangeClauseLevel,
    handleToggleClauseTitle,
    handleReorderClause,
    handleMoveClause,
    handleSaveClauseToLibrary,
    handleSaveClauseToDocument,
    handleDeleteClauseFromLibrary,
    handleCreateFolder,
    handleRenameFolder,
    handleDeleteFolderCascade,
    handleReorderLibraryClause,
    handleRestoreTrashGroup,
    handlePurgeTrashItem,
    handlePurgeAllExpired,
    handleSaveTemplate,
    handleDeleteTemplate,
    handleSaveCurrentDocToActiveTemplate,
    handleConvertClauseToAdHoc,
    contracts,
    saveStatus,
    saveError,
    lastSavedAt,
    handleOpenContract,
    handleNewContract,
    handleDeleteContract,
    handleSaveContractNow,
    handleRetrySave,
    deletedContracts,
    deletedTemplates,
    contractConflict,
    handleContractConflictTakeRemote,
    handleContractConflictOverwrite,
    handleContractConflictSaveCopy,
    handleRestoreTrashDocument
  } = useContractManager(isAuthReady && isAuthorized, canWrite);

  // 5-screen navigation state
  const [appScreen, setAppScreen] = useState<AppScreen>('dashboard');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('constructor');
  const [dashboardSection, setDashboardSection] = useState<DashboardSection>('contracts');
  const [qaStep, setQaStep] = useState(0);
  // Side panel opened over the paper on screens too narrow to show it beside
  const [openPanel, setOpenPanel] = useState<'outline' | 'elements' | null>(null);

  // Modals visibility state
  const [confirmSaveTemplate, setConfirmSaveTemplate] = useState(false);
  const [showDocxImportModal, setShowDocxImportModal] = useState(false);
  const [showXmlImportModal, setShowXmlImportModal] = useState(false);
  const [showApiAccessModal, setShowApiAccessModal] = useState(false);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [showInsertClauseModal, setShowInsertClauseModal] = useState(false);
  const [clauseToInsert, setClauseToInsert] = useState<Clause | null>(null);
  const [editModalTarget, setEditModalTarget] = useState<'library' | 'document'>('document');

  const handleTabChange = (tab: WorkspaceTab) => {
    setWorkspaceTab(tab);
    setActiveMainMode(tab === 'qa' ? 'qa' : 'drafting');
    setOpenPanel(null);
  };

  const handleGoToStep = (step: number) => {
    if (step < PREVIEW_STEP) setQaStep(step);
    handleTabChange(step < PREVIEW_STEP ? 'qa' : 'preview');
  };

  /** Switches to the editor only if the contract was really opened (otherwise a toast explains why). */
  const openWorkspaceIf = async (opened: Promise<boolean>) => {
    if (!(await opened)) return;
    handleTabChange('constructor');
    setQaStep(0);
    setAppScreen('workspace');
  };

  /** "Создать договор": saves the contract itself (never the template) and confirms only a real save. */
  const handleCreateContract = async () => {
    if (!(await handleSaveContractNow())) return;
    setAppScreen((screen) => (screen === 'workspace' ? 'success' : screen));
  };

  const handleDownloadDocx = async (options: DownloadOptions = {}) => {
    try {
      const { exportDocumentToDocx } = await loadDocxExport();
      // By default the file contains exactly what the preview shows
      await exportDocumentToDocx(document, {
        exportAsContentControls: false,
        includeQuestionnairePage: false,
        includeDisabled: false,
        ...options,
      });
      showToast('Файл DOCX сформовано й завантажено');
    } catch (err) {
      console.error('DOCX Export Error:', err);
      showToast('Не вдалося сформувати DOCX');
    }
  };

  const handleCopyText = async () => {
    try {
      await copyDocumentToClipboard(document);
      showToast('Повний текст договору скопійовано в буфер обміну');
    } catch {
      showToast('Не вдалося скопіювати текст');
    }
  };

  const trashCount =
    deletedFolders.length +
    deletedClauses.length +
    deletedTemplates.length +
    deletedContracts.length;

  // The clause editor is opened often: fetch its chunk in the background once the app is idle,
  // so the first "edit" click does not wait for the network.
  useEffect(() => {
    if (!isAuthorized) return;
    const timer = window.setTimeout(() => {
      void loadClauseEditModal().catch(() => {});
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [isAuthorized]);


  const [targetPositionSettings, setTargetPositionSettings] = useState<{
    relativeToClauseId?: string;
    position: 'above' | 'below' | 'start' | 'end';
  }>({ position: 'end' });

  // Currently selected clause in document and its number
  const selectedClauseInDoc = selectedClauseId
    ? document.clauses.find(c => c.id === selectedClauseId) || null
    : null;

  const selectedClauseIndex = selectedClauseInDoc
    ? document.clauses.findIndex(c => c.id === selectedClauseInDoc.id)
    : -1;

  const selectedClauseNumber = selectedClauseIndex !== -1 ? selectedClauseIndex + 1 : null;

  // Trigger creating a new ad-hoc clause for document
  const handleStartCreateClause = (
    position: 'above' | 'below' | 'start' | 'end' = 'end',
    relativeToClauseId?: string
  ) => {
    setOpenPanel(null);
    setClauseToEdit(null);
    setTargetPositionSettings({ position, relativeToClauseId });
    setEditModalTarget('document');
    setShowEditModal(true);
  };

  // Add clause from library to document
  const handleToggleAddClause = (
    clause: Clause,
    position: 'above' | 'below' | 'start' | 'end' = 'end',
    relativeToClauseId?: string
  ) => {
    setOpenPanel(null);
    setClauseToInsert(clause);
    setTargetPositionSettings({ position, relativeToClauseId });
    setShowInsertClauseModal(true);
  };

  // Save ad-hoc clause created in ClauseEditModal
  const handleSaveAdHocClause = (savedClause: Clause) => {
    handleSaveClauseToDocument(
      savedClause,
      targetPositionSettings.relativeToClauseId,
      targetPositionSettings.position
    );
  };

  // Folder expand/collapse toggle
  const handleToggleExpandFolder = (folderId: string) => {
    setExpandedFolderIds(prev => 
      prev.includes(folderId) ? prev.filter(id => id !== folderId) : [...prev, folderId]
    );
  };

  // Export library clauses and folders to XML matching clauses.xml structure
  const handleExportXml = async () => {
    try {
      const { exportClausesToXml } = await import('./services/xmlImportService');
      const xml = exportClausesToXml(folders, clauses, { rootName: 'Boiler Plate' });
      downloadBlob(new Blob([xml], { type: 'application/xml;charset=utf-8' }), 'clauses.xml');
      showToast(`Експортовано пунктів: ${clauses.length} (clauses.xml)`);
    } catch (err) {
      console.error('XML Export Error:', err);
      showToast('Не вдалося експортувати XML');
    }
  };

  const handleConfirmInsertClause = (
    clause: Clause,
    adaptedVariables: Record<string, string>,
    settings: InsertClauseSettings
  ) => {
    // 1. Save adapted variables to document
    setDocument(prev => ({
      ...prev,
      customVariables: {
        ...prev.customVariables,
        ...adaptedVariables
      }
    }));

    // 2. Add clause with title formatting adjustments and linking configuration
    const isLinked = settings.isLinkedToLibrary !== false;
    const fallbackContent = clause.contentRu || clause.contentEn || clause.contentUk || '';

    // Как при вставке в Word: язык, заголовок (прописными), нумерация и уровень выбираются в окне вставки
    const useEn = settings.language === 'en' && Boolean(clause.titleEn || clause.contentEn);
    const up = (t: string) => (settings.upperTitle ? t.toUpperCase() : t);
    const titleMain = useEn ? (clause.titleEn || clause.titleRu || '') : (clause.titleRu || '');
    const modifiedClause: Clause = {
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
      isAdHoc: !isLinked
    };

    handleAddClauseToDocument(
      modifiedClause,
      undefined,
      settings.relativeToClauseId || targetPositionSettings.relativeToClauseId,
      settings.position || targetPositionSettings.position
    );
  };

  // DOCX Import handlers
  const handleImportSaveAsTemplate = (template: SampleTemplate, newClauses: Clause[]) => {
    const templateWithClauses: SampleTemplate = {
      ...template,
      clauses: newClauses,
      clauseIds: newClauses.map(c => c.id)
    };
    void handleSaveTemplate(templateWithClauses); // reports success or failure itself
  };

  const handleImportOpenInEditor = (...args: Parameters<typeof handleImportContract>) => {
    void openWorkspaceIf(handleImportContract(...args));
  };

  const documentClauseIds = document.clauses.map(c => c.id);

  if (!isAuthReady || !user || !isAuthorized) {
    return <LoginScreen />;
  }

  const userMenu = {
    userEmail: user.email,
    isOwnerAdmin,
    canWrite,
    onOpenApiAccessModal: () => setShowApiAccessModal(true),
    onOpenMigrationModal: () => setShowMigrationModal(true),
    onLogout: logout,
  };

  const openLibraryClauseEditor = (clause: Clause | null) => {
    setClauseToEdit(clause);
    setEditModalTarget('library');
    setShowEditModal(true);
  };

  const libraryProps = {
    clauses,
    folders,
    selectedCategory,
    onSelectCategory: setSelectedCategory,
    selectedFolderId,
    onSelectFolder: setSelectedFolderId,
    expandedFolderIds,
    onToggleExpandFolder: handleToggleExpandFolder,
    searchQuery,
    onSearchChange: setSearchQuery,
    onlyFavorites,
    onToggleOnlyFavorites: () => setOnlyFavorites(!onlyFavorites),
    onEditClause: openLibraryClauseEditor,
    onDeleteClause: handleDeleteClauseFromLibrary,
  };

  // Under these widths the panels open over the paper instead of standing beside it
  const panelClass = (panel: 'outline' | 'elements') =>
    openPanel === panel ? 'flex fixed inset-0 z-40 w-full pt-12' : 'hidden';
  const closePanelButton = (
    <button
      type="button"
      onClick={() => setOpenPanel(null)}
      aria-label="Закрити панель"
      className="absolute right-2 top-2 p-2 text-slate-500 hover:text-[#111827] cursor-pointer"
    >
      <X className="w-5 h-5" />
    </button>
  );

  return (
    <div className="h-screen overflow-hidden bg-[#F7F9FC] flex flex-col font-ui-sans text-[#111827] antialiased selection:bg-[#2563EB]/15 selection:text-[#111827]">
      {appScreen === 'dashboard' ? (
        <DashboardView
          section={dashboardSection}
          onSectionChange={setDashboardSection}
          contracts={contracts}
          templates={templates}
          currentContractId={document.id}
          // An untouched draft is not worth returning to
          openContractTitle={saveStatus === 'pristine' ? undefined : document.title}
          onReturnToContract={() => setAppScreen('workspace')}
          trashCount={trashCount}
          onOpenContract={(contractId) => openWorkspaceIf(handleOpenContract(contractId))}
          onNewContract={() => openWorkspaceIf(handleNewContract())}
          onDeleteContract={handleDeleteContract}
          onApplyTemplate={(tpl) => openWorkspaceIf(handleApplyTemplate(tpl))}
          onDeleteTemplate={handleDeleteTemplate}
          onImportDocx={() => setShowDocxImportModal(true)}
          onOpenTrashModal={() => setShowTrashModal(true)}
          userMenu={userMenu}
          library={
            <ClauseLibrary
              {...libraryProps}
              wide
              onCreateFolder={handleCreateFolder}
              onRenameFolder={handleRenameFolder}
              onDeleteFolder={handleDeleteFolderCascade}
              onReorderLibraryClause={handleReorderLibraryClause}
              onOpenNewClauseModal={() => openLibraryClauseEditor(null)}
              onOpenXmlImportModal={() => setShowXmlImportModal(true)}
              onExportXml={handleExportXml}
            />
          }
        />
      ) : appScreen === 'success' ? (
        <SuccessView
          document={document}
          onDownloadDocx={() => {
            void handleDownloadDocx();
          }}
          onCreateAnother={() => openWorkspaceIf(handleNewContract())}
          onBackToDashboard={() => setAppScreen('dashboard')}
        />
      ) : (
        <>
          <Header
            workspaceTab={workspaceTab}
            onTabChange={handleTabChange}
            onBackToDashboard={() => setAppScreen('dashboard')}
            document={document}
            // Only for a contract that has its template: the handler would otherwise fall back to the first one
            onSaveTemplate={
              templates.some((t) => t.id === selectedTemplateId) ? () => setConfirmSaveTemplate(true) : undefined
            }
            onDownloadDocx={(options) => {
              void handleDownloadDocx(options);
            }}
            onCopyText={() => {
              void handleCopyText();
            }}
            onPrint={printDocument}
            onRunAudit={handleRunAudit}
            {...userMenu}
            saveStatus={saveStatus}
            saveError={saveError}
            lastSavedAt={lastSavedAt}
            onRetrySave={handleRetrySave}
          />

          {contractConflict && (
            <ContractConflictBanner
              conflict={contractConflict}
              onTakeRemote={handleContractConflictTakeRemote}
              onOverwrite={handleContractConflictOverwrite}
              onSaveCopy={handleContractConflictSaveCopy}
            />
          )}

          {schemaWarning && (
            <div className="bg-amber-500 text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{schemaWarning}</span>
            </div>
          )}

          {workspaceTab === 'constructor' ? (
            <main className="flex-1 min-h-0 flex overflow-hidden bg-[#F7F9FC]">
              {/* Left Outline Sidebar (Screen 2) */}
              <aside
                aria-label="Структура договору"
                className={`${panelClass('outline')} xl:static xl:z-auto xl:flex xl:w-[248px] xl:pt-0 shrink-0 border-r border-[#E6EAF0] bg-white xl:overflow-hidden`}
              >
                {openPanel === 'outline' && closePanelButton}
                <DocumentOutlineSidebar
                  document={document}
                  className="w-full min-w-0"
                  selectedClauseId={selectedClauseId}
                  onSelectClause={(clauseId) => {
                    setSelectedClauseId(clauseId);
                    setOpenPanel(null);
                  }}
                  onRemoveClause={handleRemoveClauseFromDocument}
                  onAddClause={handleStartCreateClause}
                />
              </aside>

              {/* Center Editable Document Canvas */}
              <section className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#F7F9FC]">
                <div className="px-4 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-4 shrink-0 max-w-[884px] w-full mx-auto">
                  <div className="text-[12.5px] text-slate-500 truncate">
                    {selectedClauseInDoc && <span>Виділено пункт № {selectedClauseNumber}</span>}
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-[12px] text-slate-600">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={document.includeTitleInClause !== false}
                        onChange={(e) =>
                          setDocument((prev) => ({ ...prev, includeTitleInClause: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/30"
                      />
                      <span>Заголовки</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={Boolean(document.bilingual)}
                        onChange={(e) =>
                          setDocument((prev) => ({ ...prev, bilingual: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/30"
                      />
                      <span>UA/EN</span>
                    </label>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pb-8 pt-1">
                  <div className="max-w-[820px] mx-auto w-full">
                    <ContractPaper
                      variant="editor"
                      document={document}
                      selectedClauseId={selectedClauseId}
                      onSelectClause={setSelectedClauseId}
                      onReorder={handleReorderClause}
                      onMoveClause={handleMoveClause}
                      onChangeLevel={handleChangeClauseLevel}
                      onToggleTitle={handleToggleClauseTitle}
                      onRemove={handleRemoveClauseFromDocument}
                      onEditClause={(clause) => {
                        setClauseToEdit(clause);
                        setEditModalTarget('document');
                        setShowEditModal(true);
                      }}
                      onVariableChange={handleVariableChange}
                      onConvertClauseToAdHoc={handleConvertClauseToAdHoc}
                    />
                  </div>
                </div>

                <div className="xl:hidden shrink-0 bg-white border-t border-[#E6EAF0] p-2 flex gap-2">
                  {([
                    { id: 'outline', label: 'Структура', icon: ListTree, hide: '' },
                    { id: 'elements', label: 'Бібліотека', icon: LayoutGrid, hide: 'lg:hidden' },
                  ] as const).map(({ id, label, icon: Icon, hide }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setOpenPanel(id)}
                      className={`${hide} flex-1 min-h-10 px-2 rounded-lg border border-[#D5DCE6] text-slate-700 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer`}
                    >
                      <Icon className="w-4 h-4 shrink-0 text-[#2563EB]" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Right Elements Panel (Screen 2) */}
              <aside
                aria-label="Бібліотека і правила"
                className={`${panelClass('elements')} lg:static lg:z-auto lg:flex lg:w-[360px] xl:w-[400px] lg:pt-0 flex-col shrink-0 border-l border-[#E6EAF0] bg-white overflow-hidden`}
              >
                {openPanel === 'elements' && closePanelButton}
                <div className="px-4 pt-3.5 shrink-0 border-b border-[#E6EAF0]">
                  <div className="flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => setDraftingTab('library')}
                      className={`pb-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                        draftingTab === 'library'
                          ? 'border-[#2563EB] text-[#2563EB]'
                          : 'border-transparent text-slate-500 hover:text-[#111827]'
                      }`}
                    >
                      Бібліотека <span className="text-[11px] font-mono tabular-nums ml-1 opacity-75">{clauses.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftingTab('structure')}
                      className={`pb-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                        draftingTab === 'structure'
                          ? 'border-[#2563EB] text-[#2563EB]'
                          : 'border-transparent text-slate-500 hover:text-[#111827]'
                      }`}
                    >
                      Правила і поля <span className="text-[11px] font-mono tabular-nums ml-1 opacity-75">{document.clauses.length}</span>
                    </button>
                  </div>
                </div>

                <div className={`flex-1 min-h-0 ${draftingTab === 'library' ? 'p-3.5 pb-2 flex flex-col overflow-hidden' : 'p-4 overflow-y-auto'}`}>
                  {draftingTab === 'library' ? (
                    <ClauseLibrary
                      {...libraryProps}
                      documentClauseIds={documentClauseIds}
                      selectedClause={selectedClauseInDoc}
                      selectedClauseNumber={selectedClauseNumber}
                      onToggleAddClause={handleToggleAddClause}
                    />
                  ) : (
                    <TemplateClauseEditor
                      document={document}
                      onUpdateDocument={setDocument}
                      selectedClauseId={selectedClauseId}
                      onSelectClause={setSelectedClauseId}
                      onEditClause={(clause) => {
                        setClauseToEdit(clause);
                        setEditModalTarget('document');
                        setShowEditModal(true);
                      }}
                      onSwitchToLibrary={() => setDraftingTab('library')}
                      showToast={showToast}
                    />
                  )}
                </div>
              </aside>
            </main>
          ) : workspaceTab === 'qa' ? (
            <QuestionnaireStepperView
              document={document}
              questionnaire={document.questionnaire}
              qaAnswers={qaAnswers}
              onAnswerChange={handleQaAnswerChange}
              onUpdateDocument={setDocument}
              step={qaStep}
              onGoToStep={handleGoToStep}
              showToast={showToast}
            />
          ) : (
            <DocumentPreviewView
              document={document}
              onVariableChange={handleVariableChange}
              qaAnswers={qaAnswers}
              canWrite={canWrite}
              onCreateContract={() => {
                void handleCreateContract();
              }}
              onGoToStep={handleGoToStep}
            />
          )}
        </>
      )}

      {/* MODALS & TOAST */}
      {showEditModal && (
        <Suspense fallback={<ModalLoading />}>
          <ClauseEditModal
            isOpen
            onClose={() => setShowEditModal(false)}
            clause={clauseToEdit}
            folders={folders}
            targetMode={editModalTarget}
            documentClauses={document.clauses}
            onSave={editModalTarget === 'document' ? handleSaveAdHocClause : handleSaveClauseToLibrary}
            onSaveToLibrary={handleSaveClauseToLibrary}
          />
        </Suspense>
      )}

      {confirmSaveTemplate && (
        <ConfirmDialog
          title="Зберегти в шаблон?"
          text={`Пункти, питання та значення полів цього договору замінять вміст шаблону «${templates.find((t) => t.id === selectedTemplateId)?.name ?? ''}». Нові договори створюватимуться вже за ним.`}
          confirmLabel="Замінити шаблон"
          onCancel={() => setConfirmSaveTemplate(false)}
          onConfirm={() => {
            setConfirmSaveTemplate(false);
            void handleSaveCurrentDocToActiveTemplate();
          }}
        />
      )}

      {showDocxImportModal && (
        <Suspense fallback={<ModalLoading />}>
          <DocxImportModal
            isOpen
            onClose={() => setShowDocxImportModal(false)}
            onSaveAsTemplate={handleImportSaveAsTemplate}
            onApplyToDocument={handleImportOpenInEditor}
          />
        </Suspense>
      )}

      {showXmlImportModal && (
        <Suspense fallback={<ModalLoading />}>
          <XmlImportModal
            isOpen
            onClose={() => setShowXmlImportModal(false)}
            showToast={showToast}
          />
        </Suspense>
      )}

      <InsertClauseModal
        isOpen={showInsertClauseModal}
        clause={clauseToInsert}
        document={document}
        selectedClauseId={targetPositionSettings.relativeToClauseId || selectedClauseId}
        initialPosition={targetPositionSettings.position}
        onClose={() => setShowInsertClauseModal(false)}
        onInsert={handleConfirmInsertClause}
      />

      <AuditModal
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        result={auditResult}
      />

      {isOwnerAdmin && showApiAccessModal && (
        <Suspense fallback={<ModalLoading />}>
          <ApiAccessModal
            isOpen
            onClose={() => setShowApiAccessModal(false)}
            showToast={showToast}
          />
        </Suspense>
      )}

      {isOwnerAdmin && showMigrationModal && (
        <Suspense fallback={<ModalLoading />}>
          <MigrationModal
            isOpen
            onClose={() => setShowMigrationModal(false)}
            onExportXml={handleExportXml}
            showToast={showToast}
          />
        </Suspense>
      )}

      {showTrashModal && (
        <Suspense fallback={<ModalLoading />}>
          <TrashModal
            isOpen
            onClose={() => setShowTrashModal(false)}
            deletedFolders={deletedFolders}
            deletedClauses={deletedClauses}
            onRestoreGroup={handleRestoreTrashGroup}
            onPurgeItem={handlePurgeTrashItem}
            onPurgeAllExpired={handlePurgeAllExpired}
            deletedTemplates={deletedTemplates}
            deletedContracts={deletedContracts}
            onRestoreDocument={handleRestoreTrashDocument}
          />
        </Suspense>
      )}

      <ConflictModal
        conflict={activeConflict}
        onTakeRemote={handleResolveConflictTakeRemote}
        onOverwrite={handleResolveConflictOverwrite}
        onSaveCopy={handleResolveConflictSaveCopy}
        onCancel={() => setActiveConflict(null)}
      />

      <ToastContainer message={toastMessage} />

    </div>
  );
}
