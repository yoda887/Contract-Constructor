import React, { useMemo, useState } from 'react';
import {
  FileText,
  Layers,
  ClipboardCheck,
  FolderOpen,
  Settings,
  Trash2,
  Search,
  Plus,
  LogOut,
  Database,
  KeyRound,
  ArrowUpDown,
} from 'lucide-react';
import { ContractDocument, SampleTemplate } from '../../types';
import { BrandLogoMark } from '../common/Header';
import { formatDateTimeRu } from '../../utils/dates';

interface DashboardViewProps {
  contracts: ContractDocument[];
  templates: SampleTemplate[];
  currentContractId: string;
  userEmail?: string | null;
  isOwnerAdmin: boolean;
  canWrite: boolean;
  trashCount: number;
  onOpenContract: (contract: ContractDocument) => void;
  onNewContract: () => void;
  onDeleteContract: (contractId: string) => void;
  onApplyTemplate: (template: SampleTemplate) => void;
  onOpenTemplatesModal: () => void;
  onOpenTrashModal: () => void;
  onOpenApiAccessModal: () => void;
  onOpenMigrationModal: () => void;
  onGoToConstructor: () => void;
  onGoToQA: () => void;
  onLogout: () => void;
}

type TableFilter = 'all' | 'contracts' | 'templates';

function getInitials(email?: string | null): string {
  if (!email) return 'U';
  const local = email.split('@')[0] || 'U';
  return local.slice(0, 1).toUpperCase();
}

function getDisplayName(email?: string | null): string {
  if (!email) return 'Пользователь';
  return email.split('@')[0] || email;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  contracts,
  templates,
  currentContractId,
  userEmail,
  isOwnerAdmin,
  canWrite,
  trashCount,
  onOpenContract,
  onNewContract,
  onDeleteContract,
  onApplyTemplate,
  onOpenTemplatesModal,
  onOpenTrashModal,
  onOpenApiAccessModal,
  onOpenMigrationModal,
  onGoToConstructor,
  onGoToQA,
  onLogout,
}) => {
  const [filter, setFilter] = useState<TableFilter>('all');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    type Row = {
      id: string;
      kind: 'contract' | 'template';
      title: string;
      subtitle: string;
      status: string;
      updatedAt: number;
      clauseCount: number;
      rawContract?: ContractDocument;
      rawTemplate?: SampleTemplate;
    };

    const list: Row[] = [];

    if (filter === 'all' || filter === 'contracts') {
      contracts.forEach((c) => {
        const ts = typeof c.updatedAt === 'number' ? c.updatedAt : 0;
        list.push({
          id: `c-${c.id}`,
          kind: 'contract',
          title: c.title || 'Без названия',
          subtitle: 'Договор',
          status: c.id === currentContractId ? 'Открыт' : 'Черновик',
          updatedAt: ts,
          clauseCount: c.clauses?.length || 0,
          rawContract: c,
        });
      });
    }

    if (filter === 'all' || filter === 'templates') {
      templates.forEach((t) => {
        const ts = typeof t.updatedAt === 'number' ? t.updatedAt : 0;
        list.push({
          id: `t-${t.id}`,
          kind: 'template',
          title: t.name || 'Шаблон',
          subtitle: t.category || 'Шаблон',
          status: 'Шаблон',
          updatedAt: ts,
          clauseCount: t.clauses?.length || t.clauseIds?.length || 0,
          rawTemplate: t,
        });
      });
    }

    const filtered = q
      ? list.filter((r) => r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q))
      : list;

    return filtered.sort((a, b) => (sortAsc ? a.title.localeCompare(b.title, 'ru') : b.updatedAt - a.updatedAt));
  }, [contracts, templates, filter, search, sortAsc, currentContractId]);

  return (
    <div className="h-screen w-full flex bg-white font-ui-sans text-[#111827] overflow-hidden">
      {/* LEFT SIDEBAR (Screen 1 reference) */}
      <aside className="hidden md:flex w-[228px] shrink-0 border-r border-[#E6EAF0] bg-white flex-col justify-between">
        <div>
          {/* Brand lockup */}
          <div className="px-5 py-5 flex items-center gap-2.5">
            <BrandLogoMark className="w-8 h-8 shrink-0" />
            <div className="leading-tight font-bold text-[14px] text-[#111827]">
              <div>Конструктор</div>
              <div>договоров</div>
            </div>
          </div>

          <nav className="px-3 mt-1 space-y-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`w-full h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-semibold transition-colors cursor-pointer ${
                filter !== 'templates'
                  ? 'bg-[#EEF4FF] text-[#2563EB]'
                  : 'text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827]'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Мои договоры</span>
            </button>

            <button
              type="button"
              onClick={onOpenTemplatesModal}
              className="w-full h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-medium text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Шаблоны</span>
            </button>

            <button
              type="button"
              onClick={onGoToQA}
              className="w-full h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-medium text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>Анкетирование</span>
            </button>

            <button
              type="button"
              onClick={onGoToConstructor}
              className="w-full h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-medium text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>Библиотека клауз</span>
            </button>

            {isOwnerAdmin && (
              <>
                <button
                  type="button"
                  onClick={onOpenApiAccessModal}
                  className="w-full h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-medium text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>Доступ и админы</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenMigrationModal}
                  className="w-full h-10 px-3 rounded-lg flex items-center gap-2.5 text-[13.5px] font-medium text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer"
                >
                  <Database className="w-4 h-4 shrink-0" />
                  <span>Миграция v2</span>
                </button>
              </>
            )}
          </nav>
        </div>

        <div className="px-3 pb-5 pt-3 border-t border-[#F1F5F9] space-y-1">
          <button
            type="button"
            onClick={onOpenTrashModal}
            className="w-full h-9 px-3 rounded-lg flex items-center justify-between text-[13px] font-medium text-slate-600 hover:bg-[#F8FAFC] hover:text-[#111827] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Корзина</span>
            </span>
            {trashCount > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500">{trashCount}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full h-9 px-3 rounded-lg flex items-center gap-2.5 text-[13px] font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Выйти</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#F7F9FC] overflow-hidden">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-[#E6EAF0] px-6 sm:px-8 flex items-center justify-between shrink-0">
          <div className="flex md:hidden items-center gap-2">
            <BrandLogoMark className="w-7 h-7" />
            <span className="font-bold text-[14px]">Конструктор</span>
          </div>
          <div className="hidden md:block" />

          <div className="flex items-center gap-3">
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={onOpenApiAccessModal}
                className="md:hidden p-2 text-slate-500 hover:text-[#111827] rounded-lg cursor-pointer"
                title="Настройки доступа"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
                {getInitials(userEmail)}
              </span>
              <div className="hidden sm:block leading-tight text-left">
                <div className="text-[13px] font-semibold text-[#111827] max-w-[150px] truncate">
                  {getDisplayName(userEmail)}
                </div>
                <div className="text-[11px] text-slate-500">
                  {isOwnerAdmin ? 'Администратор' : canWrite ? 'Редактор' : 'Просмотр'}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable dashboard content */}
        <main className="flex-1 overflow-y-auto px-6 sm:px-10 py-8">
          <div className="max-w-[1040px] mx-auto space-y-6">
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-[#111827]">
                Мои договоры
              </h1>
              <p className="text-[14px] text-slate-500 mt-1">
                Создавайте, редактируйте и управляйте договорами и шаблонами
              </p>
            </div>

            {/* Search + primary action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск договоров и шаблонов..."
                  className="w-full h-10 pl-9 pr-3 bg-white border border-[#E2E8F0] rounded-lg text-[13.5px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-colors"
                />
              </div>

              <button
                type="button"
                onClick={onNewContract}
                disabled={!canWrite}
                className="h-10 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded-lg text-[13.5px] font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.2]" />
                <span>Новый договор</span>
              </button>
            </div>

            {/* Clean underline filter tabs */}
            <div className="flex items-center gap-6 border-b border-[#E6EAF0]">
              {([
                { id: 'all', label: 'Все' },
                { id: 'contracts', label: `Договоры (${contracts.length})` },
                { id: 'templates', label: `Шаблоны (${templates.length})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`relative pb-2.5 text-[13.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    filter === tab.id ? 'text-[#2563EB]' : 'text-slate-500 hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                  {filter === tab.id && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] rounded-full" />
                  )}
                </button>
              ))}
            </div>

            {/* Crisp table card */}
            <div className="bg-white border border-[#E6EAF0] rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E6EAF0] bg-[#FAFBFD] text-[12px] font-semibold text-slate-500">
                      <th className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => setSortAsc((s) => !s)}
                          className="inline-flex items-center gap-1 hover:text-[#111827] cursor-pointer"
                        >
                          <span>Название</span>
                          <ArrowUpDown className="w-3.5 h-3.5" />
                        </button>
                      </th>
                      <th className="py-3 px-4">Тип</th>
                      <th className="py-3 px-4">Статус</th>
                      <th className="py-3 px-4 text-right tabular-nums">Обновлено</th>
                      <th className="py-3 px-4 w-12" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-[13.5px]">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 px-5 text-center text-slate-500">
                          {search
                            ? 'По вашему запросу ничего не найдено.'
                            : 'Здесь пока нет документов. Нажмите «Новый договор», чтобы начать.'}
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => (
                        <tr
                          key={row.id}
                          onClick={() => {
                            if (row.rawContract) onOpenContract(row.rawContract);
                            else if (row.rawTemplate) onApplyTemplate(row.rawTemplate);
                          }}
                          className="group hover:bg-[#F8FAFF] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
                              <span className="font-semibold text-[#2563EB] group-hover:underline truncate">
                                {row.title}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {row.subtitle}
                            <span className="text-slate-400"> · </span>
                            <span className="tabular-nums text-slate-500">{row.clauseCount} п.</span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-[12.5px] font-semibold ${
                                row.status === 'Открыт' || row.status === 'Шаблон'
                                  ? 'text-[#059669]'
                                  : 'text-slate-500'
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right text-slate-500 tabular-nums whitespace-nowrap">
                            {row.updatedAt ? formatDateTimeRu(row.updatedAt).split(',')[0] : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            {row.rawContract && canWrite && (
                              <button
                                type="button"
                                onClick={() => onDeleteContract(row.rawContract!.id)}
                                title="Удалить в корзину"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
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
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
