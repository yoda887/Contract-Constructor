import React, { useState, useEffect, lazy, Suspense } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { useContractManager } from './hooks/useContractManager';
import { Header, WorkspaceTab } from './components/common/Header';
import { ToastContainer } from './components/common/ToastContainer';
import { AuditModal } from './components/common/AuditModal';
import { ClauseLibrary } from './components/clause/ClauseLibrary';
import { TemplateClauseEditor } from './components/constructor/TemplateClauseEditor';
import { ContractPaper } from './components/common/ContractPaper';
import { DashboardView } from './components/workspace/DashboardView';
import { DocumentOutlineSidebar } from './components/workspace/DocumentOutlineSidebar';
import { QuestionnaireStepperView } from './components/workspace/QuestionnaireStepperView';
import { DocumentPreviewView } from './components/workspace/DocumentPreviewView';
import { SuccessView } from './components/workspace/SuccessView';
import { TemplateManagerModal } from './components/modals/TemplateManagerModal';
import { InsertClauseModal, InsertClauseSettings } from './components/modals/InsertClauseModal';
import { ConflictModal } from './components/modals/ConflictModal';
import { ContractsModal } from './components/modals/ContractsModal';
import { ContractConflictBanner } from './components/common/ContractConflictBanner';
import { LoginScreen } from './components/auth/LoginScreen';
import { useAuth } from './contexts/AuthContext';
import { Clause, SampleTemplate } from './types';
import { ModalLoading } from './components/common/ModalLoading';
import { downloadBlob } from './utils/download';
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

  // Modals visibility state
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateModalMode, setTemplateModalMode] = useState<'select' | 'create'>('select');
  const [showDocxImportModal, setShowDocxImportModal] = useState(false);
  const [showXmlImportModal, setShowXmlImportModal] = useState(false);
  const [showApiAccessModal, setShowApiAccessModal] = useState(false);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [showContractsModal, setShowContractsModal] = useState(false);
  const [showInsertClauseModal, setShowInsertClauseModal] = useState(false);
  const [clauseToInsert, setClauseToInsert] = useState<Clause | null>(null);
  const [editModalTarget, setEditModalTarget] = useState<'library' | 'document'>('document');

  const handleTabChange = (tab: WorkspaceTab) => {
    setWorkspaceTab(tab);
    setActiveMainMode(tab === 'qa' ? 'qa' : 'drafting');
  };

  /** Switches to the editor only if the contract was really opened (otherwise a toast explains why). */
  const openWorkspaceIf = async (opened: Promise<boolean>) => {
    if (!(await opened)) return;
    handleTabChange('constructor');
    setAppScreen('workspace');
  };

  /** "Создать договор": saves the contract itself (never the template) and confirms only a real save. */
  const handleCreateContract = async () => {
    if (!(await handleSaveContractNow())) return;
    setAppScreen((screen) => (screen === 'workspace' ? 'success' : screen));
  };

  const handleDownloadDocx = async (opts?: {
    exportAsContentControls?: boolean;
    includeQuestionnairePage?: boolean;
    includeDisabled?: boolean;
  }) => {
    try {
      const { exportDocumentToDocx } = await loadDocxExport();
      await exportDocumentToDocx(document, {
        exportAsContentControls: opts?.exportAsContentControls ?? false,
        includeQuestionnairePage: opts?.includeQuestionnairePage ?? false,
        includeDisabled: opts?.includeDisabled ?? (workspaceTab === 'constructor'),
      });
      showToast('Файл DOCX успешно сформирован и скачан');
    } catch (err) {
      console.error('DOCX Export Error:', err);
      showToast('Не удалось сформировать DOCX');
    }
  };

  const handleCopyText = async () => {
    try {
      await copyDocumentToClipboard(document);
      showToast('Полный текст договора скопирован в буфер обмена');
    } catch {
      showToast('Не удалось скопировать текст');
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
      showToast(`Экспортировано ${clauses.length} клауз в clauses.xml`);
    } catch (err) {
      console.error('XML Export Error:', err);
      showToast('Не удалось экспортировать XML');
    }
  };

  // AI AutoFill mock generator for demo
  const handleAutoFillAI = () => {
    const sampleValues: Record<string, any> = {
      'product_name': 'Трубы стальные бесшовные ГОСТ 8732-78',
      'payment_type': 'Предоплата (100%)',
      'penalty_rate': 0.8,
      'delay_days': 3,
      'annual_interest': 22,
      'include_edo': true,
      'sanctions_check': true,
      'jurisdiction': 'Украина (Хозяйственный суд)'
    };

    Object.entries(sampleValues).forEach(([qId, val]) => {
      handleQaAnswerChange(qId, val);
    });

    showToast('AI заполнил параметры смарт-значениями');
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
    const fallbackTitle = clause.titleRu || clause.titleEn || clause.titleUk || clause.name;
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
    void fallbackTitle;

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
    handleSaveTemplate(templateWithClauses);
    handleApplyTemplate(templateWithClauses);
    showToast(`Шаблон "${template.name}" успешно создан`);
  };

  const handleImportApplyToDocument = (
    newClauses: Clause[],
    title: string,
    customVars: Record<string, string>,
    roles: { partyA: string; partyB: string }
  ) => {
    setDocument(prev => ({
      ...prev,
      title: title || prev.title,
      partyA: { ...prev.partyA, role: roles.partyA || prev.partyA.role },
      partyB: { ...prev.partyB, role: roles.partyB || prev.partyB.role },
      clauses: newClauses,
      customVariables: {
        ...prev.customVariables,
        ...customVars
      }
    }));
    showToast(`Импортировано ${newClauses.length} пунктов в текущий документ`);
  };

  const documentClauseIds = document.clauses.map(c => c.id);

  if (!isAuthReady || !user || !isAuthorized) {
    return <LoginScreen />;
  }

  return (
    <div className="h-screen overflow-hidden bg-[#F7F9FC] flex flex-col font-ui-sans text-[#111827] antialiased selection:bg-[#2563EB]/15 selection:text-[#111827]">
      {appScreen === 'dashboard' ? (
        <DashboardView
          contracts={contracts}
          templates={templates}
          currentContractId={document.id}
          userEmail={user.email}
          isOwnerAdmin={isOwnerAdmin}
          canWrite={canWrite}
          trashCount={trashCount}
          onOpenContract={(contractId) => openWorkspaceIf(handleOpenContract(contractId))}
          onNewContract={() => openWorkspaceIf(handleNewContract())}
          onDeleteContract={handleDeleteContract}
          onApplyTemplate={(tpl) => {
            handleApplyTemplate(tpl);
            setWorkspaceTab('constructor');
            setActiveMainMode('drafting');
            setAppScreen('workspace');
          }}
          onOpenTemplatesModal={() => {
            setTemplateModalMode('select');
            setShowTemplateModal(true);
          }}
          onOpenTrashModal={() => setShowTrashModal(true)}
          onOpenApiAccessModal={() => setShowApiAccessModal(true)}
          onOpenMigrationModal={() => setShowMigrationModal(true)}
          onGoToConstructor={() => {
            handleTabChange('constructor');
            setAppScreen('workspace');
          }}
          onGoToQA={() => {
            handleTabChange('qa');
            setAppScreen('workspace');
          }}
          onLogout={logout}
        />
      ) : appScreen === 'success' ? (
        <SuccessView
          document={document}
          onDownloadDocx={() => {
            void handleDownloadDocx({ includeDisabled: false });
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
              templates.some((t) => t.id === selectedTemplateId) ? handleSaveCurrentDocToActiveTemplate : undefined
            }
            onOpenTemplateModal={() => {
              setTemplateModalMode('select');
              setShowTemplateModal(true);
            }}
            onOpenDocxImportModal={() => setShowDocxImportModal(true)}
            onDownloadDocx={() => {
              void handleDownloadDocx();
            }}
            onCopyText={() => {
              void handleCopyText();
            }}
            onPrint={printDocument}
            onRunAudit={handleRunAudit}
            onOpenSettings={() => {
              setDraftingTab('structure');
              handleTabChange('constructor');
            }}
            onOpenVariables={() => {
              setDraftingTab('structure');
              handleTabChange('constructor');
            }}
            userEmail={user.email}
            isOwnerAdmin={isOwnerAdmin}
            canWrite={canWrite}
            onOpenApiAccessModal={() => setShowApiAccessModal(true)}
            onOpenMigrationModal={() => setShowMigrationModal(true)}
            onLogout={logout}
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
              <aside className="hidden xl:flex w-[248px] shrink-0 border-r border-[#E6EAF0] bg-white overflow-hidden">
                <DocumentOutlineSidebar
                  document={document}
                  selectedClauseId={selectedClauseId}
                  onSelectClause={setSelectedClauseId}
                  onRemoveClause={handleRemoveClauseFromDocument}
                  onAddClause={() => handleStartCreateClause('end')}
                />
              </aside>

              {/* Center Editable Document Canvas */}
              <section className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#F7F9FC]">
                <div className="px-4 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-4 shrink-0 max-w-[884px] w-full mx-auto">
                  <div className="text-[12.5px] text-slate-500 truncate">
                    <span className="font-medium text-[#111827]">{document.title || 'Новый договор'}</span>
                    {selectedClauseInDoc && selectedClauseNumber !== null && (
                      <span> · п. {selectedClauseNumber}</span>
                    )}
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
                      <span>RU/EN</span>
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
                      onAddClauseAbove={(clauseId) => {
                        setSelectedClauseId(clauseId);
                        setClauseToEdit(null);
                        setEditModalTarget('document');
                        setShowEditModal(true);
                      }}
                      onAddClauseBelow={(clauseId) => {
                        setSelectedClauseId(clauseId);
                        setClauseToEdit(null);
                        setEditModalTarget('document');
                        setShowEditModal(true);
                      }}
                      onOpenLibraryForClause={(clauseId) => {
                        setSelectedClauseId(clauseId);
                        setDraftingTab('library');
                        showToast('Выберите клаузу из библиотеки справа для вставки');
                      }}
                      onConvertClauseToAdHoc={handleConvertClauseToAdHoc}
                    />
                  </div>
                </div>
              </section>

              {/* Right Elements Panel (Screen 2) */}
              <aside className="hidden lg:flex flex-col w-[360px] xl:w-[400px] shrink-0 border-l border-[#E6EAF0] bg-white overflow-hidden">
                <div className="px-4 pt-3.5 shrink-0 border-b border-[#E6EAF0]">
                  <h2 className="text-[14px] font-bold text-[#111827] mb-2">Элементы</h2>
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
                      Блоки <span className="text-[11px] font-mono tabular-nums ml-1 opacity-75">{clauses.length}</span>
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
                      Правила <span className="text-[11px] font-mono tabular-nums ml-1 opacity-75">{document.clauses.length}</span>
                    </button>
                  </div>
                </div>

                <div className={`flex-1 min-h-0 ${draftingTab === 'library' ? 'p-3.5 pb-2 flex flex-col overflow-hidden' : 'p-4 overflow-y-auto'}`}>
                  {draftingTab === 'library' ? (
                    <ClauseLibrary
                      clauses={clauses}
                      folders={folders}
                      trashCount={trashCount}
                      documentClauseIds={documentClauseIds}
                      selectedCategory={selectedCategory}
                      onSelectCategory={setSelectedCategory}
                      selectedFolderId={selectedFolderId}
                      onSelectFolder={setSelectedFolderId}
                      expandedFolderIds={expandedFolderIds}
                      onToggleExpandFolder={handleToggleExpandFolder}
                      searchQuery={searchQuery}
                      onSearchChange={setSearchQuery}
                      onlyFavorites={onlyFavorites}
                      onToggleOnlyFavorites={() => setOnlyFavorites(!onlyFavorites)}
                      selectedClause={selectedClauseInDoc}
                      selectedClauseNumber={selectedClauseNumber}
                      onToggleAddClause={handleToggleAddClause}
                      onEditClause={(clause) => {
                        setClauseToEdit(clause);
                        setEditModalTarget('library');
                        setShowEditModal(true);
                      }}
                      onDeleteClause={handleDeleteClauseFromLibrary}
                      onCreateFolder={handleCreateFolder}
                      onRenameFolder={handleRenameFolder}
                      onDeleteFolder={handleDeleteFolderCascade}
                      onReorderLibraryClause={handleReorderLibraryClause}
                      onOpenTrashModal={() => setShowTrashModal(true)}
                      onOpenNewClauseModal={() => {
                        setClauseToEdit(null);
                        setEditModalTarget('library');
                        setShowEditModal(true);
                      }}
                      onOpenXmlImportModal={() => setShowXmlImportModal(true)}
                      onExportXml={handleExportXml}
                    />
                  ) : (
                    <TemplateClauseEditor
                      document={document}
                      onUpdateDocument={setDocument}
                      selectedClauseId={selectedClauseId}
                      onSelectClause={setSelectedClauseId}
                      onAddClauseAbove={(clauseId) => {
                        setSelectedClauseId(clauseId);
                        setClauseToEdit(null);
                        setEditModalTarget('document');
                        setShowEditModal(true);
                      }}
                      onAddClauseBelow={(clauseId) => {
                        setSelectedClauseId(clauseId);
                        setClauseToEdit(null);
                        setEditModalTarget('document');
                        setShowEditModal(true);
                      }}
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

                <div className="p-3 border-t border-[#E6EAF0] bg-white shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartCreateClause('end')}
                    className="w-full h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Создать пункт</span>
                  </button>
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
              onAutoFillAI={handleAutoFillAI}
              onSwitchToConstructor={() => handleTabChange('constructor')}
              onGoToPreview={() => handleTabChange('preview')}
              showToast={showToast}
            />
          ) : (
            <DocumentPreviewView
              document={document}
              onVariableChange={handleVariableChange}
              onDownloadDocx={(opts) => {
                void handleDownloadDocx({
                  exportAsContentControls: opts?.exportAsContentControls,
                  includeQuestionnairePage: opts?.includeQuestionnairePage,
                  includeDisabled: false,
                });
              }}
              canWrite={canWrite}
              onCreateContract={() => {
                void handleCreateContract();
              }}
              onGoToStep={() => handleTabChange('qa')}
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

      <TemplateManagerModal
        isOpen={showTemplateModal}
        mode={templateModalMode}
        onClose={() => setShowTemplateModal(false)}
        templates={templates}
        availableClauses={clauses}
        onSelectTemplate={(tplId) => {
          const tpl = templates.find(t => t.id === tplId);
          if (tpl) handleApplyTemplate(tpl);
        }}
        onSaveTemplate={handleSaveTemplate}
        onDeleteTemplate={handleDeleteTemplate}
        onOpenDocxImport={() => setShowDocxImportModal(true)}
      />

      {showDocxImportModal && (
        <Suspense fallback={<ModalLoading />}>
          <DocxImportModal
            isOpen
            onClose={() => setShowDocxImportModal(false)}
            onSaveAsTemplate={handleImportSaveAsTemplate}
            onApplyToDocument={handleImportApplyToDocument}
            showToast={showToast}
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

      <ContractsModal
        isOpen={showContractsModal}
        onClose={() => setShowContractsModal(false)}
        contracts={contracts}
        currentContractId={document.id}
        canWrite={canWrite}
        onOpenContract={handleOpenContract}
        onNewContract={handleNewContract}
        onDeleteContract={handleDeleteContract}
        trashCount={deletedContracts.length}
        onOpenTrash={() => {
          setShowContractsModal(false);
          setShowTrashModal(true);
        }}
      />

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
