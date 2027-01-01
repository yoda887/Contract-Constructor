import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Download, RefreshCw, Save, X } from 'lucide-react';
import { ClauseConflict } from '../../types';

interface ConflictModalProps {
  conflict: ClauseConflict | null;
  onTakeRemote: () => void;
  onOverwrite: () => Promise<void> | void;
  onSaveCopy: () => Promise<void> | void;
  onCancel: () => void;
}

export const ConflictModal: React.FC<ConflictModalProps> = ({
  conflict,
  onTakeRemote,
  onOverwrite,
  onSaveCopy,
  onCancel,
}) => {
  const [busyAction, setBusyAction] = useState<'overwrite' | 'copy' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!conflict) return null;

  const { localClause, remoteClause, baseRev, remoteRev, remoteUpdatedBy, remoteUpdatedAt } = conflict;

  const runAction = async (action: 'overwrite' | 'copy', fn: () => Promise<void> | void) => {
    setBusyAction(action);
    setErrorMsg(null);
    try {
      await fn();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Помилка під час розв’язання конфлікту');
    } finally {
      setBusyAction(null);
    }
  };

  const hasEnglish = Boolean(
    localClause.titleEn || remoteClause.titleEn || localClause.contentEn || remoteClause.contentEn
  );

  return (
    <div className="fixed inset-0 z-[60] bg-[#0F172A]/35 backdrop-blur-[2px] font-ui-sans flex items-center justify-center p-4 font-ui-sans">
      <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] shadow-[0_20px_60px_rgba(15,23,42,0.16)] border border-amber-300 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-amber-50 border-b border-amber-200 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700 border border-amber-300 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#111827]">
                Конфлікт версій під час збереження пункту
              </h2>
              <p className="text-xs text-amber-950 mt-0.5 leading-relaxed">
                Пункт змінив інший користувач (
                <strong className="font-mono">{remoteUpdatedBy}</strong>,{' '}
                <strong>{remoteUpdatedAt}</strong>). Ваша редакція ґрунтується на версії{' '}
                <span className="font-mono font-bold">rev {baseRev}</span>, а в базі вже{' '}
                <span className="font-mono font-bold">rev {remoteRev}</span>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busyAction !== null}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-amber-100 transition-colors cursor-pointer"
            title="Закрити"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Side-by-side diff */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#F7F9FC]">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Remote version */}
            <div className="bg-white rounded-xl border border-[#BFDBFE] overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-[#EEF4FF] border-b border-[#BFDBFE] flex items-center justify-between">
                <div className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Версія в базі (rev {remoteRev})</span>
                </div>
                <span className="text-[11px] font-mono text-[#1D4ED8] truncate max-w-[200px]">
                  {remoteUpdatedBy}
                </span>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Назва (name)
                  </span>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#E6EAF0] font-semibold text-slate-800">
                    {remoteClause.name || '—'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Заголовок (titleRu)
                  </span>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#E6EAF0] text-slate-800 whitespace-pre-wrap font-mono text-[11px]">
                    {remoteClause.titleRu || '(порожньо)'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Текст (contentRu)
                  </span>
                  <pre className="p-2.5 rounded bg-[#F7F9FC] border border-[#E6EAF0] text-slate-800 whitespace-pre-wrap break-words font-mono text-[11px] max-h-64 overflow-y-auto leading-relaxed">
                    {remoteClause.contentRu || '(порожньо)'}
                  </pre>
                </div>
                {hasEnglish && (
                  <>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Заголовок EN (titleEn)
                      </span>
                      <div className="p-2 rounded bg-[#F7F9FC] border border-[#E6EAF0] text-slate-800 whitespace-pre-wrap font-mono text-[11px]">
                        {remoteClause.titleEn || '(порожньо)'}
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Текст EN (contentEn)
                      </span>
                      <pre className="p-2.5 rounded bg-[#F7F9FC] border border-[#E6EAF0] text-slate-800 whitespace-pre-wrap break-words font-mono text-[11px] max-h-48 overflow-y-auto leading-relaxed">
                        {remoteClause.contentEn || '(порожньо)'}
                      </pre>
                    </div>
                  </>
                )}
                {remoteClause.deleted && (
                  <div className="p-2 rounded bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                    Увага: у базі цей пункт позначено як видалений (у кошику).
                  </div>
                )}
              </div>
            </div>

            {/* Local version */}
            <div className="bg-white rounded-xl border border-amber-200 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                <div className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5 text-amber-600" />
                  <span>Ваша версія (на основі rev {baseRev})</span>
                </div>
                <span className="text-[11px] text-amber-800 font-semibold">Не збережено</span>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Назва (name)
                  </span>
                  <div
                    className={`p-2 rounded border font-semibold text-slate-800 ${
                      localClause.name !== remoteClause.name
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-[#F7F9FC] border-[#E6EAF0]'
                    }`}
                  >
                    {localClause.name || '—'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Заголовок (titleRu)
                  </span>
                  <div
                    className={`p-2 rounded border text-slate-800 whitespace-pre-wrap font-mono text-[11px] ${
                      (localClause.titleRu || '') !== (remoteClause.titleRu || '')
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-[#F7F9FC] border-[#E6EAF0]'
                    }`}
                  >
                    {localClause.titleRu || '(порожньо)'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                    Текст (contentRu)
                  </span>
                  <pre
                    className={`p-2.5 rounded border text-slate-800 whitespace-pre-wrap break-words font-mono text-[11px] max-h-64 overflow-y-auto leading-relaxed ${
                      (localClause.contentRu || '') !== (remoteClause.contentRu || '')
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-[#F7F9FC] border-[#E6EAF0]'
                    }`}
                  >
                    {localClause.contentRu || '(порожньо)'}
                  </pre>
                </div>
                {hasEnglish && (
                  <>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Заголовок EN (titleEn)
                      </span>
                      <div
                        className={`p-2 rounded border text-slate-800 whitespace-pre-wrap font-mono text-[11px] ${
                          (localClause.titleEn || '') !== (remoteClause.titleEn || '')
                            ? 'bg-amber-50/70 border-amber-300'
                            : 'bg-[#F7F9FC] border-[#E6EAF0]'
                        }`}
                      >
                        {localClause.titleEn || '(порожньо)'}
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Текст EN (contentEn)
                      </span>
                      <pre
                        className={`p-2.5 rounded border text-slate-800 whitespace-pre-wrap break-words font-mono text-[11px] max-h-48 overflow-y-auto leading-relaxed ${
                          (localClause.contentEn || '') !== (remoteClause.contentEn || '')
                            ? 'bg-amber-50/70 border-amber-300'
                            : 'bg-[#F7F9FC] border-[#E6EAF0]'
                        }`}
                      >
                        {localClause.contentEn || '(порожньо)'}
                      </pre>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 bg-white border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onTakeRemote}
            disabled={busyAction !== null}
            className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Взяти його версію</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runAction('copy', onSaveCopy)}
              disabled={busyAction !== null}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{busyAction === 'copy' ? 'Створення копії...' : 'Зберегти свою як копію'}</span>
            </button>

            <button
              type="button"
              onClick={() => runAction('overwrite', onOverwrite)}
              disabled={busyAction !== null}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {busyAction === 'overwrite'
                  ? 'Збереження...'
                  : `Зберегти свою поверх (rev ${remoteRev + 1})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
