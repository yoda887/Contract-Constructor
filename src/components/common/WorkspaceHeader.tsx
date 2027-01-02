import React, { useRef, useState } from 'react';
import { ArrowLeft, FileDown, MoreVertical, type LucideIcon } from 'lucide-react';
import { useClickOutside } from '../../hooks/ui/useClickOutside';
import { UserMenu, type UserMenuProps } from './UserMenu';
import { DownloadMenu, type DownloadOptions } from './DownloadMenu';

export interface HeaderMenuItem {
  label: string;
  icon: LucideIcon;
  action: () => void;
}

interface WorkspaceHeaderProps<Tab extends string> {
  title: React.ReactNode;
  onBack: () => void;
  backTitle: string;
  status: { icon: React.ReactNode; label: string; className: string; title?: string; onClick?: () => void };
  /** Main button, if the screen has one. */
  primary?: React.ReactNode;
  menuItems: HeaderMenuItem[];
  onDownloadDocx: (options: DownloadOptions) => void;
  tabs?: ReadonlyArray<{ id: Tab; label: string }>;
  activeTab?: Tab;
  onTabChange?: (tab: Tab) => void;
  userMenu: UserMenuProps;
}

/** Header of an open template or contract. */
export function WorkspaceHeader<Tab extends string>({
  title, onBack, backTitle, status, primary, menuItems, onDownloadDocx, tabs, activeTab, onTabChange, userMenu,
}: WorkspaceHeaderProps<Tab>) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen);

  return (
    <header className="bg-white border-b border-[#E6EAF0] shrink-0 font-ui-sans z-40">
      <div className="px-4 sm:px-6 pt-2.5 pb-2 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            title={backTitle}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Назад</span>
          </button>
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            {title}
            <button
              type="button"
              onClick={status.onClick}
              disabled={!status.onClick}
              title={status.title ?? status.label}
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 ${
                status.onClick ? 'cursor-pointer hover:underline' : 'cursor-default'
              }`}
            >
              {status.icon}
              <span className={`hidden md:inline ${status.className}`}>{status.label}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {primary}
          {/* On a phone two buttons leave no room for the title: the file moves into the menu */}
          <div className={primary ? 'hidden sm:block' : ''}><DownloadMenu onDownload={onDownloadDocx} /></div>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((p) => !p)}
              className="w-9 h-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F8FAFC] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Додаткові дії"
              aria-expanded={menuOpen}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] py-1.5 z-50 text-[13px]">
                {primary && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onDownloadDocx({}); }}
                    className="sm:hidden w-full px-3.5 py-2 text-left text-slate-700 flex items-center gap-2.5 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Завантажити файл DOCX</span>
                  </button>
                )}
                {menuItems.map(({ label, icon: Icon, action }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => { setMenuOpen(false); action(); }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-[#F5F8FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <UserMenu {...userMenu} />
        </div>
      </div>

      {tabs && (
        <nav className="px-4 sm:px-6 flex items-center gap-6 border-t border-[#F4F6F9] overflow-x-auto" aria-label="Режими роботи">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange?.(tab.id)}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              className={`relative py-2.5 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id ? 'text-[#2563EB]' : 'text-slate-500 hover:text-[#111827]'
              }`}
            >
              {tab.label}
              {activeTab === tab.id && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] rounded-full" />}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
