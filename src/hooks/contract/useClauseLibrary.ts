import { useEffect, useMemo, useState } from 'react';
import { Clause, ClauseConflict, FolderNode } from '../../types';
import {
  SUPPORTED_SCHEMA_VERSION,
  seedFirestoreIfEmpty,
  subscribeToClauses,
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
  sortByOrderAndName,
  type TrashableCollection,
} from '../../services/firebaseService';

export interface ClauseLibraryCallbacks {
  showToast: (msg: string) => void;
  /** A library clause was created/updated: propagate it into the contract and templates. */
  onLibraryClauseSaved: (clause: Clause, noChanges?: boolean) => void;
  /** A library clause was moved to the trash: remove it from the open contract. */
  onLibraryClauseDeleted: (clauseId: string) => void;
  /** Show the other user's version of a clause in the editor (conflict → "take theirs"). */
  onShowRemoteClause: (clause: Clause) => void;
  onCloseClauseEditor: () => void;
}

/**
 * The clause library: folders and clauses from Firestore (active + trash),
 * library UI state, versioned clause saves with conflict resolution, folders, trash.
 */
export function useClauseLibrary(isAuthorized: boolean, callbacks: ClauseLibraryCallbacks) {
  const { showToast, onLibraryClauseSaved, onLibraryClauseDeleted, onShowRemoteClause, onCloseClauseEditor } = callbacks;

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

  // Library State
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedFolderIds, setExpandedFolderIds] = useState<string[]>(['1', '2', '8', '11']);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  useEffect(() => {
    if (!isAuthorized) {
      setAllClauses([]);
      setAllFolders([]);
      setSchemaWarning(null);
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

    const unsubClauses = subscribeToClauses((dbClauses) => setAllClauses(dbClauses));
    const unsubFolders = subscribeToFolders((dbFolders) => setAllFolders(dbFolders));
    return () => {
      unsubClauses();
      unsubFolders();
    };
  }, [isAuthorized]);

  /** Puts the saved clause into local state right away, then lets the owner propagate it. */
  const afterClauseSaved = (savedClause: Clause, noChanges?: boolean) => {
    setAllClauses(prev => {
      const exists = prev.some(c => c.id === savedClause.id);
      if (exists) {
        return prev.map(c => c.id === savedClause.id ? savedClause : c);
      }
      return [savedClause, ...prev];
    });
    onLibraryClauseSaved(savedClause, noChanges);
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
        afterClauseSaved(created);
        return true;
      }

      // Existing clause -> runTransaction verifying rev == originalSnapshot.rev
      const result = await updateClauseTransactional(originalSnapshot, savedClause);
      if (result.status === 'conflict') {
        setActiveConflict(result.conflict);
        showToast(`Конфликт версий: пункт изменён (${result.conflict.remoteUpdatedBy})`);
        return false;
      }

      afterClauseSaved(result.clause, result.noChanges);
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
    onShowRemoteClause(remote);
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
      afterClauseSaved(result.clause);
      setActiveConflict(null);
      onCloseClauseEditor();
    }
  };

  const handleResolveConflictSaveCopy = async () => {
    if (!activeConflict) return;
    const createdCopy = await duplicateClauseAsCopy(activeConflict.localClause, allClauses);
    afterClauseSaved(createdCopy);
    setActiveConflict(null);
    onCloseClauseEditor();
    showToast(`Создана копия "${createdCopy.name}" (rev 1)`);
  };

  // Soft-delete clause -> moves to Trash (Section 4: NEVER calls deleteDoc)
  const handleDeleteClauseFromLibrary = async (clauseId: string) => {
    const target = allClauses.find((c) => c.id === clauseId);
    if (!target) return;
    try {
      await softDeleteClause(target);
      onLibraryClauseDeleted(clauseId);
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

  return {
    allFolders,
    allClauses,
    setAllFolders,
    setAllClauses,
    folders,
    deletedFolders,
    clauses,
    deletedClauses,
    schemaWarning,
    activeConflict,
    setActiveConflict,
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
    handleSaveClauseToLibrary,
    handleResolveConflictTakeRemote,
    handleResolveConflictOverwrite,
    handleResolveConflictSaveCopy,
    handleDeleteClauseFromLibrary,
    handleToggleFavorite,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolderCascade,
    handleReorderLibraryClause,
    handleRestoreTrashGroup,
    handlePurgeTrashItem,
  };
}
