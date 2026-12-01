import { useState, useMemo, useEffect, useRef } from 'react';
import { Clause, ContractDocument, SampleTemplate, QuestionnaireAnswer, AuditResult } from '../types';
import { runDocumentAudit } from '../services/auditService';
import { stemsMatch } from '../utils/variableResolver';
import { generateUniqueClauseId } from '../utils/idGenerator';
import {
  generateContractId,
  purgeAllExpiredTrash,
  restoreDocument,
  type TrashableCollection,
} from '../services/firebaseService';
import {
  applyLibraryClause,
  buildTemplateDraft,
  contractTitleForTemplate,
  createBlankDocument,
  isLinkedToLibraryClause,
  upsertQuestions,
} from './contract/contractHelpers';
import { useToast } from './contract/useToast';
import { useTemplates } from './contract/useTemplates';
import { useClauseLibrary } from './contract/useClauseLibrary';
import { useContractPersistence } from './contract/useContractPersistence';

export type { ContractSaveStatus, ContractConflict } from './contract/contractHelpers';

/**
 * State and actions of the contract editor. Composes the focused hooks in ./contract/:
 * - useClauseLibrary        — folders and clauses, clause conflicts, library trash
 * - useTemplates            — templates, versioned saves, clause propagation
 * - useContractPersistence  — autosave of the open contract, contract list, conflicts
 * and owns the open contract itself (editing, Q&A, applying templates).
 */
export function useContractManager(isAuthorized: boolean = false, canWrite: boolean = false) {
  // Main Top Mode: 'drafting' (Конструктор шаблонов) vs 'qa' (Q&A Заполнение)
  const [mainMode, setActiveMainMode] = useState<'drafting' | 'qa'>('drafting');
  const { toastMessage, showToast } = useToast();

  // Active Draft / Document State
  const [document, setDocument] = useState<ContractDocument>(createBlankDocument);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  // Selection state for active clause in template
  const [selectedClauseId, setSelectedClauseId] = useState<string | null>(null);

  // Drafting Sub-Tabs: 'structure' | 'library'
  const [draftingTab, setDraftingTab] = useState<'structure' | 'library'>('library');

  // Questionnaire Wizard Answers State in Q&A
  const [qaAnswers, setQaAnswers] = useState<Record<string, any>>({
    'product_name': 'Металлопрокат марки Ст3сп',
    'payment_type': 'Предоплата (100%)',
    'penalty_rate': 0.5,
    'delay_days': 5,
    'annual_interest': 18,
    'include_edo': true,
    'sanctions_check': true,
    'jurisdiction': 'Украина (Хозяйственный суд)'
  });

  // Q&A Wizard Step Index
  const [qaStepIndex, setQaStepIndex] = useState<number>(0);

  // Modals visibility
  const [showEditModal, setShowEditModal] = useState(false);
  const [clauseToEdit, setClauseToEdit] = useState<Clause | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);

  // True once the default template was applied to the fresh contract on startup
  const [isDbLoaded, setIsDbLoaded] = useState<boolean>(false);
  useEffect(() => {
    if (!isAuthorized) setIsDbLoaded(false);
  }, [isAuthorized]);

  // ---- Composed hooks ------------------------------------------------------

  const templatesApi = useTemplates(isAuthorized, showToast);
  const { templates, deletedTemplates, setTemplates } = templatesApi;

  const library = useClauseLibrary(isAuthorized, {
    showToast,
    onLibraryClauseSaved: (clause, noChanges) => syncSavedClauseIntoDocumentAndTemplates(clause, noChanges),
    onLibraryClauseDeleted: (clauseId) =>
      setDocument(prev => ({
        ...prev,
        clauses: prev.clauses.filter(c => c.id !== clauseId && c.libraryClauseId !== clauseId)
      })),
    onShowRemoteClause: (clause) => setClauseToEdit(clause),
    onCloseClauseEditor: () => setShowEditModal(false),
  });
  const { allFolders, allClauses, folders, clauses, deletedFolders, deletedClauses } = library;

  const onStartFreshContractRef = useRef<(() => void) | null>(null);
  const persistence = useContractPersistence({
    isAuthorized,
    canWrite,
    document,
    setDocument,
    qaAnswers,
    setQaAnswers,
    selectedTemplateId,
    setSelectedTemplateId,
    setQaStepIndex,
    isDefaultContractReady: isDbLoaded,
    onStartFreshContractRef,
    showToast,
  });
  const { restoreState, deletedContracts, markFreshContract } = persistence;

  const activeTemplate = useMemo(() => {
    return templates.find(t => t.id === selectedTemplateId) || templates[0];
  }, [templates, selectedTemplateId]);

  // ---- Templates → contract ------------------------------------------------

  /** Fills the open contract from a template (a fresh, not yet saved contract). */
  const fillDocumentFromTemplate = (tpl: SampleTemplate, assignNewId: boolean) => {
    const draft = buildTemplateDraft(tpl, clauses);
    setSelectedTemplateId(tpl.id);
    setDocument(prev => ({
      ...prev,
      ...(assignNewId ? { id: generateContractId() } : {}),
      title: contractTitleForTemplate(tpl),
      partyA: { ...prev.partyA, role: tpl.partyARole },
      partyB: { ...prev.partyB, role: tpl.partyBRole },
      clauses: draft.clauses,
      questionnaire: draft.questionnaire,
      customVariables: tpl.customVariables || {}
    }));
    setQaAnswers(draft.initialAnswers);
    markFreshContract(); // not saved until the user edits something
  };

  // On initial DB load ONLY (and only if no saved contract was restored), apply the default template
  useEffect(() => {
    if (restoreState !== 'none') return;
    if (templates.length === 0 || clauses.length === 0 || isDbLoaded) return;

    const targetTemplateId = selectedTemplateId && templates.some(t => t.id === selectedTemplateId)
      ? selectedTemplateId
      : templates[0].id;
    const activeTpl = templates.find(t => t.id === targetTemplateId) || templates[0];
    if (activeTpl) {
      fillDocumentFromTemplate(activeTpl, false);
      setIsDbLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates, clauses, isDbLoaded, selectedTemplateId, restoreState]);

  // Apply Template: starts a NEW contract (new id), so the previously filled
  // contract stays intact in Firestore instead of being overwritten.
  const handleApplyTemplate = (tpl: SampleTemplate) => {
    fillDocumentFromTemplate(tpl, true);
    setQaStepIndex(0);
    showToast(`Загружен шаблон "${tpl.name}" из базы данных`);
  };

  // "New contract" / contract deleted: fill the blank contract from the active template
  onStartFreshContractRef.current = () => {
    if (activeTemplate) handleApplyTemplate(activeTemplate);
    else setQaAnswers({});
  };

  // Save current document state (clauses & questionnaire) to active template in Firestore DB
  const handleSaveCurrentDocToActiveTemplate = async () => {
    if (!activeTemplate) return;
    const updatedTpl: SampleTemplate = {
      ...activeTemplate,
      clauseIds: document.clauses.map(c => c.id),
      clauses: document.clauses,
      questionnaire: document.questionnaire,
      customVariables: document.customVariables
    };
    await templatesApi.saveTemplateVersioned(updatedTpl, `Шаблон "${activeTemplate.name}" сохранен в базе данных`);
  };

  // Delete template: moves it to the trash (restorable for 30 days).
  // The open contract is NOT touched: it keeps its clauses even if it was created from this template.
  const handleDeleteTemplate = async (templateId: string) => {
    const moved = await templatesApi.moveTemplateToTrash(templateId);
    if (moved && selectedTemplateId === templateId) {
      setSelectedTemplateId('');
    }
  };

  // ---- Editing the open contract -------------------------------------------

  // Q&A Answer Change
  const handleQaAnswerChange = (questionId: string, val: any) => {
    setQaAnswers(prev => ({ ...prev, [questionId]: val }));

    const qItem = document.questionnaire.find(q => q.id === questionId);
    if (!qItem) return;

    if (qItem.affectsVariable) {
      setDocument(prev => ({
        ...prev,
        customVariables: {
          ...prev.customVariables,
          [qItem.affectsVariable!]: String(val)
        }
      }));
    }

    if (qItem.affectsClauseId) {
      const clauseInLibrary = clauses.find(c => c.id === qItem.affectsClauseId);
      if (clauseInLibrary) {
        if (val === true) {
          if (!document.clauses.some(c => c.id === clauseInLibrary.id)) {
            setDocument(prev => ({
              ...prev,
              clauses: [...prev.clauses, clauseInLibrary]
            }));
            showToast(`В договор автоматически добавлен пункт: ${clauseInLibrary.name}`);
          }
        } else if (val === false) {
          setDocument(prev => ({
            ...prev,
            clauses: prev.clauses.filter(c => c.id !== clauseInLibrary.id)
          }));
          showToast(`Из договора исключен пункт: ${clauseInLibrary.name}`);
        }
      }
    }
  };

  // Direct Variable Change in Document Text or Preview
  const handleVariableChange = (varKey: string, newValue: string) => {
    const cleanKey = varKey.trim().replace(/^\[/, '').replace(/\]$/, '');
    if (!cleanKey) return;

    setDocument(prev => {
      const nextCustom = { ...prev.customVariables, [cleanKey]: newValue };

      const lowerKey = cleanKey.toLowerCase();
      let nextCity = prev.city;
      let nextDate = prev.date;
      let nextNumber = prev.number;
      let nextTitle = prev.title;
      let nextPartyA = { ...prev.partyA };
      let nextPartyB = { ...prev.partyB };

      if (['город', 'место составления', 'город договора'].includes(lowerKey)) {
        nextCity = newValue;
      } else if (['дата договора', 'дата'].includes(lowerKey)) {
        nextDate = newValue;
      } else if (['номер договора', 'номер', '№ договора', '№'].includes(lowerKey)) {
        nextNumber = newValue;
        if (prev.number && prev.title.includes(prev.number)) {
          nextTitle = prev.title.replace(prev.number, newValue);
        }
      } else if (['директор стороны а (род. падеж)', 'руководитель стороны а (род. падеж)'].includes(lowerKey)) {
        nextPartyA.directorGenitive = newValue;
      } else if (['директор стороны б (род. падеж)', 'руководитель стороны б (род. падеж)'].includes(lowerKey)) {
        nextPartyB.directorGenitive = newValue;
      } else if (['директор стороны а', 'руководитель стороны а'].includes(lowerKey)) {
        nextPartyA.director = newValue;
      } else if (['директор стороны б', 'руководитель стороны б'].includes(lowerKey)) {
        nextPartyB.director = newValue;
      } else if (['наименование стороны а', 'сторона а'].includes(lowerKey)) {
        nextPartyA.name = newValue;
        if (!nextPartyA.shortName) nextPartyA.shortName = newValue;
      } else if (['наименование стороны б', 'сторона б'].includes(lowerKey)) {
        nextPartyB.name = newValue;
        if (!nextPartyB.shortName) nextPartyB.shortName = newValue;
      }

      return {
        ...prev,
        city: nextCity,
        date: nextDate,
        number: nextNumber,
        title: nextTitle,
        partyA: nextPartyA,
        partyB: nextPartyB,
        customVariables: nextCustom
      };
    });

    // Sync matching questionnaire answers
    setDocument(currentDoc => {
      const qMatches = currentDoc.questionnaire.filter(q => {
        if (!q.affectsVariable) return q.id.toLowerCase() === cleanKey.toLowerCase();
        return (
          q.affectsVariable === cleanKey ||
          q.affectsVariable.toLowerCase() === cleanKey.toLowerCase() ||
          stemsMatch(q.affectsVariable, cleanKey)
        );
      });

      if (qMatches.length > 0) {
        setQaAnswers(prev => {
          const nextAnswers = { ...prev };
          qMatches.forEach(q => {
            if (q.type === 'number') {
              nextAnswers[q.id] = parseFloat(newValue) || 0;
            } else if (q.type === 'boolean') {
              nextAnswers[q.id] = newValue === 'true' || newValue === 'Да';
            } else {
              nextAnswers[q.id] = newValue;
            }
          });
          return nextAnswers;
        });
      }

      return currentDoc;
    });

    showToast(`Переменная [${cleanKey}] обновлена: "${newValue}"`);
  };

  // Add Clause to Document (supports relative positioning above/below target clause, or start/end)
  const handleAddClauseToDocument = (
    clause: Clause,
    targetIndex?: number,
    relativeToClauseId?: string,
    position: 'above' | 'below' | 'start' | 'end' = 'below'
  ) => {
    // Generate guaranteed unique ID across all document clauses
    const isLinked = clause.isLinkedToLibrary !== false && !clause.isAdHoc && !clause.id?.startsWith('adhoc-');
    const origLibId = clause.libraryClauseId || clause.id;
    const existingDocIds = new Set<string>(document.clauses.map(c => c.id || ''));

    const needsNewId = !clause.id || document.clauses.some(c => c.id === clause.id);
    const clauseToAdd: Clause = {
      ...clause,
      id: needsNewId ? generateUniqueClauseId(clause.isAdHoc ? 'adhoc' : 'c', existingDocIds) : clause.id,
      isLinkedToLibrary: isLinked,
      libraryClauseId: isLinked ? origLibId : undefined
    };

    setDocument(prev => {
      let insertIdx = prev.clauses.length;

      if (position === 'start') {
        insertIdx = 0;
      } else if (position === 'end') {
        insertIdx = prev.clauses.length;
      } else if (targetIndex !== undefined && targetIndex >= 0 && targetIndex <= prev.clauses.length) {
        insertIdx = targetIndex;
      } else {
        const relId = relativeToClauseId || selectedClauseId;
        if (relId) {
          const foundIdx = prev.clauses.findIndex(c => c.id === relId);
          if (foundIdx !== -1) {
            insertIdx = position === 'above' ? foundIdx : foundIdx + 1;
          }
        }
      }

      const nextClauses = [...prev.clauses];
      nextClauses.splice(insertIdx, 0, clauseToAdd);

      // Gather any questionnaire questions
      const nextQuestions = [...prev.questionnaire];
      if (clauseToAdd.questions && clauseToAdd.questions.length > 0) {
        clauseToAdd.questions.forEach(q => {
          if (!nextQuestions.some(existing => existing.id === q.id)) {
            nextQuestions.push(q);
          }
        });
      }

      return {
        ...prev,
        clauses: nextClauses,
        questionnaire: nextQuestions
      };
    });

    setSelectedClauseId(clauseToAdd.id);
    showToast(`Добавлено в шаблон: ${clauseToAdd.name}`);
  };

  // Remove Clause from Document (with reference dependency detection)
  const handleRemoveClauseFromDocument = (clauseId: string) => {
    const targetClause = document.clauses.find(c => c.id === clauseId);
    const remainingClauses = document.clauses.filter(c => c.id !== clauseId);

    // Check if other clauses reference this clause ID or Title
    const targetId = targetClause?.id;
    const targetTitle = (targetClause?.titleRu || targetClause?.name || '').trim();
    const referencingClauses = remainingClauses.filter(cl => {
      const text = (cl.contentRu || '') + ' ' + (cl.contentEn || '');
      if (!text.includes('[ref:') && !text.includes('[#')) return false;
      if (targetId && (text.includes(`[ref:${targetId}]`) || text.includes(`[#${targetId}]`))) return true;
      if (targetTitle && (text.includes(`[ref:${targetTitle}]`) || text.includes(`[#${targetTitle}]`))) return true;
      return false;
    });

    if (selectedClauseId === clauseId) {
      setSelectedClauseId(null);
    }
    setDocument(prev => ({
      ...prev,
      clauses: remainingClauses
    }));

    if (referencingClauses.length > 0) {
      const refNames = referencingClauses.map(c => `«${c.name || c.titleRu}»`).join(', ');
      showToast(`Внимание: на удаленный пункт ссылаются: ${refNames}. Проверьте кросс-ссылки.`);
    } else {
      showToast('Пункт удален из конструктора');
    }
  };

  // Change Clause Indentation Level in Document
  const handleChangeClauseLevel = (clauseId: string, delta: number) => {
    setDocument(prev => ({
      ...prev,
      clauses: prev.clauses.map(c => {
        if (c.id === clauseId) {
          const currentLevel = c.level || 0;
          const newLevel = Math.max(0, Math.min(3, currentLevel + delta));
          return { ...c, level: newLevel };
        }
        return c;
      })
    }));
  };

  // Toggle Clause Title Visibility in Document
  const handleToggleClauseTitle = (clauseId: string) => {
    setDocument(prev => {
      const currentDefault = prev.includeTitleInClause;
      return {
        ...prev,
        clauses: prev.clauses.map(c => {
          if (c.id === clauseId) {
            const currentShow = c.showTitle !== undefined ? c.showTitle : currentDefault;
            return { ...c, showTitle: !currentShow };
          }
          return c;
        })
      };
    });
  };

  // Reorder Clause in Document
  const handleReorderClause = (index: number, direction: 'up' | 'down') => {
    const newClauses = [...document.clauses];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newClauses.length) return;

    const temp = newClauses[index];
    newClauses[index] = newClauses[targetIdx];
    newClauses[targetIdx] = temp;

    setDocument(prev => ({ ...prev, clauses: newClauses }));
  };

  // Move clause to arbitrary position (for drag-and-drop)
  const handleMoveClause = (fromIndex: number, toIndex: number) => {
    const newClauses = [...document.clauses];
    if (fromIndex < 0 || fromIndex >= newClauses.length || toIndex < 0 || toIndex >= newClauses.length) return;
    const [moved] = newClauses.splice(fromIndex, 1);
    newClauses.splice(toIndex, 0, moved);
    setDocument(prev => ({ ...prev, clauses: newClauses }));
  };

  /** A library clause was saved: update linked clauses in the open contract and in templates. */
  const syncSavedClauseIntoDocumentAndTemplates = (savedClause: Clause, noChanges?: boolean) => {
    if (noChanges) {
      showToast('Изменений нет — документ оставлен без изменений (0 байт изменено)');
      return;
    }

    const syncedDocLinkedCount = document.clauses.filter(c => isLinkedToLibraryClause(c, savedClause.id)).length;
    setDocument(prev => ({
      ...prev,
      clauses: prev.clauses.map(c => (isLinkedToLibraryClause(c, savedClause.id) ? applyLibraryClause(c, savedClause) : c)),
      questionnaire: upsertQuestions(prev.questionnaire, savedClause.questions)
    }));

    const syncedTemplatesCount = templatesApi.syncLibraryClauseIntoTemplates(savedClause);

    const revLabel = savedClause.rev ? ` (rev ${savedClause.rev})` : '';
    if (syncedDocLinkedCount > 0 || syncedTemplatesCount > 0) {
      showToast(`Сохранен пункт "${savedClause.name}"${revLabel} (обновлено в ${syncedTemplatesCount} шаблон${syncedTemplatesCount === 1 ? 'е' : 'ах'}, в активном документе: ${syncedDocLinkedCount})`);
    } else {
      showToast(`Сохранен пункт "${savedClause.name}"${revLabel} в библиотеке`);
    }
  };

  // Add or update Ad-hoc Clause directly in Document without saving to Library
  const handleConvertClauseToAdHoc = (clauseId: string) => {
    setDocument(prev => {
      const existingDocIds = new Set<string>(prev.clauses.map(c => c.id || ''));
      const updatedClauses = prev.clauses.map(c => {
        if (c.id === clauseId) {
          return {
            ...c,
            id: c.id.startsWith('adhoc-') ? c.id : generateUniqueClauseId('adhoc', existingDocIds),
            isLinkedToLibrary: false,
            libraryClauseId: undefined,
            isAdHoc: true
          };
        }
        return c;
      });
      return {
        ...prev,
        clauses: updatedClauses
      };
    });
    showToast('Пункт отвязан от библиотеки и преобразован в свободный Ad-hoc пункт');
  };

  const handleSaveClauseToDocument = (
    savedClause: Clause,
    relativeToClauseId?: string,
    position: 'above' | 'below' | 'start' | 'end' = 'below'
  ) => {
    setDocument(prev => {
      const exists = prev.clauses.some(c => c.id === savedClause.id);
      let nextClauses: Clause[];
      if (exists) {
        nextClauses = prev.clauses.map(c => c.id === savedClause.id ? savedClause : c);
      } else {
        let insertIdx = prev.clauses.length;

        if (position === 'start') {
          insertIdx = 0;
        } else if (position === 'end') {
          insertIdx = prev.clauses.length;
        } else {
          const relId = relativeToClauseId || selectedClauseId;
          if (relId) {
            const idx = prev.clauses.findIndex(c => c.id === relId);
            if (idx !== -1) {
              insertIdx = position === 'above' ? idx : idx + 1;
            }
          }
        }

        nextClauses = [...prev.clauses];
        nextClauses.splice(insertIdx, 0, savedClause);
      }

      const nextQuestions = [...prev.questionnaire];
      const newClauseQuestions = savedClause.questions || [];
      newClauseQuestions.forEach(q => {
        const existingIdx = nextQuestions.findIndex(existing => existing.id === q.id);
        if (existingIdx >= 0) {
          nextQuestions[existingIdx] = q;
        } else {
          nextQuestions.push(q);
        }
      });

      return {
        ...prev,
        clauses: nextClauses,
        questionnaire: nextQuestions
      };
    });

    setSelectedClauseId(savedClause.id);
    showToast(`Пункт "${savedClause.name}" сохранен в договоре`);
  };

  // ---- Trash (all collections) & audit --------------------------------------

  const handlePurgeAllExpired = async () => {
    const res = await purgeAllExpiredTrash(allFolders, allClauses, deletedTemplates, deletedContracts);
    showToast(
      `Очищено навсегда: папок ${res.purgedFolders}, пунктов ${res.purgedClauses}, ` +
      `шаблонов ${res.purgedTemplates}, договоров ${res.purgedContracts}`
    );
  };

  // Restore a template or contract from the trash
  const handleRestoreTrashDocument = async (collectionName: TrashableCollection, id: string) => {
    await restoreDocument(collectionName, id);
    showToast(collectionName === 'templates' ? 'Шаблон восстановлен' : 'Договор восстановлен');
  };

  // Run Audit
  const handleRunAudit = () => {
    const result = runDocumentAudit(document);
    setAuditResult(result);
    setShowAuditModal(true);
  };

  const {
    schemaWarning, activeConflict, setActiveConflict,
    handleResolveConflictTakeRemote, handleResolveConflictOverwrite, handleResolveConflictSaveCopy,
    selectedFolderId, setSelectedFolderId, selectedCategory, setSelectedCategory,
    expandedFolderIds, setExpandedFolderIds, searchQuery, setSearchQuery, onlyFavorites, setOnlyFavorites,
    handleSaveClauseToLibrary, handleDeleteClauseFromLibrary, handleToggleFavorite,
    handleCreateFolder, handleRenameFolder, handleMoveFolder, handleDeleteFolderCascade,
    handleReorderLibraryClause, handleRestoreTrashGroup, handlePurgeTrashItem,
    setAllFolders, setAllClauses,
  } = library;
  const handleSaveTemplate = templatesApi.handleSaveTemplate;
  const {
    contracts, contractConflict, saveStatus, saveError, lastSavedAt,
    handleOpenContract, handleNewContract, handleDeleteContract, handleRetrySave,
    handleContractConflictTakeRemote, handleContractConflictOverwrite, handleContractConflictSaveCopy,
  } = persistence;

  return {
    mainMode,
    setActiveMainMode,
    templates,
    setTemplates,
    selectedTemplateId,
    setSelectedTemplateId,
    activeTemplate,
    selectedClauseId,
    setSelectedClauseId,
    document,
    setDocument,
    folders,
    setFolders: setAllFolders,
    deletedFolders,
    clauses,
    setClauses: setAllClauses,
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
    setQaAnswers,
    qaStepIndex,
    setQaStepIndex,
    toastMessage,
    showToast,
    showEditModal,
    setShowEditModal,
    clauseToEdit,
    setClauseToEdit,
    showAuditModal,
    setShowAuditModal,
    auditResult,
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
    handleConvertClauseToAdHoc,
    handleDeleteClauseFromLibrary,
    handleToggleFavorite,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolderCascade,
    handleReorderLibraryClause,
    handleRestoreTrashGroup,
    handleRestoreTrashDocument,
    handlePurgeTrashItem,
    handlePurgeAllExpired,
    handleRunAudit,
    handleSaveTemplate,
    handleDeleteTemplate,
    handleSaveCurrentDocToActiveTemplate,
    // Contracts persistence
    contracts,
    deletedContracts,
    deletedTemplates,
    contractConflict,
    handleContractConflictTakeRemote,
    handleContractConflictOverwrite,
    handleContractConflictSaveCopy,
    saveStatus,
    saveError,
    lastSavedAt,
    handleOpenContract,
    handleNewContract,
    handleDeleteContract,
    handleRetrySave
  };
}
