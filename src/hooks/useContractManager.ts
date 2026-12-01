import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Clause, ClauseConflict, FolderNode, ContractDocument, SampleTemplate, 
  QuestionnaireAnswer, AuditResult, ContractSummary
} from '../types';
import { runDocumentAudit } from '../services/auditService';
import { stemsMatch } from '../utils/variableResolver';
import { generateUniqueClauseId } from '../utils/idGenerator';
import { 
  SUPPORTED_SCHEMA_VERSION,
  seedFirestoreIfEmpty,
  subscribeToClauses,
  subscribeToTemplates,
  subscribeToFolders,
  getMetaSchema,
  createClauseInDb,
  updateClauseTransactional,
  duplicateClauseAsCopy,
  softDeleteClause,
  softDeleteFolderCascade,
  createFolderInDb,
  renameOrMoveFolderTransactional,
  reorderClauseInFolder,
  restoreDeletedItems,
  purgeExpiredDeletedItem,
  purgeAllExpiredTrash,
  sortByOrderAndName,
  saveTemplateToDb,
  generateContractId,
  serializeContractForSave,
  saveContractToDb,
  getContractFromDb,
  softDeleteDocument,
  restoreDocument,
  subscribeToContracts,
  type TrashableCollection,
} from '../services/firebaseService';

/**
 * Autosave state of the open contract:
 * - pristine: freshly created from a template, nothing to save yet
 * - dirty:    there are unsaved edits (save is scheduled)
 * - saving:   write in flight
 * - saved:    Firestore has the current version
 * - error:    last write failed (will retry on next edit or via retry)
 * - conflict: someone else changed or deleted the contract; autosave is paused until resolved
 * - readonly: the user has no write access
 */
export type ContractSaveStatus = 'pristine' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | 'readonly';

/** Another user's version of the open contract (null if they moved it to the trash or it is gone). */
export interface ContractConflict {
  remote: ContractDocument | null;
}

const AUTOSAVE_DELAY_MS = 1500;
const LAST_CONTRACT_KEY = 'contract-constructor:lastContractId';

function readLastContractId(): string | null {
  try {
    return window.localStorage.getItem(LAST_CONTRACT_KEY);
  } catch {
    return null;
  }
}

function writeLastContractId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(LAST_CONTRACT_KEY, id);
    else window.localStorage.removeItem(LAST_CONTRACT_KEY);
  } catch {
    // Storage can be unavailable (private mode, iframe) — not critical.
  }
}

function errorMessage(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  try {
    const parsed = JSON.parse(err.message);
    return parsed?.error || err.message;
  } catch {
    return err.message;
  }
}

function createBlankDocument(): ContractDocument {
  const blankParty = (shortName: string, role: string) => ({
    name: '',
    shortName,
    role,
    code: '',
    address: '',
    director: '',
    directorGenitive: '',
    bankAccount: '',
    bankName: '',
    mfo: '',
    email: '',
    phone: ''
  });
  return {
    id: generateContractId(),
    title: 'НОВЫЙ ДОГОВОР',
    number: 'Б/Н',
    date: new Date().toISOString().split('T')[0],
    city: 'г. Москва',
    partyA: blankParty('Сторона А', 'Поставщик'),
    partyB: blankParty('Сторона Б', 'Покупатель'),
    clauses: [],
    customVariables: {},
    bilingual: false,
    includeTitleInClause: true,
    includeNumbering: true,
    bulletFormat: false,
    questionnaire: [],
    printTitle: true,
    showSystemPreamble: false,
    repeatingLists: {}
  };
}

export function useContractManager(isAuthorized: boolean = false, canWrite: boolean = false) {
  // Main Top Mode: 'drafting' (Конструктор шаблонов) vs 'qa' (Q&A Заполнение)
  const [mainMode, setActiveMainMode] = useState<'drafting' | 'qa'>('drafting');

  // Templates Management State
  // Raw templates from Firestore (includes soft-deleted ones for the Trash)
  const [allTemplates, setTemplates] = useState<SampleTemplate[]>([]);
  const templates = useMemo(() => allTemplates.filter((t) => !t.deleted), [allTemplates]);
  const deletedTemplates = useMemo(() => allTemplates.filter((t) => t.deleted === true), [allTemplates]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  // Raw Library State (includes soft-deleted docs for Trash)
  const [allFolders, setAllFolders] = useState<FolderNode[]>([]);
  const [allClauses, setAllClauses] = useState<Clause[]>([]);

  // Active (non-deleted) & Trash (deleted) views (Section 4, п. 3)
  const folders = useMemo(
    () => sortByOrderAndName(allFolders.filter((f) => !f.deleted)),
    [allFolders]
  );
  const deletedFolders = useMemo(
    () => allFolders.filter((f) => f.deleted === true),
    [allFolders]
  );
  const clauses = useMemo(
    () => sortByOrderAndName(allClauses.filter((c) => !c.deleted)),
    [allClauses]
  );
  const deletedClauses = useMemo(
    () => allClauses.filter((c) => c.deleted === true),
    [allClauses]
  );

  // Schema version guard (Section 2: meta/schema)
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);

  // Optimistic concurrency conflict state (Section 3, п. 1.2)
  const [activeConflict, setActiveConflict] = useState<ClauseConflict | null>(null);

  // Sync with Firestore
  const [isDbLoaded, setIsDbLoaded] = useState<boolean>(false);

  // Restore of the last opened contract: runs once per sign-in, before the default template is applied.
  const [restoreState, setRestoreState] = useState<'pending' | 'restored' | 'none'>('pending');

  useEffect(() => {
    if (!isAuthorized) {
      setAllClauses([]);
      setTemplates([]);
      setAllFolders([]);
      setSchemaWarning(null);
      setIsDbLoaded(false);
      setRestoreState('pending');
      setAllContracts([]);
      return;
    }

    seedFirestoreIfEmpty();

    getMetaSchema()
      .then((schema) => {
        if (schema && typeof schema.schemaVersion === 'number' && schema.schemaVersion > SUPPORTED_SCHEMA_VERSION) {
          setSchemaWarning(
            `Версия схемы базы данных (${schema.schemaVersion}) новее поддерживаемой этим веб-приложением (${SUPPORTED_SCHEMA_VERSION}). Обновите приложение перед сохранением правок.`
          );
        } else {
          setSchemaWarning(null);
        }
      })
      .catch(() => {
        // Non-blocking if meta/schema does not exist yet before migration
      });

    const unsubClauses = subscribeToClauses((dbClauses) => {
      setAllClauses(dbClauses);
    });

    const unsubTemplates = subscribeToTemplates((dbTemplates) => {
      setTemplates(dbTemplates);
    });

    const unsubFolders = subscribeToFolders((dbFolders) => {
      setAllFolders(dbFolders);
    });

    const unsubContracts = subscribeToContracts(
      (items) => setAllContracts(items),
      () => setAllContracts([])
    );

    // Try to reopen the contract the user worked on last time.
    const lastId = readLastContractId();
    if (!lastId) {
      setRestoreState('none');
    } else {
      getContractFromDb(lastId)
        .then((loaded) => {
          if (loaded && !loaded.deleted) {
            loadContractIntoState(loaded);
            setIsDbLoaded(true);
            setRestoreState('restored');
          } else {
            writeLastContractId(null);
            setRestoreState('none');
          }
        })
        .catch(() => setRestoreState('none'));
    }

    return () => {
      unsubClauses();
      unsubTemplates();
      unsubFolders();
      unsubContracts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorized]);

  // On initial DB load ONLY (and only if no saved contract was restored), select default template
  useEffect(() => {
    if (restoreState !== 'none') return;
    if (templates.length === 0 || clauses.length === 0 || isDbLoaded) return;

    // Determine default template from DB on startup
    const targetTemplateId = selectedTemplateId && templates.some(t => t.id === selectedTemplateId)
      ? selectedTemplateId
      : templates[0].id;

    setSelectedTemplateId(targetTemplateId);

    const activeTpl = templates.find(t => t.id === targetTemplateId) || templates[0];
    if (activeTpl) {
      // Build clauses strictly in order of activeTpl.clauses or activeTpl.clauseIds
      const templateClauses: Clause[] = [];
      if (activeTpl.clauses && activeTpl.clauses.length > 0) {
        templateClauses.push(...activeTpl.clauses);
      } else {
        (activeTpl.clauseIds || []).forEach(cid => {
          const found = clauses.find(c => c.id === cid);
          if (found) templateClauses.push(found);
        });
      }

      // Collect clause-level questions
      const clauseQuestions: QuestionnaireAnswer[] = [];
      templateClauses.forEach(c => {
        if (c.questions && c.questions.length > 0) {
          c.questions.forEach(q => {
            if (!clauseQuestions.some(existing => existing.id === q.id)) {
              clauseQuestions.push(q);
            }
          });
        }
      });

      // Combine template questionnaire questions + clause-level questions
      const combinedQuestionnaire = [...(activeTpl.questionnaire || [])];
      clauseQuestions.forEach(cq => {
        if (!combinedQuestionnaire.some(fq => fq.id === cq.id)) {
          combinedQuestionnaire.push(cq);
        }
      });

      setDocument(prev => ({
        ...prev,
        title: `ДОГОВОР (${activeTpl.name.toUpperCase()}) № 2026/01`,
        partyA: { ...prev.partyA, role: activeTpl.partyARole },
        partyB: { ...prev.partyB, role: activeTpl.partyBRole },
        clauses: templateClauses,
        questionnaire: combinedQuestionnaire,
        customVariables: activeTpl.customVariables || {}
      }));

      const initialAns: Record<string, any> = {};
      combinedQuestionnaire.forEach(q => {
        if (q.value !== undefined) initialAns[q.id] = q.value;
      });
      setQaAnswers(initialAns);
      baselinePendingRef.current = true; // fresh from template — don't save until edited
      setIsDbLoaded(true);
    }
  }, [templates, clauses, isDbLoaded, selectedTemplateId, restoreState]);

  // Saved contracts list ("Мои договоры"); soft-deleted ones go to the Trash
  const [allContracts, setAllContracts] = useState<ContractSummary[]>([]);
  const contracts = useMemo(() => allContracts.filter((c) => !c.deleted), [allContracts]);
  const deletedContracts = useMemo(() => allContracts.filter((c) => c.deleted), [allContracts]);

  // Autosave bookkeeping
  const [saveStatus, setSaveStatus] = useState<ContractSaveStatus>('pristine');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveTick, setSaveTick] = useState(0); // bumps after each save to re-check for newer edits
  const lastSavedJsonRef = useRef<string | null>(null);
  const baselinePendingRef = useRef(false); // next payload becomes the baseline instead of being saved
  const saveInFlightRef = useRef(false);
  // rev of the Firestore version the editor is based on (0 = never saved)
  const baseRevRef = useRef(0);
  const [contractConflict, setContractConflict] = useState<ContractConflict | null>(null);

  // Active Draft / Document State
  const [document, setDocument] = useState<ContractDocument>(createBlankDocument);

  // Selection state for active clause in template
  const [selectedClauseId, setSelectedClauseId] = useState<string | null>(null);

  // Library State
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedFolderIds, setExpandedFolderIds] = useState<string[]>(['1', '2', '8', '11']);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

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

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Modals visibility
  const [showEditModal, setShowEditModal] = useState(false);
  const [clauseToEdit, setClauseToEdit] = useState<Clause | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);

  const activeTemplate = useMemo(() => {
    return templates.find(t => t.id === selectedTemplateId) || templates[0];
  }, [templates, selectedTemplateId]);

  // ===========================================================================
  // Contract persistence (autosave to /contracts/{id})
  // ===========================================================================

  /** Puts a contract loaded from Firestore into the editor without triggering a save. */
  const loadContractIntoState = (loaded: ContractDocument) => {
    const {
      qaAnswers: loadedAnswers, templateId,
      updatedAt: _u, updatedBy: _b, rev, deleted: _d, deletedAt: _da, deletedBy: _db,
      ...rest
    } = loaded;
    const blank = createBlankDocument();
    setDocument({
      ...blank,
      ...rest,
      partyA: { ...blank.partyA, ...(rest.partyA || {}) },
      partyB: { ...blank.partyB, ...(rest.partyB || {}) },
    });
    setQaAnswers(loadedAnswers || {});
    setSelectedTemplateId(templateId || '');
    setQaStepIndex(0);
    baselinePendingRef.current = true;
    baseRevRef.current = typeof rev === 'number' ? rev : 0;
    setContractConflict(null);
    setLastSavedAt(loaded.updatedAt ? Date.now() : null);
    writeLastContractId(loaded.id);
  };

  const contractPayloadJson = useMemo(
    () => serializeContractForSave({
      ...document,
      qaAnswers,
      templateId: selectedTemplateId || undefined,
    }),
    [document, qaAnswers, selectedTemplateId]
  );

  // Always-fresh view of the current contract for async handlers
  const latestContractRef = useRef<ContractDocument>(document);
  latestContractRef.current = { ...document, qaAnswers, templateId: selectedTemplateId || undefined };
  const latestJsonRef = useRef(contractPayloadJson);
  latestJsonRef.current = contractPayloadJson;

  const isContractHydrated = restoreState === 'restored' || (restoreState === 'none' && isDbLoaded);

  const performSave = useCallback(async (): Promise<boolean> => {
    if (saveInFlightRef.current) return false;
    const snapshot = latestContractRef.current;
    const json = latestJsonRef.current;
    if (json === lastSavedJsonRef.current) return true;

    saveInFlightRef.current = true;
    setSaveStatus('saving');
    try {
      const result = await saveContractToDb(snapshot, baseRevRef.current);
      if (result.status === 'conflict') {
        setContractConflict({ remote: result.remote });
        setSaveStatus('conflict');
        return false;
      }
      baseRevRef.current = result.rev;
      lastSavedJsonRef.current = json;
      setLastSavedAt(Date.now());
      setSaveError(null);
      setSaveStatus(latestJsonRef.current === json ? 'saved' : 'dirty');
      writeLastContractId(snapshot.id);
      return true;
    } catch (err) {
      setSaveError(errorMessage(err));
      setSaveStatus('error');
      return false;
    } finally {
      saveInFlightRef.current = false;
      setSaveTick((t) => t + 1);
    }
  }, []);

  // Debounced autosave
  useEffect(() => {
    if (!isContractHydrated) return;

    if (baselinePendingRef.current) {
      baselinePendingRef.current = false;
      lastSavedJsonRef.current = contractPayloadJson;
      const isPersisted = baseRevRef.current > 0 || lastSavedAt !== null;
      setSaveStatus(canWrite ? (isPersisted ? 'saved' : 'pristine') : 'readonly');
      return;
    }
    if (!canWrite) {
      setSaveStatus('readonly');
      return;
    }
    if (contractConflict) return; // paused until the user resolves the conflict
    if (contractPayloadJson === lastSavedJsonRef.current) return;
    if (saveInFlightRef.current) return; // re-checked via saveTick when the write finishes

    setSaveStatus((prev) => (prev === 'error' ? 'error' : 'dirty'));
    const timer = window.setTimeout(() => {
      void performSave();
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractPayloadJson, isContractHydrated, canWrite, saveTick, performSave, contractConflict]);

  // Warn before closing the tab with unsaved edits
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (canWrite && isContractHydrated && !contractConflict && latestJsonRef.current !== lastSavedJsonRef.current) {
        void performSave();
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [canWrite, isContractHydrated, performSave, contractConflict]);

  /** Saves pending edits of the current contract before switching to another one. */
  const flushBeforeSwitch = async (): Promise<boolean> => {
    if (contractConflict) {
      showToast('Сначала разрешите конфликт версий текущего договора');
      return false;
    }
    if (!canWrite || latestJsonRef.current === lastSavedJsonRef.current) return true;
    const ok = await performSave();
    if (!ok) {
      showToast('Не удалось сохранить текущий договор — переключение отменено');
    }
    return ok;
  };

  const handleOpenContract = async (contractId: string) => {
    if (contractId === document.id) return;
    if (!(await flushBeforeSwitch())) return;
    try {
      const loaded = await getContractFromDb(contractId);
      if (!loaded || loaded.deleted) {
        showToast('Договор не найден — возможно, он был удалён');
        return;
      }
      loadContractIntoState(loaded);
      setSaveStatus(canWrite ? 'saved' : 'readonly');
      showToast(`Открыт договор «${loaded.title}»`);
    } catch (err) {
      showToast(`Ошибка загрузки договора: ${errorMessage(err)}`);
    }
  };

  /** Replaces the editor with a fresh contract (from the active template if there is one). */
  const startFreshContract = () => {
    setDocument(createBlankDocument());
    setLastSavedAt(null);
    setContractConflict(null);
    baseRevRef.current = 0;
    if (activeTemplate) {
      handleApplyTemplate(activeTemplate);
    } else {
      setQaAnswers({});
      baselinePendingRef.current = true;
    }
  };

  const handleNewContract = async () => {
    if (!(await flushBeforeSwitch())) return;
    startFreshContract();
    showToast('Создан новый договор');
  };

  /** Moves a contract to the trash (it can be restored for 30 days). */
  const handleDeleteContract = async (contractId: string) => {
    try {
      await softDeleteDocument('contracts', contractId);
      if (contractId === document.id) {
        writeLastContractId(null);
        lastSavedJsonRef.current = null;
        startFreshContract();
      }
      showToast('Договор перемещён в корзину');
    } catch (err) {
      showToast(`Не удалось удалить договор: ${errorMessage(err)}`);
    }
  };

  const handleRetrySave = () => {
    void performSave();
  };

  // ---- Contract version conflict resolution --------------------------------

  /** Discard my unsaved edits and load the other user's version. */
  const handleContractConflictTakeRemote = () => {
    const conflict = contractConflict;
    if (!conflict) return;
    if (conflict.remote) {
      loadContractIntoState(conflict.remote);
      setSaveStatus('saved');
      showToast('Загружена актуальная версия договора');
    } else {
      writeLastContractId(null);
      startFreshContract();
      showToast('Договор был удалён другим пользователем — открыт новый договор');
    }
  };

  /** Overwrite the stored version (or a trashed contract) with mine. */
  const handleContractConflictOverwrite = async () => {
    const snapshot = latestContractRef.current;
    const json = latestJsonRef.current;
    setSaveStatus('saving');
    try {
      const result = await saveContractToDb(snapshot, baseRevRef.current, { force: true });
      if (result.status === 'saved') {
        baseRevRef.current = result.rev;
        lastSavedJsonRef.current = json;
        setContractConflict(null);
        setLastSavedAt(Date.now());
        setSaveError(null);
        setSaveStatus('saved');
        showToast('Ваша версия договора сохранена');
      }
    } catch (err) {
      setSaveError(errorMessage(err));
      setSaveStatus('conflict');
      showToast(`Не удалось перезаписать договор: ${errorMessage(err)}`);
    }
  };

  /** Keep both: save my version as a new contract. */
  const handleContractConflictSaveCopy = () => {
    setContractConflict(null);
    baseRevRef.current = 0;
    lastSavedJsonRef.current = null;
    setLastSavedAt(null);
    setDocument((prev) => ({
      ...prev,
      id: generateContractId(),
      title: `${prev.title} (копия)`.slice(0, 1000),
    }));
    showToast('Ваша версия будет сохранена как новый договор');
  };

  // Apply Template
  const handleApplyTemplate = (tpl: SampleTemplate) => {
    setSelectedTemplateId(tpl.id);
    
    // Order clauses strictly according to tpl.clauses or tpl.clauseIds
    const templateClauses: Clause[] = [];
    if (tpl.clauses && tpl.clauses.length > 0) {
      templateClauses.push(...tpl.clauses);
    } else {
      (tpl.clauseIds || []).forEach(cid => {
        const found = clauses.find(c => c.id === cid);
        if (found) templateClauses.push(found);
      });
    }

    const clauseQuestions: QuestionnaireAnswer[] = [];
    templateClauses.forEach(c => {
      if (c.questions && c.questions.length > 0) {
        c.questions.forEach(q => {
          if (!clauseQuestions.some(existing => existing.id === q.id)) {
            clauseQuestions.push(q);
          }
        });
      }
    });

    const combinedQuestionnaire = [...(tpl.questionnaire || [])];
    clauseQuestions.forEach(cq => {
      if (!combinedQuestionnaire.some(fq => fq.id === cq.id)) {
        combinedQuestionnaire.push(cq);
      }
    });

    // Applying a template starts a NEW contract (new id), so the previously
    // filled contract stays intact in Firestore instead of being overwritten.
    setDocument(prev => ({
      ...prev,
      id: generateContractId(),
      title: `ДОГОВОР (${tpl.name.toUpperCase()}) № ${new Date().getFullYear()}/01`,
      partyA: { ...prev.partyA, role: tpl.partyARole },
      partyB: { ...prev.partyB, role: tpl.partyBRole },
      clauses: templateClauses,
      questionnaire: combinedQuestionnaire,
      customVariables: tpl.customVariables || {}
    }));

    const initialAns: Record<string, any> = {};
    combinedQuestionnaire.forEach(q => {
      if (q.value !== undefined) initialAns[q.id] = q.value;
    });
    setQaAnswers(initialAns);
    setQaStepIndex(0);
    setLastSavedAt(null);
    baseRevRef.current = 0;
    setContractConflict(null);
    baselinePendingRef.current = true; // not saved until the user edits something

    showToast(`Загружен шаблон "${tpl.name}" из базы данных`);
  };

  const templateConflictMessage = (name: string) =>
    `Шаблон «${name}» уже изменил другой пользователь. Ваши изменения не сохранены: ` +
    'откройте шаблон заново и повторите.';

  /**
   * Saves a template with optimistic concurrency and puts the stored version
   * (with its new rev) into local state. Returns false on conflict or error.
   */
  const saveTemplateVersioned = async (tpl: SampleTemplate, successMessage: string): Promise<boolean> => {
    try {
      const result = await saveTemplateToDb(tpl);
      if (result.status === 'conflict') {
        showToast(templateConflictMessage(tpl.name));
        return false;
      }
      const stored: SampleTemplate = { ...tpl, rev: result.rev, deleted: false };
      setTemplates(prev =>
        prev.some(t => t.id === tpl.id) ? prev.map(t => (t.id === tpl.id ? stored : t)) : [stored, ...prev]
      );
      showToast(successMessage);
      return true;
    } catch (err) {
      showToast(`Не удалось сохранить шаблон «${tpl.name}»: ${errorMessage(err)}`);
      return false;
    }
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
    await saveTemplateVersioned(updatedTpl, `Шаблон "${activeTemplate.name}" сохранен в базе данных`);
  };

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

  const syncSavedClauseIntoDocumentAndTemplates = (savedClause: Clause, noChanges?: boolean) => {
    setAllClauses(prev => {
      const exists = prev.some(c => c.id === savedClause.id);
      if (exists) {
        return prev.map(c => c.id === savedClause.id ? savedClause : c);
      }
      return [savedClause, ...prev];
    });

    if (noChanges) {
      showToast('Изменений нет — документ оставлен без изменений (0 байт изменено)');
      return;
    }

    const updateLinkedClauseData = (c: Clause, saved: Clause): Clause => {
      return {
        ...saved,
        id: c.id,
        isLinkedToLibrary: true,
        libraryClauseId: saved.id,
        isAdHoc: false,
        level: c.level,
        showTitle: c.showTitle !== undefined ? c.showTitle : saved.showTitle,
        titleRu: c.showTitle === false ? '' : (saved.titleRu || saved.name),
        titleUk: c.showTitle === false ? '' : (saved.titleUk || saved.name),
        titleEn: c.showTitle === false ? '' : (saved.titleEn || saved.name),
        dependsOnClauseId: c.dependsOnClauseId,
        conditionRule: c.conditionRule,
        formatAsTitle: c.formatAsTitle,
        hideNumber: c.hideNumber,
        noAutoSubnumbers: c.noAutoSubnumbers,
        position: c.position,
        repeatClauseField: c.repeatClauseField,
        enabledCondition: c.enabledCondition,
        columnsCount: c.columnsCount,
        isMultiColumn: c.isMultiColumn
      };
    };

    const syncQuestions = (currentQuestions: QuestionnaireAnswer[], newQuestions?: QuestionnaireAnswer[]) => {
      const nextQuestions = [...currentQuestions];
      (newQuestions || []).forEach(q => {
        const existingIdx = nextQuestions.findIndex(existing => existing.id === q.id);
        if (existingIdx >= 0) {
          nextQuestions[existingIdx] = q;
        } else {
          nextQuestions.push(q);
        }
      });
      return nextQuestions;
    };

    let syncedDocLinkedCount = 0;
    setDocument(prev => {
      const updatedClauses = prev.clauses.map(c => {
        const isExactId = c.id === savedClause.id;
        const isLinkedToThis = (c.isLinkedToLibrary !== false && !c.isAdHoc && (c.libraryClauseId === savedClause.id || c.id === savedClause.id));

        if (isExactId || isLinkedToThis) {
          syncedDocLinkedCount++;
          return updateLinkedClauseData(c, savedClause);
        }
        return c;
      });

      return {
        ...prev,
        clauses: updatedClauses,
        questionnaire: syncQuestions(prev.questionnaire, savedClause.questions)
      };
    });

    // Propagate the saved clause into every template that contains it.
    // Done outside the state updater (no side effects there); on a version conflict
    // the change is re-applied once on top of the other user's version.
    const applyClauseToTemplate = (tpl: SampleTemplate): SampleTemplate | null => {
      if (!tpl.clauses || tpl.clauses.length === 0) return null;
      let tplChanged = false;
      const nextTplClauses = tpl.clauses.map(c => {
        const isExactId = c.id === savedClause.id;
        const isLinkedToThis = (c.isLinkedToLibrary !== false && !c.isAdHoc && (c.libraryClauseId === savedClause.id || c.id === savedClause.id));
        if (isExactId || isLinkedToThis) {
          tplChanged = true;
          return updateLinkedClauseData(c, savedClause);
        }
        return c;
      });
      if (!tplChanged) return null;
      return {
        ...tpl,
        clauses: nextTplClauses,
        questionnaire: syncQuestions(tpl.questionnaire || [], savedClause.questions)
      };
    };

    const templatesToSync = templates
      .map(tpl => applyClauseToTemplate(tpl))
      .filter((tpl): tpl is SampleTemplate => tpl !== null);
    const syncedTemplatesCount = templatesToSync.length;

    if (templatesToSync.length > 0) {
      const synced = new Map(templatesToSync.map(t => [t.id, t]));
      setTemplates(prev => prev.map(t => synced.get(t.id) ?? t));
      templatesToSync.forEach(async (updatedTpl) => {
        try {
          let result = await saveTemplateToDb(updatedTpl);
          if (result.status === 'conflict' && result.remote && !result.remote.deleted) {
            const reapplied = applyClauseToTemplate(result.remote);
            if (!reapplied) return; // other version no longer contains the clause
            result = await saveTemplateToDb(reapplied);
          }
          if (result.status === 'conflict') {
            showToast(templateConflictMessage(updatedTpl.name));
          }
        } catch (err) {
          showToast(`Не удалось синхронизировать шаблон "${updatedTpl.name}": ${errorMessage(err)}`);
        }
      });
    }

    const revLabel = savedClause.rev ? ` (rev ${savedClause.rev})` : '';
    if (syncedDocLinkedCount > 0 || syncedTemplatesCount > 0) {
      showToast(`Сохранен пункт "${savedClause.name}"${revLabel} (обновлено в ${syncedTemplatesCount} шаблон${syncedTemplatesCount === 1 ? 'е' : 'ах'}, в активном документе: ${syncedDocLinkedCount})`);
    } else {
      showToast(`Сохранен пункт "${savedClause.name}"${revLabel} в библиотеке`);
    }
  };

  // Clause Library Operations (Schema v2: runTransaction + rev check + conflict modal)
  const handleSaveClauseToLibrary = async (
    savedClause: Clause,
    originalSnapshot?: Clause | null
  ): Promise<boolean> => {
    try {
      const existingInLibrary = originalSnapshot
        ? allClauses.find((c) => c.id === originalSnapshot.id)
        : allClauses.find((c) => c.id === savedClause.id);

      if (!originalSnapshot || !existingInLibrary) {
        // Brand new clause -> random 16-char [a-z0-9] ID, rev: 1, serverTimestamp()
        const created = await createClauseInDb(savedClause, allClauses);
        syncSavedClauseIntoDocumentAndTemplates(created);
        return true;
      }

      // Existing clause -> runTransaction verifying rev == originalSnapshot.rev
      const result = await updateClauseTransactional(originalSnapshot, savedClause);
      if (result.status === 'conflict') {
        setActiveConflict(result.conflict);
        showToast(`Конфликт версий: пункт изменён (${result.conflict.remoteUpdatedBy})`);
        return false;
      }

      syncSavedClauseIntoDocumentAndTemplates(result.clause, result.noChanges);
      return true;
    } catch (err: any) {
      console.error('Save clause error:', err);
      showToast(`Ошибка сохранения: ${err?.message || 'проверьте права доступа'}`);
      return false;
    }
  };

  // Conflict Resolution Handlers (Section 3, п. 1.2)
  const handleResolveConflictTakeRemote = () => {
    if (!activeConflict) return;
    const remote = activeConflict.remoteClause;
    setAllClauses((prev) => prev.map((c) => (c.id === remote.id ? remote : c)));
    setClauseToEdit(remote);
    setActiveConflict(null);
    showToast(`Загружена актуальная версия из базы (rev ${remote.rev})`);
  };

  const handleResolveConflictOverwrite = async () => {
    if (!activeConflict) return;
    const result = await updateClauseTransactional(
      activeConflict.remoteClause,
      activeConflict.localClause,
      { forceOverwrite: true }
    );
    if (result.status === 'saved') {
      syncSavedClauseIntoDocumentAndTemplates(result.clause);
      setActiveConflict(null);
      setShowEditModal(false);
    }
  };

  const handleResolveConflictSaveCopy = async () => {
    if (!activeConflict) return;
    const createdCopy = await duplicateClauseAsCopy(activeConflict.localClause, allClauses);
    syncSavedClauseIntoDocumentAndTemplates(createdCopy);
    setActiveConflict(null);
    setShowEditModal(false);
    showToast(`Создана копия "${createdCopy.name}" (rev 1)`);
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

  // Soft-delete clause -> moves to Trash (Section 4: NEVER calls deleteDoc)
  const handleDeleteClauseFromLibrary = async (clauseId: string) => {
    const target = allClauses.find((c) => c.id === clauseId);
    if (!target) return;
    try {
      await softDeleteClause(target);
      setDocument(prev => ({
        ...prev,
        clauses: prev.clauses.filter(c => c.id !== clauseId && c.libraryClauseId !== clauseId)
      }));
      showToast(`Пункт «${target.name || target.titleRu}» перемещён в корзину`);
    } catch (err: any) {
      console.error('Soft delete clause error:', err);
      showToast(`Не удалось переместить в корзину: ${err?.message || 'ошибка'}`);
    }
  };

  const handleToggleFavorite = async (clauseId: string) => {
    const target = allClauses.find(c => c.id === clauseId);
    if (!target) return;
    try {
      const updated = { ...target, isFavorite: !target.isFavorite };
      const res = await updateClauseTransactional(target, updated);
      if (res.status === 'conflict') {
        setActiveConflict(res.conflict);
      }
    } catch (err: any) {
      showToast(`Ошибка обновления «Избранное»: ${err?.message || 'ошибка'}`);
    }
  };

  // Folder Operations (Section 3, п. 7 & Section 4, п. 2)
  const handleCreateFolder = async (name: string, parentId: string = '') => {
    try {
      const created = await createFolderInDb(name, parentId, allFolders);
      if (parentId && !expandedFolderIds.includes(parentId)) {
        setExpandedFolderIds((prev) => [...prev, parentId]);
      }
      showToast(`Создана папка «${created.name}»`);
    } catch (err: any) {
      showToast(`Ошибка создания папки: ${err?.message || 'ошибка'}`);
    }
  };

  const handleRenameFolder = async (folder: FolderNode, newName: string) => {
    try {
      await renameOrMoveFolderTransactional(folder, { name: newName }, allFolders);
      showToast(`Папка переименована в «${newName.trim()}»`);
    } catch (err: any) {
      showToast(`Ошибка переименования: ${err?.message || 'ошибка'}`);
    }
  };

  const handleMoveFolder = async (folder: FolderNode, newParentId: string) => {
    try {
      await renameOrMoveFolderTransactional(folder, { parentId: newParentId }, allFolders);
      showToast(`Папка «${folder.name}» перемещена`);
    } catch (err: any) {
      showToast(`Ошибка перемещения: ${err?.message || 'ошибка'}`);
    }
  };

  const handleDeleteFolderCascade = async (folderId: string) => {
    const target = allFolders.find((f) => f.id === folderId);
    if (!target) return;
    try {
      const res = await softDeleteFolderCascade(folderId, allFolders, allClauses);
      if (selectedFolderId === folderId) {
        setSelectedFolderId(null);
      }
      showToast(
        `В корзину перемещено: папок ${res.foldersCount}, пунктов ${res.clausesCount}`
      );
    } catch (err: any) {
      showToast(`Ошибка удаления папки: ${err?.message || 'ошибка'}`);
    }
  };

  const handleReorderLibraryClause = async (
    clauseId: string,
    folderId: string,
    direction: 'up' | 'down'
  ) => {
    const siblings = sortByOrderAndName(
      clauses.filter((c) => (c.folderId || '') === folderId)
    );
    const currentIdx = siblings.findIndex((c) => c.id === clauseId);
    if (currentIdx === -1) return;
    const targetIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;
    try {
      await reorderClauseInFolder(clauseId, folderId, targetIdx, allClauses);
    } catch (err: any) {
      showToast(`Ошибка изменения порядка: ${err?.message || 'ошибка'}`);
    }
  };

  // Trash Operations (Section 4)
  const handleRestoreTrashGroup = async (target: {
    deleteGroup?: string;
    singleType?: 'folders' | 'clauses';
    singleId?: string;
  }) => {
    const res = await restoreDeletedItems(target, allFolders, allClauses);
    showToast(
      `Восстановлено: папок ${res.foldersRestored}, пунктов ${res.clausesRestored}`
    );
  };

  const handlePurgeTrashItem = async (
    collectionName: 'folders' | 'clauses' | TrashableCollection,
    item: { id: string; deleted?: boolean; deletedAt?: any }
  ) => {
    await purgeExpiredDeletedItem(collectionName, item);
    showToast('Документ удалён навсегда');
  };

  const handlePurgeAllExpired = async () => {
    const res = await purgeAllExpiredTrash(allFolders, allClauses, deletedTemplates, deletedContracts);
    showToast(
      `Очищено навсегда: папок ${res.purgedFolders}, пунктов ${res.purgedClauses}, ` +
      `шаблонов ${res.purgedTemplates}, договоров ${res.purgedContracts}`
    );
  };

  // Run Audit
  const handleRunAudit = () => {
    const result = runDocumentAudit(document);
    setAuditResult(result);
    setShowAuditModal(true);
  };

  // Save template
  const handleSaveTemplate = async (tpl: SampleTemplate) => {
    await saveTemplateVersioned(tpl, `Шаблон "${tpl.name}" сохранен`);
  };

  // Delete template: moves it to the trash (restorable for 30 days).
  // The open contract is NOT touched: it keeps its clauses even if it was created from this template.
  const handleDeleteTemplate = async (templateId: string) => {
    try {
      await softDeleteDocument('templates', templateId);
    } catch (err) {
      showToast(`Не удалось удалить шаблон: ${errorMessage(err)}`);
      return;
    }
    setTemplates(prev => prev.map(t => (t.id === templateId ? { ...t, deleted: true } : t)));
    if (selectedTemplateId === templateId) {
      setSelectedTemplateId('');
    }
    showToast('Шаблон перемещён в корзину');
  };

  // Restore a template or contract from the trash
  const handleRestoreTrashDocument = async (collectionName: TrashableCollection, id: string) => {
    await restoreDocument(collectionName, id);
    showToast(collectionName === 'templates' ? 'Шаблон восстановлен' : 'Договор восстановлен');
  };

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
