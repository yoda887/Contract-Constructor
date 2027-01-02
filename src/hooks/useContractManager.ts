import { useMemo, useState } from 'react';
import { AuditResult, Clause, ContractDocument, SampleTemplate } from '../types';
import { runDocumentAudit } from '../services/auditService';
import { purgeAllExpiredTrash, restoreDocument, type TrashableCollection } from '../services/firebaseService';
import { buildContractFromTemplate, createBlankDocument } from './contract/contractHelpers';
import { useToast } from './contract/useToast';
import { useTemplates } from './contract/useTemplates';
import { useClauseLibrary } from './contract/useClauseLibrary';
import { useContractPersistence } from './contract/useContractPersistence';
import { useAnswering } from './contract/useAnswering';
import { useTemplateEditor } from './template/useTemplateEditor';

export type { ContractSaveStatus, ContractConflict } from './contract/contractHelpers';

/**
 * Data of both parts of the app, shared so that switching between them loses nothing:
 * - the constructor: `templateEditor` (one open template) and the clause library;
 * - the questionnaire: one open contract made from a saved template, autosaved.
 * A contract is only filled in; its text is changed by changing the template.
 */
export function useContractManager(isAuthorized: boolean = false, canWrite: boolean = false) {
  const { toastMessage, showToast } = useToast();

  // The contract open in the questionnaire
  const [document, setDocument] = useState<ContractDocument>(createBlankDocument);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [qaAnswers, setQaAnswers] = useState<Record<string, any>>({});

  // Clause editor and audit windows
  const [showEditModal, setShowEditModal] = useState(false);
  const [clauseToEdit, setClauseToEdit] = useState<Clause | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);

  const templatesApi = useTemplates(isAuthorized, showToast);
  const { templates, deletedTemplates, handleSaveTemplate } = templatesApi;

  const library = useClauseLibrary(isAuthorized, {
    showToast,
    onLibraryClauseSaved: (clause, noChanges) => {
      if (noChanges) {
        showToast('Змін немає — пункт залишено без змін');
        return;
      }
      const count = templateEditor.syncLibraryClause(clause);
      const revLabel = clause.rev ? ` (rev ${clause.rev})` : '';
      showToast(`Збережено пункт "${clause.name}"${revLabel}${count ? `, оновлено шаблонів: ${count}` : ' у бібліотеці'}`);
    },
    onShowRemoteClause: (clause) => setClauseToEdit(clause),
    onCloseClauseEditor: () => setShowEditModal(false),
  });
  const { allFolders, allClauses, clauses } = library;

  const templateEditor = useTemplateEditor({ templates, clauses, canWrite, templatesApi, showToast });

  const persistence = useContractPersistence({
    isAuthorized,
    canWrite,
    document,
    setDocument,
    qaAnswers,
    setQaAnswers,
    selectedTemplateId,
    setSelectedTemplateId,
    showToast,
  });
  const { deletedContracts, markFreshContract } = persistence;

  // Clauses of the contract's template: a clause switched off in the questionnaire comes back from here
  const templateClauses = useMemo(() => {
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    return tpl ? buildContractFromTemplate(tpl, clauses).document.clauses : [];
  }, [templates, selectedTemplateId, clauses]);

  const { handleQaAnswerChange, handleVariableChange } = useAnswering({
    document, setDocument, setQaAnswers, templateClauses, libraryClauses: clauses, showToast,
  });

  /**
   * Starts a new contract from a saved template. Pending edits of the open contract are saved first;
   * returns false when that failed and the open contract was kept.
   */
  const handleApplyTemplate = async (tpl: SampleTemplate): Promise<boolean> => {
    if (!(await persistence.flushBeforeSwitch())) return false;
    const draft = buildContractFromTemplate(tpl, clauses);
    setSelectedTemplateId(tpl.id);
    setDocument(draft.document);
    setQaAnswers(draft.qaAnswers);
    markFreshContract(); // not saved until something is filled in
    return true;
  };

  /** Moves a template to the trash. Contracts made from it keep their text. */
  const handleDeleteTemplate = async (templateId: string) => {
    const moved = await templatesApi.moveTemplateToTrash(templateId);
    if (moved && templateEditor.template?.id === templateId) templateEditor.close();
  };

  // ---- Trash (all collections) & audit --------------------------------------

  const handlePurgeAllExpired = async () => {
    const res = await purgeAllExpiredTrash(allFolders, allClauses, deletedTemplates, deletedContracts);
    showToast(
      `Очищено назавжди: папок ${res.purgedFolders}, пунктів ${res.purgedClauses}, ` +
      `шаблонів ${res.purgedTemplates}, договорів ${res.purgedContracts}`
    );
  };

  // Restore a template or contract from the trash
  const handleRestoreTrashDocument = async (collectionName: TrashableCollection, id: string) => {
    await restoreDocument(collectionName, id);
    showToast(collectionName === 'templates' ? 'Шаблон відновлено' : 'Договір відновлено');
  };

  const handleRunAudit = (audited: ContractDocument) => {
    setAuditResult(runDocumentAudit(audited));
    setShowAuditModal(true);
  };

  // Only what the app uses is passed on
  const {
    folders, deletedFolders, deletedClauses, schemaWarning, activeConflict, setActiveConflict,
    handleResolveConflictTakeRemote, handleResolveConflictOverwrite, handleResolveConflictSaveCopy,
    selectedFolderId, setSelectedFolderId, selectedCategory, setSelectedCategory,
    expandedFolderIds, setExpandedFolderIds, searchQuery, setSearchQuery, onlyFavorites, setOnlyFavorites,
    handleSaveClauseToLibrary, handleDeleteClauseFromLibrary,
    handleCreateFolder, handleRenameFolder, handleDeleteFolderCascade,
    handleReorderLibraryClause, handleRestoreTrashGroup, handlePurgeTrashItem,
  } = library;
  const {
    contracts, isRestored, hasOpenContract, contractConflict, saveStatus, saveError, lastSavedAt,
    handleOpenContract, handleDeleteContract, handleSaveContractNow, handleRetrySave,
    handleContractConflictTakeRemote, handleContractConflictOverwrite, handleContractConflictSaveCopy,
  } = persistence;

  return {
    toastMessage, showToast,
    // Constructor
    templates, deletedTemplates, templateEditor, handleSaveTemplate, handleDeleteTemplate,
    // Clause library
    clauses, folders, deletedFolders, deletedClauses, schemaWarning, activeConflict, setActiveConflict,
    handleResolveConflictTakeRemote, handleResolveConflictOverwrite, handleResolveConflictSaveCopy,
    selectedFolderId, setSelectedFolderId, selectedCategory, setSelectedCategory,
    expandedFolderIds, setExpandedFolderIds, searchQuery, setSearchQuery, onlyFavorites, setOnlyFavorites,
    handleSaveClauseToLibrary, handleDeleteClauseFromLibrary,
    handleCreateFolder, handleRenameFolder, handleDeleteFolderCascade, handleReorderLibraryClause,
    showEditModal, setShowEditModal, clauseToEdit, setClauseToEdit,
    // Questionnaire: the open contract
    contracts, deletedContracts, isRestored, hasOpenContract, document, setDocument, qaAnswers,
    handleApplyTemplate, handleOpenContract, handleDeleteContract, handleQaAnswerChange, handleVariableChange,
    saveStatus, saveError, lastSavedAt, handleSaveContractNow, handleRetrySave,
    contractConflict, handleContractConflictTakeRemote, handleContractConflictOverwrite, handleContractConflictSaveCopy,
    // Trash and audit
    handleRestoreTrashGroup, handleRestoreTrashDocument, handlePurgeTrashItem, handlePurgeAllExpired,
    showAuditModal, setShowAuditModal, auditResult, handleRunAudit,
  };
}

export type ContractManager = ReturnType<typeof useContractManager>;
