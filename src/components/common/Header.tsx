import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CloudCheck,
  Cloud,
  CloudOff,
  Loader2,
  Lock,
  KeyRound,
  LogOut,
  Database,
  MoreVertical,
  FolderOpen,
  FileUp,
  FileDown,
  Settings,
  SlidersHorizontal,
  Layers,
  Copy,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type { ContractSaveStatus } from '../../hooks/useContractManager';
import { ContractDocument } from '../../types';
import { useClickOutside } from '../../hooks/ui/useClickOutside';

export type WorkspaceTab = 'constructor' | 'qa' | 'preview';

interface HeaderProps {
  workspaceTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onBackToDashboard: () => void;
  document: ContractDocument;
  onSaveTemplate?: () => void;
  onOpenTemplateModal?: () => void;
  onOpenDocxImportModal?: () => void;
  onDownloadDocx?: () => void;
  onCopyText?: () => void;
  onPrint?: () => void;
  onRunAudit?: () => void;
  onOpenSettings?: () => void;
  onOpenVariables?: () => void;
  userEmail?: string | null;
  isOwnerAdmin?: boolean;
  canWrite?: boolean;
  onOpenApiAccessModal?: () => void;
  onOpenMigrationModal?: () => void;
  onLogout?: () => void;
  saveStatus?: ContractSaveStatus;
  saveError?: string | null;
  lastSavedAt?: number | null;
  onRetrySave?: () => void;
}

const SAVE_STATUS_VIEW: Record<ContractSaveStatus, { label: string; text: string }> = {
  pristine: { label: 'Новый черновик', text: 'text-slate-400' },
  dirty: { label: 'Есть изменения', text: 'text-amber-600' },
  saving: { label: 'Сохранение…', text: 'text-[#2563EB]' },
  saved: { label: 'Черновик сохранён', text: 'text-slate-500' },
  error: { label: 'Ошибка сохранения', text: 'text-rose-600' },
  conflict: { label: 'Конфликт версий', text: 'text-orange-600' },
  readonly: { label: 'Только чтение', text: 'text-slate-400' },
};

const SaveStatusIcon: React.FC<{ status: ContractSaveStatus }> = ({ status }) => {
  switch (status) {
    case 'saving':
      return <Loader2 className="w-3.5 h-3.5 text-[#2563EB] animate-spin shrink-0" />;
    case 'saved':
      return <CloudCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />;
    case 'error':
      return <CloudOff className="w-3.5 h-3.5 text-rose-600 shrink-0" />;
    case 'conflict':
      return <CloudOff className="w-3.5 h-3.5 text-orange-600 shrink-0" />;
    case 'readonly':
      return <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    default:
      return <Cloud className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
};

function getInitials(email?: string | null): string {
  if (!email) return 'U';
  const local = email.split('@')[0] || 'U';
  return local.slice(0, 1).toUpperCase();
}

function getDisplayName(email?: string | null): string {
  if (!email) return 'Аккаунт';
  return email.split('@')[0] || email;
}

export const BrandLogoMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="7" fill="#2563EB" />
    <rect x="9.5" y="7.5" width="13" height="17" rx="2.5" fill="#FFFFFF" fillOpacity="0.96" />
    <rect x="12.5" y="12" width="7" height="1.8" rx="0.9" fill="#2563EB" />
    <rect x="12.5" y="15.8" width="7" height="1.8" rx="0.9" fill="#93C5FD" />
    <rect x="12.5" y="19.6" width="4.5" height="1.8" rx="0.9" fill="#93C5FD" />
  </svg>
);

export const Header: React.FC<HeaderProps> = ({
  workspaceTab,
  onTabChange,
  onBackToDashboard,
  document,
  onSaveTemplate,
  onOpenTemplateModal,
  onOpenDocxImportModal,
  onDownloadDocx,
  onCopyText,
  onPrint,
  onRunAudit,
  onOpenSettings,
  onOpenVariables,
  userEmail,
  isOwnerAdmin = false,
  canWrite = true,
  onOpenApiAccessModal,
  onOpenMigrationModal,
  onLogout,
  saveStatus = 'pristine',
  saveError,
  lastSavedAt,
  onRetrySave,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen);

  const statusView = SAVE_STATUS_VIEW[saveStatus];
  const statusTitle =
    saveStatus === 'error' && saveError
      ? `Ошибка: ${saveError}`
      : lastSavedAt
        ? `Последнее сохранение: ${new Date(lastSavedAt).toLocaleTimeString('ru-RU')}`
        : statusView.label;

  return (
    <header className="bg-white border-b border-[#E6EAF0] shrink-0 font-ui-sans z-40">
      {/* Row 1: Back link + document title + save status | Save CTA + menu + avatar */}
      <div className="px-4 sm:px-6 pt-2.5 pb-2 flex items-center justify-between gap-4">
        <div className="min-w-0 flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Вернуться к списку договоров"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Назад</span>
          </button>

          <div className="min-w-0 flex items-baseline gap-2.5">
            <h1 className="text-[17px] sm:text-[18px] font-bold text-[#111827] truncate tracking-tight">
              {document.title || 'Новый договор'}
            </h1>
            <button
              type="button"
              onClick={saveStatus === 'error' ? onRetrySave : undefined}
              disabled={saveStatus !== 'error'}
              title={statusTitle}
              aria-live="polite"
              className={`hidden md:inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 ${
                saveStatus === 'error' ? 'cursor-pointer hover:underline' : 'cursor-default'
              }`}
            >
              <SaveStatusIcon status={saveStatus} />
              <span className={statusView.text}>{statusView.label}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {onSaveTemplate && canWrite && (
            <button
              type="button"
              onClick={onSaveTemplate}
              title="Записать пункты, вопросы и значения полей этого договора в его шаблон"
              className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              Сохранить в шаблон
            </button>
          )}

          {/* More actions menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((p) => !p)}
              className="w-9 h-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F8FAFC] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Дополнительные действия"
              aria-expanded={menuOpen}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] py-1.5 z-50 text-[13px]">
                {userEmail && (
                  <div className="px-3.5 py-2 border-b border-[#F1F5F9]">
                    <div className="text-[11px] text-slate-400 font-medium">Аккаунт</div>
                    <div className="text-[12.5px] font-semibold text-[#111827] truncate">{userEmail}</div>
                  </div>
                )}

                <div className="py-1 border-b border-[#F1F5F9]">
                  {onOpenTemplateModal && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onOpenTemplateModal(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-slate-400" />
                      <span>Шаблоны договоров</span>
                    </button>
                  )}
                  {onOpenDocxImportModal && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onOpenDocxImportModal(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileUp className="w-4 h-4 text-slate-400" />
                      <span>Импорт из Word</span>
                    </button>
                  )}
                  {onDownloadDocx && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onDownloadDocx(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileDown className="w-4 h-4 text-slate-400" />
                      <span>Скачать DOCX</span>
                    </button>
                  )}
                  {onRunAudit && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onRunAudit(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-slate-400" />
                      <span>Аудит договора</span>
                    </button>
                  )}
                  {onCopyText && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onCopyText(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Copy className="w-4 h-4 text-slate-400" />
                      <span>Скопировать текст</span>
                    </button>
                  )}
                  {onPrint && (
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onPrint(); }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-slate-400" />
                      <span>Печать</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onBackToDashboard(); }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-slate-400" />
                    <span>Мои договоры</span>
                  </button>
                </div>

                {isOwnerAdmin && (onOpenApiAccessModal || onOpenMigrationModal) && (
                  <div className="py-1 border-b border-[#F1F5F9]">
                    {onOpenMigrationModal && (
                      <button
                        type="button"
                        onClick={() => { setMenuOpen(false); onOpenMigrationModal(); }}
                        className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Database className="w-4 h-4 text-slate-400" />
                        <span>Миграция v2</span>
                      </button>
                    )}
                    {onOpenApiAccessModal && (
                      <button
                        type="button"
                        onClick={() => { setMenuOpen(false); onOpenApiAccessModal(); }}
                        className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4 text-slate-400" />
                        <span>API доступ и админы</span>
                      </button>
                    )}
                  </div>
                )}

                {onLogout && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onLogout(); }}
                      className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Выйти</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* User initials avatar */}
          <div className="hidden sm:flex items-center gap-2 pl-1">
            <span className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
              {getInitials(userEmail)}
            </span>
            <div className="hidden xl:block leading-tight text-left">
              <div className="text-[12.5px] font-semibold text-[#111827] max-w-[110px] truncate">
                {getDisplayName(userEmail)}
              </div>
              <div className="text-[11px] text-slate-400">
                {isOwnerAdmin ? 'Администратор' : canWrite ? 'Редактор' : 'Просмотр'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Clean underline mode tabs + right quick utilities (Screen 2 reference) */}
      <div className="px-4 sm:px-6 flex items-center justify-between gap-4 border-t border-[#F4F6F9]">
        <nav className="flex items-center gap-6" aria-label="Режимы работы">
          {([
            { id: 'constructor', label: 'Конструктор' },
            { id: 'qa', label: 'Анкетирование' },
            { id: 'preview', label: 'Предпросмотр' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`relative py-2.5 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                workspaceTab === tab.id
                  ? 'text-[#2563EB]'
                  : 'text-slate-500 hover:text-[#111827]'
              }`}
            >
              {tab.label}
              {workspaceTab === tab.id && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] rounded-full" />
              )}
            </button>
          ))}
        </nav>

        {workspaceTab === 'constructor' && (
          <div className="hidden sm:flex items-center gap-4 text-[12.5px] font-medium text-slate-500">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Правила и настройки</span>
              </button>
            )}
            {onOpenVariables && (
              <button
                type="button"
                onClick={onOpenVariables}
                className="inline-flex items-center gap-1.5 hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Переменные</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
