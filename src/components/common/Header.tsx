import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CloudCheck,
  Cloud,
  CloudOff,
  Loader2,
  Lock,
  MoreVertical,
  Layers,
  Copy,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type { ContractSaveStatus } from '../../hooks/useContractManager';
import { ContractDocument } from '../../types';
import { useClickOutside } from '../../hooks/ui/useClickOutside';
import { UserMenu, type UserMenuProps } from './UserMenu';
import { DownloadMenu, type DownloadOptions } from './DownloadMenu';

export type WorkspaceTab = 'constructor' | 'qa' | 'preview';

interface HeaderProps extends UserMenuProps {
  workspaceTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onBackToDashboard: () => void;
  document: ContractDocument;
  /** Absent when the contract has no template of its own. */
  onSaveTemplate?: () => void;
  onDownloadDocx: (options: DownloadOptions) => void;
  onCopyText: () => void;
  onPrint: () => void;
  onRunAudit: () => void;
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
  onDownloadDocx,
  onCopyText,
  onPrint,
  onRunAudit,
  saveStatus = 'pristine',
  saveError,
  lastSavedAt,
  onRetrySave,
  ...userMenu
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen);

  const menuItems = [
    { label: 'Аудит договора', icon: ShieldCheck, action: onRunAudit },
    { label: 'Скопировать текст', icon: Copy, action: onCopyText },
    { label: 'Печать', icon: Printer, action: onPrint },
    ...(onSaveTemplate && userMenu.canWrite
      ? [{ label: 'Сохранить в шаблон', icon: Layers, action: onSaveTemplate }]
      : []),
  ];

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
              className={`inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 ${
                saveStatus === 'error' ? 'cursor-pointer hover:underline' : 'cursor-default'
              }`}
            >
              <SaveStatusIcon status={saveStatus} />
              <span className={`hidden md:inline ${statusView.text}`}>{statusView.label}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <DownloadMenu onDownload={onDownloadDocx} />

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
                {menuItems.map(({ label, icon: Icon, action }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => { setMenuOpen(false); action(); }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-slate-400" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <UserMenu {...userMenu} />
        </div>
      </div>

      {/* Row 2: mode tabs */}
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
      </div>
    </header>
  );
};
