import React, { useState } from 'react';
import { ShieldCheck, LogIn, LogOut, Copy, Check, Lock, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogoMark } from '../common/BrandLogoMark';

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
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6 font-ui-sans">
        <div className="flex flex-col items-center space-y-3 text-slate-600">
          <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
          <p className="text-sm font-medium">Перевірка авторизації…</p>
        </div>
      </div>
    );
  }

  // Signed in, but not authorized
  if (user && !isAuthorized) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6 font-ui-sans">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_40px_rgba(15,23,42,0.08)] border border-[#E6EAF0] p-8 space-y-5">
          <div className="flex items-center space-x-3">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-600">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#111827]">Доступ обмежено</h1>
              <p className="text-xs text-slate-500">Базу пунктів захищено правилами Firebase Auth</p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E6EAF0] space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Акаунт:</span>
              <span className="font-semibold text-[#111827]">{user.email || 'Без email'}</span>
            </div>
            <div className="flex justify-between items-center gap-2 pt-2 border-t border-[#E6EAF0]">
              <span className="text-slate-500 shrink-0">Ваш UID:</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <code className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-[#E6EAF0] truncate text-slate-700">
                  {user.uid}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="p-1 text-slate-500 hover:text-[#2563EB] rounded hover:bg-[#EEF4FF] transition-colors cursor-pointer"
                  title="Скопіювати UID"
                >
                  {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Увійдіть під акаунтом власника або передайте свій <strong>UID</strong> власнику, щоб він додав вас до списку доступу.
          </p>

          <button
            type="button"
            onClick={logout}
            className="w-full h-11 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-sm font-semibold flex items-center justify-center space-x-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Вийти і змінити акаунт</span>
          </button>
        </div>
      </div>
    );
  }

  // Not signed in
  return (
    <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6 font-ui-sans">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_40px_rgba(15,23,42,0.08)] border border-[#E6EAF0] p-8 space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <BrandLogoMark className="w-9 h-9 shrink-0" />
            <h1 className="font-bold text-[19px] tracking-tight text-[#111827]">
              Конструктор договорів
            </h1>
          </div>
          <p className="text-[13px] text-slate-500 leading-relaxed">
            Увійдіть, щоб працювати з хмарною бібліотекою пунктів, шаблонами та договорами.
          </p>
        </div>

        <div className="flex items-start space-x-3 p-3.5 rounded-xl bg-[#EEF4FF]/70 border border-[#DBEAFE]">
          <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
          <p className="text-[12.5px] text-[#1E3A8A] leading-relaxed">
            Дані захищено правилами безпеки Firestore. Використовуйте Google-акаунт із правами доступу.
          </p>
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
          className="w-full h-11 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] disabled:opacity-60 text-white rounded-xl text-[14px] font-semibold flex items-center justify-center space-x-2.5 shadow-sm transition-colors cursor-pointer"
        >
          {isSigningIn ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          <span>{isSigningIn ? 'Виконується вхід…' : 'Увійти через Google'}</span>
        </button>
      </div>
    </div>
  );
};
