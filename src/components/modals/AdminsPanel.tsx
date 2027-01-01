import React, { useEffect, useState } from 'react';
import { Crown, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  WorkspaceAdmin,
  subscribeToAdmins,
  addWorkspaceAdmin,
  removeWorkspaceAdmin,
  formatTimestampRu,
} from '../../services/firebaseService';
import { useAuth } from '../../contexts/AuthContext';

/** Lists workspace administrators (/admins) and lets an admin add or remove others. */
export const AdminsPanel: React.FC = () => {
  const { user } = useAuth();
  const [admins, setAdmins] = useState<WorkspaceAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newUid, setNewUid] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToAdmins(
      (items) => {
        setAdmins(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(`Не вдалося завантажити список адміністраторів: ${err.message}`);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUid.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await addWorkspaceAdmin({ uid: newUid, label: newLabel, email: newEmail });
      setNewUid('');
      setNewLabel('');
      setNewEmail('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не вдалося додати адміністратора');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (uid: string) => {
    setConfirmRemoveUid(null);
    setErrorMsg(null);
    try {
      await removeWorkspaceAdmin(uid);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не вдалося зняти права адміністратора');
    }
  };

  const input =
    'w-full px-3 py-2 text-xs border border-[#E6EAF0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB]';

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-xl bg-[#EEF4FF]/70 border border-[#BFDBFE]/80 text-xs text-slate-700 space-y-1">
        <p className="font-bold text-[#111827]">Як додати адміністратора</p>
        <p>
          Попросіть людину увійти в застосунок через Google. Якщо вона не має доступу, на екрані входу буде показано її UID — нехай надішле його вам. Адміністратори керують доступом ботів, іншими адміністраторами та міграцією бази.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr_1fr_auto] gap-2 items-end">
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Firebase UID *</span>
          <input className={`${input} font-mono`} value={newUid} onChange={(e) => setNewUid(e.target.value)} placeholder="напр. 9xQ2…" required />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Ім’я</span>
          <input className={input} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Іван Петренко" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Email (для довідки)</span>
          <input className={input} type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="ivan@example.com" />
        </label>
        <button
          type="submit"
          disabled={submitting || !newUid.trim()}
          className="px-3 py-2 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Додати
        </button>
      </form>

      <div className="space-y-1.5">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Адміністратори ({admins.length})
        </h3>
        {loading ? (
          <div className="py-6 flex justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : admins.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500 bg-[#F7F9FC] rounded-xl border border-dashed border-[#E6EAF0]">
            Список порожній.
          </div>
        ) : (
          admins.map((a) => {
            const isMe = a.uid === user?.uid;
            return (
              <div key={a.uid} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[#E6EAF0] bg-white">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="text-xs font-bold text-[#111827] truncate">{a.label}</span>
                    {isMe && <span className="text-[9px] font-bold text-[#1D4ED8] bg-blue-100 px-1.5 py-0.5 rounded">це ви</span>}
                  </div>
                  <p className="text-[10px] text-slate-500 truncate font-mono">
                    {a.uid}{a.email ? ` · ${a.email}` : ''}
                  </p>
                  {a.createdAt && (
                    <p className="text-[10px] text-slate-400">Додано {formatTimestampRu(a.createdAt)}</p>
                  )}
                </div>
                {!isMe && (
                  confirmRemoveUid === a.uid ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRemove(a.uid)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                      >
                        Зняти права
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveUid(null)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                      >
                        Скасувати
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveUid(a.uid)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                      title="Зняти права адміністратора"
                      aria-label="Зняти права адміністратора"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            );
          })
        )}
        <p className="text-[10px] text-slate-400">Зняти права із самого себе не можна — так у системі завжди лишається принаймні один адміністратор.</p>
      </div>
    </div>
  );
};
