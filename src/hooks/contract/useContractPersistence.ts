import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ContractDocument, ContractSummary } from '../../types';
import {
  generateContractId,
  serializeContractForSave,
  saveContractToDb,
  getContractFromDb,
  softDeleteDocument,
  subscribeToContracts,
} from '../../services/firebaseService';
import {
  AUTOSAVE_DELAY_MS,
  ContractConflict,
  ContractSaveStatus,
  createBlankDocument,
  errorMessage,
  readLastContractId,
  writeLastContractId,
} from './contractHelpers';

export interface ContractPersistenceOptions {
  isAuthorized: boolean;
  canWrite: boolean;
  document: ContractDocument;
  setDocument: Dispatch<SetStateAction<ContractDocument>>;
  qaAnswers: Record<string, any>;
  setQaAnswers: Dispatch<SetStateAction<Record<string, any>>>;
  selectedTemplateId: string;
  setSelectedTemplateId: (id: string) => void;
  showToast: (msg: string) => void;
}

/**
 * Saving of the open contract to /contracts/{id}: restore of the last contract on startup,
 * debounced autosave with optimistic concurrency (rev), version conflicts,
 * open / new / move-to-trash, and the live list of contracts.
 */
export function useContractPersistence(options: ContractPersistenceOptions) {
  const {
    isAuthorized, canWrite, document, setDocument, qaAnswers, setQaAnswers,
    selectedTemplateId, setSelectedTemplateId, showToast,
  } = options;

  // Saved contracts list ("Мои договоры"); soft-deleted ones go to the Trash
  const [allContracts, setAllContracts] = useState<ContractSummary[]>([]);
  const contracts = useMemo(() => allContracts.filter((c) => !c.deleted), [allContracts]);
  const deletedContracts = useMemo(() => allContracts.filter((c) => c.deleted), [allContracts]);

  // The contract opened last time is opened again once per sign-in
  const [isRestored, setIsRestored] = useState(false);
  // False while there is only the empty placeholder: nothing to show or save
  const [hasOpenContract, setHasOpenContract] = useState(false);

  // Autosave bookkeeping
  const [saveStatus, setSaveStatus] = useState<ContractSaveStatus>('pristine');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveTick, setSaveTick] = useState(0); // bumps after each save to re-check for newer edits
  const lastSavedJsonRef = useRef<string | null>(null);
  const baselinePendingRef = useRef(false); // next payload becomes the baseline instead of being saved
  const saveInFlightRef = useRef<Promise<boolean> | null>(null); // the running write, if any
  // rev of the Firestore version the editor is based on (0 = never saved)
  const baseRevRef = useRef(0);
  const [contractConflict, setContractConflict] = useState<ContractConflict | null>(null);

  /**
   * Marks the editor content as a brand-new, not yet saved contract
   * (after applying a template). Nothing is written until the user fills something in.
   */
  const markFreshContract = () => {
    setHasOpenContract(true);
    setLastSavedAt(null);
    baseRevRef.current = 0;
    setContractConflict(null);
    baselinePendingRef.current = true;
  };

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
    setHasOpenContract(true);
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

  const performSave = useCallback(async (): Promise<boolean> => {
    if (saveInFlightRef.current) return false;
    const snapshot = latestContractRef.current;
    const json = latestJsonRef.current;
    if (json === lastSavedJsonRef.current) return true;

    const write = async (): Promise<boolean> => {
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
        saveInFlightRef.current = null;
        setSaveTick((t) => t + 1);
      }
    };
    saveInFlightRef.current = write();
    return saveInFlightRef.current;
  }, []);

  // Debounced autosave
  useEffect(() => {
    if (!hasOpenContract) return;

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
  }, [contractPayloadJson, hasOpenContract, canWrite, saveTick, performSave, contractConflict]);

  // Warn before closing the tab with unsaved edits
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (canWrite && hasOpenContract && !contractConflict && latestJsonRef.current !== lastSavedJsonRef.current) {
        void performSave();
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [canWrite, hasOpenContract, performSave, contractConflict]);

  /** Saves pending edits of the current contract before switching to another one. */
  const flushBeforeSwitch = async (): Promise<boolean> => {
    if (contractConflict) {
      showToast('Спочатку розв’яжіть конфлікт версій поточного договору');
      return false;
    }
    // An autosave may be running: let it finish, then save what it did not include.
    await saveInFlightRef.current;
    if (!hasOpenContract || !canWrite || latestJsonRef.current === lastSavedJsonRef.current) return true;
    // Repeat if something was typed while the previous write was running.
    while (latestJsonRef.current !== lastSavedJsonRef.current) {
      if (!(await performSave())) {
        showToast('Не вдалося зберегти поточний договір — перехід скасовано');
        return false;
      }
    }
    return true;
  };

  /** Returns true when the requested contract is in the editor. */
  const handleOpenContract = async (contractId: string): Promise<boolean> => {
    if (hasOpenContract && contractId === document.id) return true;
    if (!(await flushBeforeSwitch())) return false;
    try {
      const loaded = await getContractFromDb(contractId);
      if (!loaded || loaded.deleted) {
        showToast('Договір не знайдено — можливо, його видалено');
        return false;
      }
      loadContractIntoState(loaded);
      setSaveStatus(canWrite ? 'saved' : 'readonly');
      showToast(`Відкрито договір «${loaded.title}»`);
      return true;
    } catch (err) {
      showToast(`Помилка завантаження договору: ${errorMessage(err)}`);
      return false;
    }
  };

  /** Leaves no contract open; what was in the editor is dropped. */
  const closeContract = () => {
    writeLastContractId(null);
    lastSavedJsonRef.current = null;
    baselinePendingRef.current = false;
    baseRevRef.current = 0;
    setContractConflict(null);
    setLastSavedAt(null);
    setHasOpenContract(false);
    setSaveStatus('pristine');
    setSelectedTemplateId('');
    setQaAnswers({});
    setDocument(createBlankDocument());
  };

  /**
   * Explicit save ("Создать договор"): writes the contract now, including a fresh one
   * that was not edited yet. Returns true only when the current content is stored.
   */
  const handleSaveContractNow = async (): Promise<boolean> => {
    if (!canWrite) {
      showToast('Недостатньо прав для збереження договору');
      return false;
    }
    if (contractConflict) {
      showToast('Спочатку розв’яжіть конфлікт версій поточного договору');
      return false;
    }
    // An autosave may be running: wait for it, then save whatever it did not include.
    await saveInFlightRef.current;
    if (baseRevRef.current === 0) lastSavedJsonRef.current = null; // never stored yet
    const ok = await performSave();
    if (!ok) showToast('Не вдалося зберегти договір');
    return ok;
  };

  /** Moves a contract to the trash (it can be restored for 30 days). */
  const handleDeleteContract = async (contractId: string) => {
    try {
      await softDeleteDocument('contracts', contractId);
      if (contractId === document.id) closeContract();
      showToast('Договір переміщено в кошик');
    } catch (err) {
      showToast(`Не вдалося видалити договір: ${errorMessage(err)}`);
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
      showToast('Завантажено актуальну версію договору');
    } else {
      closeContract();
      showToast('Договір видалив інший користувач, його закрито');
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
        showToast('Вашу версію договору збережено');
      }
    } catch (err) {
      setSaveError(errorMessage(err));
      setSaveStatus('conflict');
      showToast(`Не вдалося перезаписати договір: ${errorMessage(err)}`);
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
      title: `${prev.title} (копія)`.slice(0, 1000),
    }));
    showToast('Вашу версію буде збережено як новий договір');
  };

  useEffect(() => {
    if (!isAuthorized) {
      setIsRestored(false);
      setHasOpenContract(false);
      setAllContracts([]);
      return;
    }

    const unsubContracts = subscribeToContracts(
      (items) => setAllContracts(items),
      () => setAllContracts([])
    );

    // Try to reopen the contract the user worked on last time.
    const lastId = readLastContractId();
    if (!lastId) {
      setIsRestored(true);
    } else {
      getContractFromDb(lastId)
        .then((loaded) => {
          if (loaded && !loaded.deleted) {
            loadContractIntoState(loaded);
          } else {
            writeLastContractId(null);
          }
        })
        .catch(() => {}) // the list of contracts is still there
        .finally(() => setIsRestored(true));
    }

    return () => unsubContracts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorized]);

  return {
    contracts,
    deletedContracts,
    isRestored,
    hasOpenContract,
    saveStatus,
    saveError,
    lastSavedAt,
    contractConflict,
    markFreshContract,
    flushBeforeSwitch,
    handleOpenContract,
    handleDeleteContract,
    handleSaveContractNow,
    handleRetrySave,
    handleContractConflictTakeRemote,
    handleContractConflictOverwrite,
    handleContractConflictSaveCopy,
  };
}
