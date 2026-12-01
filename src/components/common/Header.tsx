import React from 'react';
import { FileText, Layers, CloudCheck, Cloud, CloudOff, Loader2, Lock, Maximize2, Minimize2, KeyRound, LogOut, Database, FolderOpen } from 'lucide-react';
import type { ContractSaveStatus } from '../../hooks/useContractManager';
import { ContractDocument } from '../../types';

interface HeaderProps {
  mainMode: 'drafting' | 'qa';
  onModeChange: (mode: 'drafting' | 'qa') => void;
  document: ContractDocument;
  onRunAudit?: () => void;
  onOpenNewClauseModal?: () => void;
  onOpenTemplateModal?: () => void;
  showToast?: (msg: string) => void;
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  userEmail?: string | null;
  isOwnerAdmin?: boolean;
  onOpenApiAccessModal?: () => void;
  onOpenMigrationModal?: () => void;
  onLogout?: () => void;
  saveStatus?: ContractSaveStatus;
  saveError?: string | null;
  lastSavedAt?: number | null;
  onRetrySave?: () => void;
  onOpenContractsModal?: () => void;
}

const SAVE_STATUS_VIEW: Record<ContractSaveStatus, { label: string; dot: string; text: string }> = {
  pristine: { label: 'Новый договор — сохранится после первой правки', dot: 'bg-slate-400', text: 'text-slate-300' },
  dirty: { label: 'Есть несохранённые изменения', dot: 'bg-amber-400', text: 'text-amber-200' },
  saving: { label: 'Сохранение…', dot: 'bg-blue-400', text: 'text-blue-200' },
  saved: { label: 'Сохранено в облаке', dot: 'bg-emerald-500', text: 'text-slate-200' },
  error: { label: 'Ошибка сохранения — повторить', dot: 'bg-rose-500', text: 'text-rose-200' },
  conflict: { label: 'Конфликт версий — нужно решение', dot: 'bg-orange-500', text: 'text-orange-200' },
  readonly: { label: 'Только просмотр', dot: 'bg-slate-500', text: 'text-slate-300' },
};

const SaveStatusIcon: React.FC<{ status: ContractSaveStatus }> = ({ status }) => {
  switch (status) {
    case 'saving':
      return <Loader2 className="w-3.5 h-3.5 text-blue-300 animate-spin" />;
    case 'saved':
      return <CloudCheck className="w-3.5 h-3.5 text-emerald-400" />;
    case 'error':
      return <CloudOff className="w-3.5 h-3.5 text-rose-400" />;
    case 'conflict':
      return <CloudOff className="w-3.5 h-3.5 text-orange-400" />;
    case 'readonly':
      return <Lock className="w-3.5 h-3.5 text-slate-400" />;
    default:
      return <Cloud className="w-3.5 h-3.5 text-slate-400" />;
  }
};

export const Header: React.FC<HeaderProps> = ({
  mainMode,
  onModeChange,
  isZenMode = false,
  onToggleZenMode,
  userEmail,
  isOwnerAdmin = false,
  onOpenApiAccessModal,
  onOpenMigrationModal,
  onLogout,
  saveStatus = 'pristine',
  saveError,
  lastSavedAt,
  onRetrySave,
  onOpenContractsModal
}) => {
  const statusView = SAVE_STATUS_VIEW[saveStatus];
  const statusTitle = saveStatus === 'error' && saveError
    ? `Ошибка: ${saveError}`
    : lastSavedAt
      ? `Последнее сохранение: ${new Date(lastSavedAt).toLocaleTimeString('ru-RU')}`
      : statusView.label;

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 shadow-sm shrink-0 font-ui-sans">
      <div className="max-w-[1700px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
        
        {/* APP BRAND & TITLE */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2">
            <span className="font-extrabold text-sm tracking-tight bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">
              Конструктор Договоров
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30 font-mono">
              v2.5 Pro
            </span>
          </div>

          {/* CLOUD AUTOSAVE STATUS INDICATOR (real state of /contracts autosave) */}
          <button
            type="button"
            onClick={saveStatus === 'error' ? onRetrySave : undefined}
            disabled={saveStatus !== 'error'}
            title={statusTitle}
            aria-live="polite"
            className={`hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700/80 text-[11px] font-medium shadow-2xs ${
              saveStatus === 'error' ? 'cursor-pointer hover:bg-slate-700 border-rose-500/60' : 'cursor-default'
            }`}
          >
            <span className={`relative inline-flex rounded-full h-2 w-2 ${statusView.dot}`}></span>
            <SaveStatusIcon status={saveStatus} />
            <span className={`${statusView.text} max-w-[220px] truncate`}>{statusView.label}</span>
          </button>
        </div>

        {/* MAIN MODE SWITCHER (КОНСТРУКТОР vs Q&A АНКЕТА) */}
        <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700/80">
          <button
            type="button"
            onClick={() => onModeChange('drafting')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              mainMode === 'drafting'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>1. Конструктор шаблонов</span>
          </button>
          
          <button
            type="button"
            onClick={() => onModeChange('qa')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${
              mainMode === 'qa'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>2. Q&A Анкета договора</span>
          </button>
        </div>

        {/* RIGHT CONTROLS: MIGRATION, API ACCESS, ZEN MODE, ACCOUNT */}
        <div className="flex items-center space-x-2">
          {onOpenContractsModal && (
            <button
              type="button"
              onClick={onOpenContractsModal}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer border bg-slate-800 text-slate-200 hover:text-white hover:bg-slate-700 border-slate-700"
              title="Мои договоры: открыть, создать, удалить"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Договоры</span>
            </button>
          )}

          {isOwnerAdmin && onOpenMigrationModal && (
            <button
              type="button"
              onClick={onOpenMigrationModal}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer border bg-slate-800 text-emerald-300 hover:text-white hover:bg-slate-700 border-slate-700"
              title="Резервная копия и миграция Firestore на Schema v2 (ClauseBuddy)"
            >
              <Database className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Миграция v2</span>
            </button>
          )}

          {isOwnerAdmin && onOpenApiAccessModal && (
            <button
              type="button"
              onClick={onOpenApiAccessModal}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer border bg-slate-800 text-blue-300 hover:text-white hover:bg-slate-700 border-slate-700"
              title="Управление API доступом и ботами"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">API доступ</span>
            </button>
          )}

          {onToggleZenMode && (
            <button
              type="button"
              onClick={onToggleZenMode}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer border ${
                isZenMode
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/50 shadow-sm'
                  : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border-slate-700'
              }`}
              title={isZenMode ? "Выйти из режима фокуса (Zen Mode)" : "Развернуть лист договора на весь экран (Zen Mode)"}
            >
              {isZenMode ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Обычный режим</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
                  <span className="hidden md:inline">Zen Mode</span>
                </>
              )}
            </button>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center space-x-1.5 cursor-pointer border bg-slate-800/80 text-slate-300 hover:text-white hover:bg-rose-600/80 hover:border-rose-500 border-slate-700"
              title={userEmail ? `Выйти (${userEmail})` : 'Выйти из аккаунта'}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline max-w-[140px] truncate">{userEmail || 'Выйти'}</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
};

