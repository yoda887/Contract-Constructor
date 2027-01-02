import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Search, Trash2, type LucideIcon } from 'lucide-react';
import { formatDateTimeRu } from '../../utils/dates';

export interface DocumentRow {
  id: string;
  title: string;
  details: string;
  size: string;
  updatedAt: number;
  isOpen?: boolean;
  open: () => void;
  /** Absent when the user may not delete it here. */
  remove?: () => void;
}

interface DocumentTableProps {
  rows: DocumentRow[];
  icon: LucideIcon;
  detailsLabel: string;
  sizeLabel: string;
  searchPlaceholder: string;
  emptyText: string;
  /** Buttons at the right of the search. */
  actions?: React.ReactNode;
}

/** List of templates or contracts with search and sorting. */
export const DocumentTable: React.FC<DocumentTableProps> = ({
  rows, icon: Icon, detailsLabel, sizeLabel, searchPlaceholder, emptyText, actions,
}) => {
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.details.toLowerCase().includes(q))
      .sort((a, b) => (sortAsc ? a.title.localeCompare(b.title, 'uk') : b.updatedAt - a.updatedAt));
  }, [rows, search, sortAsc]);

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-10 pl-9 pr-3 bg-white border border-[#E2E8F0] rounded-lg text-[13.5px] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-colors"
          />
        </div>
        {actions && <div className="flex gap-2 shrink-0">{actions}</div>}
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
                  {detailsLabel}
                </th>
                <th className="hidden sm:table-cell py-3 px-4 w-20">{sizeLabel}</th>
                <th className="py-3 px-2 sm:px-4 w-24 sm:w-32 text-right">Оновлено</th>
                <th className="w-12" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13.5px]">
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-5 text-center text-slate-500">
                    {search ? 'За вашим запитом нічого не знайдено.' : emptyText}
                  </td>
                </tr>
              ) : (
                shown.map((row) => (
                  <tr key={row.id} onClick={row.open} className="group hover:bg-[#F8FAFF] transition-colors cursor-pointer">
                    <td className="py-3.5 px-4 sm:px-5">
                      <button
                        type="button"
                        className="max-w-full flex items-center gap-2.5 text-left font-semibold text-[#2563EB] group-hover:underline cursor-pointer"
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{row.title}</span>
                        {row.isOpen && (
                          <span className="text-[11.5px] text-[#059669] shrink-0">Відкрито</span>
                        )}
                      </button>
                    </td>
                    <td className="hidden md:table-cell py-3.5 px-4 text-slate-600 truncate">{row.details || '—'}</td>
                    <td className="hidden sm:table-cell py-3.5 px-4 tabular-nums text-slate-500 whitespace-nowrap">
                      {row.size}
                    </td>
                    <td className="py-3.5 px-2 sm:px-4 text-right text-slate-500 tabular-nums whitespace-nowrap">
                      {row.updatedAt ? formatDateTimeRu(row.updatedAt).split(',')[0] : '—'}
                    </td>
                    <td className="py-3.5 pr-3 text-right" onClick={(e) => e.stopPropagation()}>
                      {row.remove && (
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
  );
};
