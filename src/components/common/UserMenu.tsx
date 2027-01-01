import React, { useRef, useState } from 'react';
import { Database, KeyRound, LogOut } from 'lucide-react';
import { useClickOutside } from '../../hooks/ui/useClickOutside';

export interface UserMenuProps {
  userEmail?: string | null;
  isOwnerAdmin: boolean;
  canWrite: boolean;
  onOpenApiAccessModal: () => void;
  onOpenMigrationModal: () => void;
  onLogout: () => void;
}

const ITEM = 'w-full px-3.5 py-2 text-left flex items-center gap-2.5 cursor-pointer';

/** The only place for account and administration actions; the same on every screen. */
export const UserMenu: React.FC<UserMenuProps> = ({
  userEmail,
  isOwnerAdmin,
  canWrite,
  onOpenApiAccessModal,
  onOpenMigrationModal,
  onLogout,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  const name = userEmail?.split('@')[0] || 'Акаунт';
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Меню акаунта"
        aria-expanded={open}
        className="flex items-center gap-2 p-1 rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer"
      >
        <span className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
          {(userEmail || 'U').slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden xl:block leading-tight text-left">
          <span className="block text-[12.5px] font-semibold text-[#111827] max-w-[130px] truncate">{name}</span>
          <span className="block text-[11px] text-slate-500">
            {isOwnerAdmin ? 'Адміністратор' : canWrite ? 'Редактор' : 'Перегляд'}
          </span>
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#E6EAF0] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] py-1.5 z-50 text-[13px]">
          {userEmail && (
            <div className="px-3.5 py-2 border-b border-[#F1F5F9] text-[12.5px] font-semibold text-[#111827] truncate">
              {userEmail}
            </div>
          )}
          {isOwnerAdmin && (
            <div className="py-1 border-b border-[#F1F5F9]">
              <button type="button" onClick={run(onOpenApiAccessModal)} className={`${ITEM} text-slate-700 hover:bg-[#F5F8FF]`}>
                <KeyRound className="w-4 h-4 text-slate-400" />
                <span>Доступ і адміністратори</span>
              </button>
              <button type="button" onClick={run(onOpenMigrationModal)} className={`${ITEM} text-slate-700 hover:bg-[#F5F8FF]`}>
                <Database className="w-4 h-4 text-slate-400" />
                <span>Міграція даних</span>
              </button>
            </div>
          )}
          <button type="button" onClick={run(onLogout)} className={`${ITEM} mt-1 text-rose-600 hover:bg-rose-50`}>
            <LogOut className="w-4 h-4" />
            <span>Вийти</span>
          </button>
        </div>
      )}
    </div>
  );
};
