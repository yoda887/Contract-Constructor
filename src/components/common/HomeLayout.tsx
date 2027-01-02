import React from 'react';
import { ArrowLeft, Trash2, type LucideIcon } from 'lucide-react';
import { BrandLogoMark } from './BrandLogoMark';
import { UserMenu, type UserMenuProps } from './UserMenu';

/** The two independent parts of the app: building templates and filling them in. */
export type AppPart = 'constructor' | 'questionnaire';

const PARTS: Array<{ id: AppPart; label: string; title: string }> = [
  { id: 'constructor', label: 'Конструктор', title: 'Шаблони договорів і бібліотека пунктів' },
  { id: 'questionnaire', label: 'Анкета', title: 'Заповнення договорів за готовими шаблонами' },
];

export interface HomeSection<Id extends string> {
  id: Id;
  label: string;
  hint?: string;
  icon: LucideIcon;
}

interface HomeLayoutProps<Id extends string> {
  part: AppPart;
  onPartChange: (part: AppPart) => void;
  sections: ReadonlyArray<HomeSection<Id>>;
  section: Id;
  onSectionChange: (section: Id) => void;
  trashCount: number;
  onOpenTrash: () => void;
  /** The way back to what is open in the editor, if there is anything. */
  goBack?: { label: string; title: string; onClick: () => void };
  /** The content takes the whole height and scrolls inside. */
  isFullHeight?: boolean;
  userMenu: UserMenuProps;
  children: React.ReactNode;
}

const NAV_ITEM = 'h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0';

/** Start screen of a part: switch between the parts, sections of the part, the trash. */
export function HomeLayout<Id extends string>({
  part, onPartChange, sections, section, onSectionChange, trashCount, onOpenTrash, goBack, isFullHeight, userMenu, children,
}: HomeLayoutProps<Id>) {
  const current = sections.find((item) => item.id === section)!;
  return (
    <div className="h-screen w-full flex flex-col bg-[#F7F9FC] font-ui-sans text-[#111827] overflow-hidden">
      <header className="h-16 bg-white border-b border-[#E6EAF0] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogoMark className="w-8 h-8 shrink-0" />
          <span className="hidden lg:inline font-bold text-[14px] whitespace-nowrap">Конструктор договорів</span>
        </div>
        <nav aria-label="Частини застосунку" className="flex gap-1 p-1 rounded-xl bg-[#F1F5F9]">
          {PARTS.map(({ id, label, title }) => (
            <button
              key={id}
              type="button"
              title={title}
              onClick={() => onPartChange(id)}
              aria-current={part === id ? 'page' : undefined}
              className={`h-9 px-4 sm:px-6 rounded-lg text-[13.5px] font-semibold cursor-pointer transition-colors ${
                part === id ? 'bg-white text-[#1D4ED8] shadow-[0_1px_3px_rgba(15,23,42,0.12)]' : 'text-slate-600 hover:text-[#111827]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <UserMenu {...userMenu} />
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <aside className="md:w-[228px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#E6EAF0] md:pt-3">
          <nav aria-label="Розділи" className="flex md:flex-col gap-1 px-3 py-2 md:py-1 overflow-x-auto shrink-0">
            {sections.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onSectionChange(id)}
                aria-current={section === id ? 'page' : undefined}
                className={`${NAV_ITEM} ${section === id ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827]'}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
            <button type="button" onClick={onOpenTrash} className={`${NAV_ITEM} text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827]`}>
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Кошик</span>
              {trashCount > 0 && <span className="md:ml-auto text-[11px] tabular-nums text-slate-500">{trashCount}</span>}
            </button>
          </nav>
        </aside>

        <main className={`flex-1 min-h-0 min-w-0 overflow-y-auto px-4 sm:px-10 ${isFullHeight ? 'py-4 lg:px-6' : 'py-6 sm:py-8'}`}>
          <div className={`mx-auto flex flex-col ${isFullHeight ? 'max-w-[1600px] h-full gap-3' : 'max-w-[1040px] gap-5'}`}>
            <div>
              <div className="flex items-center gap-3">
                {goBack && (
                  <button
                    type="button"
                    onClick={goBack.onClick}
                    aria-label={goBack.title}
                    title={goBack.title}
                    className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#EEF4FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>{goBack.label}</span>
                  </button>
                )}
                <h1 className="min-w-0 text-[20px] sm:text-[24px] leading-tight font-bold tracking-tight">{current.label}</h1>
              </div>
              {current.hint && <p className="text-[14px] text-slate-500 mt-1.5">{current.hint}</p>}
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
