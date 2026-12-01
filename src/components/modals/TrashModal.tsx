import React, { useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  Folder,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Clause, FolderNode } from '../../types';
import {
  PURGE_RETENTION_DAYS,
  daysUntilPurgeable,
  formatTimestampRu,
  isItemPurgeable,
  toMillis,
} from '../../services/firebaseService';

interface TrashModalProps {
  isOpen: boolean;
  onClose: () => void;
  deletedFolders: FolderNode[];
  deletedClauses: Clause[];
  onRestoreGroup: (target: {
    deleteGroup?: string;
    singleType?: 'folders' | 'clauses';
    singleId?: string;
  }) => Promise<void>;
  onPurgeItem: (collectionName: 'folders' | 'clauses', item: FolderNode | Clause) => Promise<void>;
  onPurgeAllExpired: () => Promise<void>;
}

interface TrashEntry {
  key: string;
  deleteGroup?: string;
  folders: FolderNode[];
  clauses: Clause[];
  deletedAtMs: number;
  deletedAtLabel: string;
  deletedBy: string;
}

export const TrashModal: React.FC<TrashModalProps> = ({
  isOpen,
  onClose,
  deletedFolders,
  deletedClauses,
  onRestoreGroup,
  onPurgeItem,
  onPurgeAllExpired,
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const entries = useMemo<TrashEntry[]>(() => {
    const grouped = new Map<string, TrashEntry>();
    const standalone: TrashEntry[] = [];

    for (const f of deletedFolders) {
      const ms = toMillis(f.deletedAt) ?? 0;
      if (f.deleteGroup) {
        const existing = grouped.get(f.deleteGroup);
        if (existing) {
          existing.folders.push(f);
          if (ms > existing.deletedAtMs) {
            existing.deletedAtMs = ms;
            existing.deletedAtLabel = formatTimestampRu(f.deletedAt);
          }
        } else {
          grouped.set(f.deleteGroup, {
            key: `grp:${f.deleteGroup}`,
            deleteGroup: f.deleteGroup,
            folders: [f],
            clauses: [],
            deletedAtMs: ms,
            deletedAtLabel: formatTimestampRu(f.deletedAt),
            deletedBy: f.deletedBy || f.updatedBy || 'неизвестно',
          });
        }
      } else {
        standalone.push({
          key: `folder:${f.id}`,
          folders: [f],
          clauses: [],
          deletedAtMs: ms,
          deletedAtLabel: formatTimestampRu(f.deletedAt),
          deletedBy: f.deletedBy || f.updatedBy || 'неизвестно',
        });
      }
    }

    for (const c of deletedClauses) {
      const ms = toMillis(c.deletedAt) ?? 0;
      if (c.deleteGroup) {
        const existing = grouped.get(c.deleteGroup);
        if (existing) {
          existing.clauses.push(c);
          if (ms > existing.deletedAtMs) {
            existing.deletedAtMs = ms;
            existing.deletedAtLabel = formatTimestampRu(c.deletedAt);
          }
        } else {
          grouped.set(c.deleteGroup, {
            key: `grp:${c.deleteGroup}`,
            deleteGroup: c.deleteGroup,
            folders: [],
            clauses: [c],
            deletedAtMs: ms,
            deletedAtLabel: formatTimestampRu(c.deletedAt),
            deletedBy: c.deletedBy || c.updatedBy || 'неизвестно',
          });
        }
      } else {
        standalone.push({
          key: `clause:${c.id}`,
          folders: [],
          clauses: [c],
          deletedAtMs: ms,
          deletedAtLabel: formatTimestampRu(c.deletedAt),
          deletedBy: c.deletedBy || c.updatedBy || 'неизвестно',
        });
      }
    }

    return [...Array.from(grouped.values()), ...standalone].sort(
      (a, b) => b.deletedAtMs - a.deletedAtMs
    );
  }, [deletedFolders, deletedClauses]);

  const expiredCount = useMemo(() => {
    return (
      deletedFolders.filter((f) => isItemPurgeable(f)).length +
      deletedClauses.filter((c) => isItemPurgeable(c)).length
    );
  }, [deletedFolders, deletedClauses]);

  if (!isOpen) return null;

  const handleRestore = async (entry: TrashEntry) => {
    setBusyKey(`restore:${entry.key}`);
    setErrorMsg(null);
    try {
      if (entry.deleteGroup) {
        await onRestoreGroup({ deleteGroup: entry.deleteGroup });
      } else if (entry.folders.length === 1) {
        await onRestoreGroup({ singleType: 'folders', singleId: entry.folders[0].id });
      } else if (entry.clauses.length === 1) {
        await onRestoreGroup({ singleType: 'clauses', singleId: entry.clauses[0].id });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка при восстановлении из корзины');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurge = async (
    collectionName: 'folders' | 'clauses',
    item: FolderNode | Clause
  ) => {
    setBusyKey(`purge:${collectionName}:${item.id}`);
    setErrorMsg(null);
    try {
      await onPurgeItem(collectionName, item);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не удалось удалить навсегда');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurgeAll = async () => {
    setBusyKey('purge-all');
    setErrorMsg(null);
    try {
      await onPurgeAllExpired();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка при очистке корзины');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-ui-sans">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-300">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                Корзина ({deletedFolders.length + deletedClauses.length})
              </h2>
              <p className="text-xs text-slate-300">
                Мягко удалённые папки и пункты хранятся {PURGE_RETENTION_DAYS} дней для синхронизации с ClauseBuddy
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="px-6 py-3 bg-amber-50/80 border-b border-amber-200/80 flex items-center justify-between gap-3 text-xs text-amber-950 shrink-0 flex-wrap">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Окончательное удаление разрешено правилами Firestore только через{' '}
              <strong>{PURGE_RETENTION_DAYS} дней</strong> после помещения в корзину.
            </span>
          </div>
          {expiredCount > 0 && (
            <button
              type="button"
              onClick={handlePurgeAll}
              disabled={busyKey !== null}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {busyKey === 'purge-all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Очистить старше 30 дней ({expiredCount})</span>
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-50/50">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          {entries.length === 0 ? (
            <div className="py-14 text-center space-y-2 text-slate-500">
              <Trash2 className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">Корзина пуста</p>
              <p className="text-xs text-slate-400">
                Удалённые пункты и папки появятся здесь и смогут быть восстановлены целиком.
              </p>
            </div>
          ) : (
            entries.map((entry) => {
              const totalCount = entry.folders.length + entry.clauses.length;
              const isRestoring = busyKey === `restore:${entry.key}`;
              const allItems: Array<{ type: 'folders' | 'clauses'; item: FolderNode | Clause }> = [
                ...entry.folders.map((f) => ({ type: 'folders' as const, item: f })),
                ...entry.clauses.map((c) => ({ type: 'clauses' as const, item: c })),
              ];

              return (
                <div
                  key={entry.key}
                  className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden"
                >
                  {/* Group header */}
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-800">
                          {entry.folders.length > 0 && entry.clauses.length > 0
                            ? `Удаление папки (${entry.folders.length} пап., ${entry.clauses.length} п.)`
                            : entry.folders.length > 0
                              ? `Удалено папок: ${entry.folders.length}`
                              : entry.clauses.length > 1
                                ? `Удалено пунктов: ${entry.clauses.length}`
                                : entry.clauses[0]?.name || entry.clauses[0]?.titleRu || 'Пункт'}
                        </span>
                        {entry.deleteGroup && totalCount > 1 && (
                          <span className="text-[10px] font-mono bg-slate-200/80 text-slate-600 px-1.5 py-0.5 rounded">
                            группа: {entry.deleteGroup.slice(0, 8)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                        <span>
                          Удалил: <strong className="font-mono text-slate-700">{entry.deletedBy}</strong>
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {entry.deletedAtLabel}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRestore(entry)}
                      disabled={busyKey !== null}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isRestoring ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>{totalCount > 1 ? `Восстановить все (${totalCount})` : 'Восстановить'}</span>
                    </button>
                  </div>

                  {/* Group items */}
                  <div className="divide-y divide-slate-100">
                    {allItems.map(({ type, item }) => {
                      const canPurge = isItemPurgeable(item);
                      const daysLeft = daysUntilPurgeable(item);
                      const isPurging = busyKey === `purge:${type}:${item.id}`;
                      const label =
                        type === 'folders'
                          ? (item as FolderNode).name
                          : (item as Clause).name || (item as Clause).titleRu || `Пункт #${item.id}`;

                      return (
                        <div
                          key={`${type}:${item.id}`}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {type === 'folders' ? (
                              <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-800 truncate">{label}</span>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              rev {item.rev ?? 0}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {!canPurge && (
                              <span
                                className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200"
                                title="Окончательное удаление станет доступно через 30 дней"
                              >
                                ещё {daysLeft} дн.
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={!canPurge || busyKey !== null}
                              onClick={() => handlePurge(type, item)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors ${
                                canPurge
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer'
                                  : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                              }`}
                              title={
                                canPurge
                                  ? 'Удалить документ из Firestore навсегда'
                                  : `Удаление навсегда заблокировано правилами на ${PURGE_RETENTION_DAYS} дней (осталось ${daysLeft} дн.)`
                              }
                            >
                              {isPurging ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              <span>Удалить навсегда</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
