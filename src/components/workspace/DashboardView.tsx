import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  FileUp,
  Layers,
  FolderOpen,
  Trash2,
  Search,
  Plus,
  ArrowUpDown,
} from 'lucide-react';
import { ContractSummary, SampleTemplate } from '../../types';
import { BrandLogoMark } from '../common/Header';
import { UserMenu, type UserMenuProps } from '../common/UserMenu';
import { formatDateTimeRu } from '../../utils/dates';
import { toMillis } from '../../services/firebaseService';

export type DashboardSection = 'contracts' | 'templates' | 'library';

interface DashboardViewProps {
  section: DashboardSection;
  onSectionChange: (section: DashboardSection) => void;
  contracts: ContractSummary[];
  templates: SampleTemplate[];
  currentContractId: string;
  /** Title of the contract left open in the editor, if there is one to go back to. */
  openContractTitle?: string;
  onReturnToContract: () => void;
  trashCount: number;
  onOpenContract: (contractId: string) => void;
  onNewContract: () => void;
  onDeleteContract: (contractId: string) => void;
  onApplyTemplate: (template: SampleTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
  onImportDocx: () => void;
  onOpenTrashModal: () => void;
  userMenu: UserMenuProps;
  /** The clause library, shown in its own section. */
  library: React.ReactNode;
}

const SECTIONS = [
  { id: 'contracts', label: 'Мої договори', hint: 'Натисніть на договір, щоб відкрити його', icon: FileText },
  { id: 'templates', label: 'Шаблони', hint: 'Натисніть на шаблон, щоб створити за ним договір', icon: Layers },
  { id: 'library', label: 'Бібліотека пунктів', hint: '', icon: FolderOpen },
] as const;

export const DashboardView: React.FC<DashboardViewProps> = ({
  section,
  onSectionChange,
  contracts,
  templates,
  currentContractId,
  openContractTitle,
  onReturnToContract,
  trashCount,
  onOpenContract,
  onNewContract,
  onDeleteContract,
  onApplyTemplate,
  onDeleteTemplate,
  onImportDocx,
  onOpenTrashModal,
  userMenu,
  library,
}) => {
  const { canWrite } = userMenu;
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const current = SECTIONS.find((item) => item.id === section)!;

  const rows = useMemo(() => {
    const all =
      section === 'templates'
        ? templates.map((t) => ({
            id: t.id,
            title: t.name || 'Без назви',
            details: t.category || '',
            updatedAt: toMillis(t.updatedAt) ?? 0,
            clauseCount: t.clauses?.length || t.clauseIds?.length || 0,
            open: () => onApplyTemplate(t),
            remove: () => onDeleteTemplate(t.id),
          }))
        : contracts.map((c) => ({
            id: c.id,
            title: c.title || 'Без назви',
            details: [c.partyAName, c.partyBName].filter(Boolean).join(' — '),
            updatedAt: c.updatedAtMs ?? 0,
            clauseCount: c.clauseCount,
            open: () => onOpenContract(c.id),
            remove: () => onDeleteContract(c.id),
          }));

    const q = search.trim().toLowerCase();
    return all
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.details.toLowerCase().includes(q))
      .sort((a, b) => (sortAsc ? a.title.localeCompare(b.title, 'uk') : b.updatedAt - a.updatedAt));
  }, [contracts, templates, section, search, sortAsc, onApplyTemplate, onDeleteTemplate, onOpenContract, onDeleteContract]);

  /** Sections and the trash: a column on a desktop, a scrolling row on a phone. */
  const navigation = (
    <nav aria-label="Розділи" className="flex md:flex-col gap-1 px-3 py-2 md:py-1 overflow-x-auto shrink-0">
      {SECTIONS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => {
            setSearch('');
            onSectionChange(id);
          }}
          aria-current={section === id ? 'page' : undefined}
          className={`h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            section === id ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827]'
          }`}
        >
          <Icon className="w-4 h-4 shrink-0" />
          <span>{label}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onOpenTrashModal}
        className="h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-semibold text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Trash2 className="w-4 h-4 shrink-0" />
        <span>Кошик</span>
        {trashCount > 0 && <span className="md:ml-auto text-[11px] tabular-nums text-slate-500">{trashCount}</span>}
      </button>
    </nav>
  );

  return (
    <div className="h-screen w-full flex flex-col bg-[#F7F9FC] font-ui-sans text-[#111827] overflow-hidden">
      <header className="h-16 bg-white border-b border-[#E6EAF0] px-4 sm:px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <BrandLogoMark className="w-8 h-8 shrink-0" />
          <span className="font-bold text-[14px]">Конструктор договорів</span>
        </div>
        <UserMenu {...userMenu} />
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <aside className="md:w-[228px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#E6EAF0] md:pt-3">
          {navigation}
        </aside>

        <main className={`flex-1 min-h-0 min-w-0 overflow-y-auto px-4 sm:px-10 ${section === 'library' ? 'py-4 lg:px-6' : 'py-6 sm:py-8'}`}>
          <div className={`mx-auto flex flex-col ${section === 'library' ? 'max-w-[1600px] h-full gap-3' : 'max-w-[1040px] gap-5'}`}>
            <div>
              <div className="flex items-center gap-3">
                {openContractTitle && (
                  <button
                    type="button"
                    onClick={onReturnToContract}
                    aria-label={`Повернутися до договору «${openContractTitle}»`}
                    title={`Повернутися до договору «${openContractTitle}»`}
                    className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#EEF4FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>До договору</span>
                  </button>
                )}
                <h1 className="min-w-0 text-[20px] sm:text-[24px] leading-tight font-bold tracking-tight">{current.label}</h1>
              </div>
              {current.hint && <p className="text-[14px] text-slate-500 mt-1.5">{current.hint}</p>}
            </div>

            {section === 'library' ? (
              <div className="flex-1 min-h-[420px] bg-white border border-[#E6EAF0] rounded-xl p-3.5 flex flex-col overflow-hidden">
                {library}
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={section === 'templates' ? 'Пошук шаблонів...' : 'Пошук за назвою або стороною...'}
                      className="w-full h-10 pl-9 pr-3 bg-white border border-[#E2E8F0] rounded-lg text-[13.5px] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-colors"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={section === 'templates' ? onImportDocx : onNewContract}
                    disabled={!canWrite}
                    className="h-10 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded-lg text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {section === 'templates' ? <FileUp className="w-4 h-4" /> : <Plus className="w-4 h-4 stroke-[2.2]" />}
                    <span>{section === 'templates' ? 'Імпорт із Word' : 'Новий договір'}</span>
                  </button>
                </div>

                <div className="bg-white border border-[#E6EAF0] rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse table-fixed">
                    <thead>
                      <tr className="border-b border-[#E6EAF0] bg-[#FAFBFD] text-[12px] font-semibold text-slate-500">
                        <th className="py-3 px-4 sm:px-5">
                          <button
                            type="button"
                            onClick={() => setSortAsc((v) => !v)}
                            title={sortAsc ? 'Зараз за абеткою' : 'Зараз спочатку нові'}
                            className="inline-flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                          >
                            <span>Назва</span>
                            <ArrowUpDown className="w-3.5 h-3.5" />
                          </button>
                        </th>
                        <th className="hidden md:table-cell py-3 px-4 w-[30%]">
                          {section === 'templates' ? 'Категорія' : 'Сторони'}
                        </th>
                        <th className="hidden sm:table-cell py-3 px-4 w-20">Обсяг</th>
                        <th className="py-3 px-2 sm:px-4 w-24 sm:w-32 text-right">Оновлено</th>
                        <th className="w-12" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-[13.5px]">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 px-5 text-center text-slate-500">
                            {search
                              ? 'За вашим запитом нічого не знайдено.'
                              : section === 'templates'
                                ? 'Шаблонів поки немає. Імпортуйте договір із Word, щоб зробити з нього шаблон.'
                                : 'Договорів поки немає. Натисніть «Новий договір» або виберіть шаблон.'}
                          </td>
                        </tr>
                      ) : (
                        rows.map((row) => (
                          <tr key={row.id} onClick={row.open} className="group hover:bg-[#F8FAFF] transition-colors cursor-pointer">
                            <td className="py-3.5 px-4 sm:px-5">
                              <button
                                type="button"
                                className="max-w-full flex items-center gap-2.5 text-left font-semibold text-[#2563EB] group-hover:underline cursor-pointer"
                              >
                                <current.icon className="w-4 h-4 shrink-0" />
                                <span className="truncate">{row.title}</span>
                                {section === 'contracts' && row.id === currentContractId && (
                                  <span className="text-[11.5px] text-[#059669] shrink-0">Відкрито</span>
                                )}
                              </button>
                            </td>
                            <td className="hidden md:table-cell py-3.5 px-4 text-slate-600 truncate">{row.details || '—'}</td>
                            <td className="hidden sm:table-cell py-3.5 px-4 tabular-nums text-slate-500 whitespace-nowrap">
                              {row.clauseCount} п.
                            </td>
                            <td className="py-3.5 px-2 sm:px-4 text-right text-slate-500 tabular-nums whitespace-nowrap">
                              {row.updatedAt ? formatDateTimeRu(row.updatedAt).split(',')[0] : '—'}
                            </td>
                            <td className="py-3.5 pr-3 text-right" onClick={(e) => e.stopPropagation()}>
                              {canWrite && (
                                <button
                                  type="button"
                                  onClick={row.remove}
                                  aria-label={`У кошик: ${row.title}`}
                                  title="Перемістити в кошик"
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
