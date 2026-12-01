import React, { useEffect, useState } from 'react';
import { Crown, Loader2, Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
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
  const { user, isRegisteredAdmin } = useAuth();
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
        setErrorMsg(`Не удалось загрузить список администраторов: ${err.message}`);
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
      setErrorMsg(err?.message || 'Не удалось добавить администратора');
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
      setErrorMsg(err?.message || 'Не удалось снять права администратора');
    }
  };

  const input =
    'w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400';

  return (
    <div className="space-y-5">
      {isRegisteredAdmin ? (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Вы зарегистрированы как администратор в коллекции <code className="font-mono">/admins</code>.
            Права больше не зависят от email, прописанного в коде.
          </span>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Вы вошли как администратор только через временный email из правил, записи в{' '}
            <code className="font-mono">/admins</code> пока нет. Скорее всего, ещё не опубликованы новые
            правила Firestore — опубликуйте их и войдите заново.
          </span>
        </div>
      )}

      <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-slate-700 space-y-1">
        <p className="font-bold text-slate-900">Как добавить администратора</p>
        <p>
          Попросите человека войти в приложение через Google. Если у него нет доступа, на экране входа
          будет показан его UID — пусть пришлёт его вам. Администраторы управляют доступом ботов,
          другими администраторами и миграцией базы.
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
          <span className="text-[10px] font-bold uppercase text-slate-500">Имя</span>
          <input className={input} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Иван Петров" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Email (для справки)</span>
          <input className={input} type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="ivan@example.com" />
        </label>
        <button
          type="submit"
          disabled={submitting || !newUid.trim()}
          className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Добавить
        </button>
      </form>

      <div className="space-y-1.5">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Администраторы ({admins.length})
        </h3>
        {loading ? (
          <div className="py-6 flex justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : admins.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Список пуст.
          </div>
        ) : (
          admins.map((a) => {
            const isMe = a.uid === user?.uid;
            return (
              <div key={a.uid} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 bg-white">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-900 truncate">{a.label}</span>
                    {isMe && <span className="text-[9px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">это вы</span>}
                  </div>
                  <p className="text-[10px] text-slate-500 truncate font-mono">
                    {a.uid}{a.email ? ` · ${a.email}` : ''}
                  </p>
                  {a.createdAt && (
                    <p className="text-[10px] text-slate-400">Добавлен {formatTimestampRu(a.createdAt)}</p>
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
                        Снять права
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveUid(null)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                      >
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveUid(a.uid)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                      title="Снять права администратора"
                      aria-label="Снять права администратора"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            );
          })
        )}
        <p className="text-[10px] text-slate-400">Снять права с самого себя нельзя — так в системе всегда остаётся хотя бы один администратор.</p>
      </div>
    </div>
  );
};
