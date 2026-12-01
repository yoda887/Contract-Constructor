import React, { useState } from 'react';
import { ShieldCheck, LogIn, LogOut, Copy, Check, Lock, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export const LoginScreen: React.FC = () => {
  const { user, isAuthReady, isAuthorized, isSigningIn, authError, signInWithGoogle, logout } = useAuth();
  const [copiedUid, setCopiedUid] = useState(false);

  const handleCopyUid = () => {
    if (!user?.uid) return;
    navigator.clipboard.writeText(user.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 font-ui-sans">
        <div className="flex flex-col items-center space-y-3 text-slate-600">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-sm font-medium">Проверка авторизации...</p>
        </div>
      </div>
    );
  }

  // Signed in, but not owner and not in api_access allowlist
  if (user && !isAuthorized) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 font-ui-sans">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-7 space-y-5">
          <div className="flex items-center space-x-3">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-600">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Доступ ограничен</h1>
              <p className="text-xs text-slate-500">База клауз защищена правилами Firebase Auth</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Аккаунт:</span>
              <span className="font-semibold text-slate-800">{user.email || 'Без email'}</span>
            </div>
            <div className="flex justify-between items-center gap-2 pt-1 border-t border-slate-200/70">
              <span className="text-slate-500 shrink-0">Ваш UID:</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <code className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200 truncate text-slate-700">
                  {user.uid}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="p-1 text-slate-500 hover:text-blue-600 rounded hover:bg-blue-50 transition-colors cursor-pointer"
                  title="Скопировать UID"
                >
                  {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Войдите под аккаунтом владельца или передайте свой <strong>UID</strong> владельцу, чтобы он добавил вас в список доступа («API и доступ»).
          </p>

          <button
            type="button"
            onClick={logout}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-semibold flex items-center justify-center space-x-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Выйти и сменить аккаунт</span>
          </button>
        </div>
      </div>
    );
  }

  // Not signed in
  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 font-ui-sans">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-7 py-6">
          <div className="flex items-center space-x-2.5 mb-2">
            <span className="font-extrabold text-base tracking-tight bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">
              Конструктор Договоров
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30 font-mono">
              v2.5 Pro
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Защищённый доступ к облачной базе клауз, шаблонов и договоров
          </p>
        </div>

        <div className="p-7 space-y-5">
          <div className="flex items-start space-x-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 leading-relaxed">
              База данных защищена правилами <strong>Firestore Security Rules</strong>. Для работы с клаузами и управления доступом ботов войдите через Google.
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={isSigningIn}
            className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-sm font-bold flex items-center justify-center space-x-2.5 shadow-sm transition-all cursor-pointer"
          >
            {isSigningIn ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>{isSigningIn ? 'Выполняется вход...' : 'Войти через Google'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
