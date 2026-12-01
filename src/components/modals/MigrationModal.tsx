import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  MigrationResult,
  MigrationStatus,
  exportFullDatabaseBackup,
  inspectMigrationStatus,
  runMigrationToV2,
} from '../../services/firebaseService';

interface MigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportXml?: () => void;
  showToast?: (msg: string) => void;
}

export const MigrationModal: React.FC<MigrationModalProps> = ({
  isOpen,
  onClose,
  onExportXml,
  showToast,
}) => {
  const [status, setStatus] = useState<MigrationStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [backupDone, setBackupDone] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [result, setResult] = useState<MigrationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoadingStatus(true);
    setErrorMsg(null);
    try {
      const s = await inspectMigrationStatus();
      setStatus(s);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не удалось проверить состояние базы');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStatus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDownloadJsonBackup = async () => {
    setBackingUp(true);
    setErrorMsg(null);
    try {
      const backup = await exportFullDatabaseBackup();
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = `firestore-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupDone(true);
      if (showToast) showToast('Резервная копия JSON скачана');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка при выгрузке резервной копии');
    } finally {
      setBackingUp(false);
    }
  };

  const handleRunMigration = async () => {
    setMigrating(true);
    setErrorMsg(null);
    setProgress({ current: 0, total: 0 });
    try {
      const res = await runMigrationToV2((current, total) => {
        setProgress({ current, total });
      });
      setResult(res);
      await loadStatus();
      if (showToast) {
        showToast(
          `Миграция завершена: папок ${res.migratedFolders}, клауз ${res.migratedClauses}`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка при миграции базы');
    } finally {
      setMigrating(false);
    }
  };

  const copyJson = (key: string, obj: any) => {
    navigator.clipboard.writeText(JSON.stringify(obj, null, 2));
    setCopiedKey(key);
    if (showToast) showToast('JSON скопирован');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const needsMigration =
    status !== null &&
    (status.legacyClauses > 0 ||
      status.legacyFolders > 0 ||
      !status.hasMetaSchema ||
      !status.hasAttributeDefs);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-ui-sans">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Бэкап и миграция базы → Schema v2</h2>
              <p className="text-xs text-slate-300">
                Подготовка Firestore для совместной работы с Word-надстройкой ClauseBuddy
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={migrating}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="font-medium break-words">{errorMsg}</div>
            </div>
          )}

          {/* Step 1: Backup */}
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-sm">
                Шаг 1. Резервная копия (обязательно перед миграцией)
              </h3>
              {backupDone && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Скачано</span>
                </span>
              )}
            </div>
            <p className="text-slate-700 leading-relaxed">
              Скачайте полную JSON-копию всех коллекций Firestore (<code>folders</code>,{' '}
              <code>clauses</code>, <code>templates</code>, <code>contracts</code>,{' '}
              <code>meta</code>) и актуальный <code>clauses.xml</code>.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                disabled={backingUp || migrating}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {backingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Скачать JSON-бэкап Firestore</span>
              </button>
              {onExportXml && (
                <button
                  type="button"
                  onClick={onExportXml}
                  disabled={migrating}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 text-emerald-600" />
                  <span>Скачать clauses.xml</span>
                </button>
              )}
            </div>
          </div>

          {/* Step 2: Live Status */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-sm">
                Шаг 2. Состояние текущей базы Firestore
              </h3>
              <button
                type="button"
                onClick={loadStatus}
                disabled={loadingStatus || migrating}
                className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
                <span>Обновить</span>
              </button>
            </div>

            {loadingStatus && !status ? (
              <div className="py-4 text-center text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Проверка документов...</span>
              </div>
            ) : status ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-semibold">Папки (folders)</div>
                  <div className="text-lg font-black text-slate-900 mt-0.5">{status.totalFolders}</div>
                  <div
                    className={`text-[10px] font-bold mt-0.5 ${
                      status.legacyFolders > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {status.legacyFolders > 0
                      ? `Требуют миграции: ${status.legacyFolders}`
                      : 'Все в v2'}
                  </div>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-semibold">Клаузы (clauses)</div>
                  <div className="text-lg font-black text-slate-900 mt-0.5">{status.totalClauses}</div>
                  <div
                    className={`text-[10px] font-bold mt-0.5 ${
                      status.legacyClauses > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {status.legacyClauses > 0
                      ? `Требуют миграции: ${status.legacyClauses}`
                      : 'Все в v2'}
                  </div>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-semibold">meta/schema</div>
                  <div className="text-lg font-black text-slate-900 mt-0.5">
                    {status.hasMetaSchema ? `v${status.schemaVersion}` : 'Нет'}
                  </div>
                  <div
                    className={`text-[10px] font-bold mt-0.5 ${
                      status.hasMetaSchema ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {status.hasMetaSchema ? 'Создан' : 'Будет создан (v2)'}
                  </div>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-semibold">meta/attributeDefs</div>
                  <div className="text-lg font-black text-slate-900 mt-0.5">
                    {status.hasAttributeDefs ? 'Есть' : 'Нет'}
                  </div>
                  <div
                    className={`text-[10px] font-bold mt-0.5 ${
                      status.hasAttributeDefs ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {status.hasAttributeDefs ? 'Готов' : 'Будет создан'}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Step 3: Run Migration */}
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
            <h3 className="font-extrabold text-slate-900 text-sm">
              Шаг 3. Выполнить миграцию документов на Schema v2
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-700">
              <li>
                Добавит недостающие поля: <code>rev: 1</code>, <code>deleted: false</code>,{' '}
                <code>deletedAt: null</code>, <code>updatedBy: "migration"</code>, <code>order</code> (шаг 1000),{' '}
                <code>parentId: ""</code> / <code>folderId: ""</code>, пустые строки, <code>[]</code> и <code>{'{}'}</code>.
              </li>
              <li>
                Переведёт строковые ISO-даты <code>createdAt</code> / <code>updatedAt</code> в тип Firestore{' '}
                <code>Timestamp</code>.
              </li>
              <li>
                Сохранит все существующие и незнакомые поля (<code>merge: true</code>), создаст{' '}
                <code>meta/schema</code> (<code>schemaVersion: 2</code>) и <code>meta/attributeDefs</code>.
              </li>
            </ul>

            {migrating && (
              <div className="space-y-1.5 p-3 bg-white rounded-xl border border-emerald-200">
                <div className="flex justify-between font-bold text-emerald-900">
                  <span>Миграция документов...</span>
                  <span>
                    {progress.current} / {progress.total}
                  </span>
                </div>
                <div className="w-full bg-emerald-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-emerald-600 h-2 rounded-full transition-all"
                    style={{
                      width: `${progress.total > 0 ? Math.min(100, (progress.current / progress.total) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <button
                type="button"
                onClick={handleRunMigration}
                disabled={migrating || (!needsMigration && status !== null)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {migrating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>
                  {migrating
                    ? 'Выполняется миграция...'
                    : needsMigration
                      ? 'Запустить миграцию v2'
                      : 'База уже соответствует Schema v2'}
                </span>
              </button>

              {!needsMigration && status && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Все документы переведены на v2</span>
                </span>
              )}
            </div>
          </div>

          {/* Sample migrated JSON output */}
          {result && (
            <div className="space-y-3 p-4 rounded-xl bg-slate-900 text-slate-100">
              <div className="flex items-center gap-2 text-emerald-400 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Миграция выполнена: обновлено папок — {result.migratedFolders}, клауз —{' '}
                  {result.migratedClauses}
                  {result.createdMetaSchema ? ', создан meta/schema (v2)' : ''}
                </span>
              </div>

              {result.sampleFolder && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300">
                      Пример реального документа folders/{result.sampleFolder.id}:
                    </span>
                    <button
                      type="button"
                      onClick={() => copyJson('folder', result.sampleFolder)}
                      className="text-blue-400 hover:text-blue-300 flex items-center gap-1 text-[11px] cursor-pointer"
                    >
                      {copiedKey === 'folder' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>Копировать</span>
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-950 text-[11px] font-mono overflow-x-auto max-h-44">
                    {JSON.stringify(result.sampleFolder, null, 2)}
                  </pre>
                </div>
              )}

              {result.sampleClause && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300">
                      Пример реального документа clauses/{result.sampleClause.id}:
                    </span>
                    <button
                      type="button"
                      onClick={() => copyJson('clause', result.sampleClause)}
                      className="text-blue-400 hover:text-blue-300 flex items-center gap-1 text-[11px] cursor-pointer"
                    >
                      {copiedKey === 'clause' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>Копировать</span>
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-950 text-[11px] font-mono overflow-x-auto max-h-56">
                    {JSON.stringify(result.sampleClause, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={migrating}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
