import React, { useMemo, useState } from 'react';
import { X, FolderOpen, Plus, Trash2, Search, FileText, CheckCircle2 } from 'lucide-react';
import { ContractSummary } from '../../types';

interface ContractsModalProps {
  isOpen: boolean;
  onClose: () => void;
  contracts: ContractSummary[];
  currentContractId: string;
  canWrite: boolean;
  onOpenContract: (id: string) => void | Promise<void>;
  onNewContract: () => void | Promise<void>;
  onDeleteContract: (id: string) => void | Promise<void>;
  trashCount?: number;
  onOpenTrash?: () => void;
}

function formatUpdatedAt(ms: number | null): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ContractsModal: React.FC<ContractsModalProps> = ({
  isOpen,
  onClose,
  contracts,
  currentContractId,
  canWrite,
  onOpenContract,
  onNewContract,
  onDeleteContract,
  trashCount = 0,
  onOpenTrash,
}) => {
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contracts;
    return contracts.filter((c) =>
      [c.title, c.number, c.partyAName, c.partyBName].some((v) => v.toLowerCase().includes(q))
    );
  }, [contracts, query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <FolderOpen className="w-5 h-5 text-blue-600" />
            <h2 className="font-black text-base text-slate-900">Мои договоры</h2>
            <span className="text-[10px] font-bold text-slate-400">({contracts.length})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по названию, номеру или стороне"
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
            />
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={async () => {
                await onNewContract();
                onClose();
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Новый договор
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            {contracts.length === 0
              ? 'Сохранённых договоров пока нет. Договор сохраняется автоматически после первой правки.'
              : 'Ничего не найдено.'}
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
            {filtered.map((c) => {
              const isCurrent = c.id === currentContractId;
              const parties = [c.partyAName, c.partyBName].filter(Boolean).join(' — ');
              return (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-colors ${
                    isCurrent ? 'bg-blue-50 border-blue-300' : 'bg-slate-50 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      await onOpenContract(c.id);
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <h4 className="text-xs font-bold text-slate-900 truncate">{c.title}</h4>
                      {isCurrent && (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3" /> открыт
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">
                      {[c.number && `№ ${c.number}`, c.date, parties].filter(Boolean).join(' · ') || 'Без реквизитов'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Изменён {formatUpdatedAt(c.updatedAtMs)}
                      {c.updatedBy && ` · ${c.updatedBy.replace(/^web:/, '')}`}
                    </p>
                  </button>

                  {canWrite && (
                    confirmDeleteId === c.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            setConfirmDeleteId(null);
                            await onDeleteContract(c.id);
                          }}
                          className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                        >
                          В корзину
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                        >
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                        title="Переместить в корзину (можно восстановить 30 дней)"
                        aria-label="Переместить договор в корзину"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}

        {onOpenTrash && trashCount > 0 && (
          <div className="pt-1 text-right">
            <button
              type="button"
              onClick={onOpenTrash}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Удалённые договоры в корзине: {trashCount}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
