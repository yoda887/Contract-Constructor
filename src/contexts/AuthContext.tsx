import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getOwnApiAccessRecord, isListedAdmin } from '../services/firebaseService';


interface AuthContextValue {
  user: User | null;
  isAuthReady: boolean;
  isOwnerAdmin: boolean;
  isAuthorized: boolean;
  accessRole: 'owner' | 'read_write' | 'read_only' | 'none';
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [accessRole, setAccessRole] = useState<'owner' | 'read_write' | 'read_only' | 'none'>('none');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);

      if (!firebaseUser) {
        setIsOwnerAdmin(false);
        setIsAuthorized(false);
        setAccessRole('none');
        setIsAuthReady(true);
        return;
      }

      // Administrators are listed in /admins/{uid} (managed in "API доступ → Администраторы").
      let isAdmin = false;
      try {
        isAdmin = await isListedAdmin(firebaseUser.uid);
      } catch {
        isAdmin = false;
      }

      if (isAdmin) {
        setIsOwnerAdmin(true);
        setIsAuthorized(true);
        setAccessRole('owner');
        setIsAuthReady(true);
        return;
      }

      setIsOwnerAdmin(false);
      try {
        const record = await getOwnApiAccessRecord(firebaseUser.uid);
        if (record && record.active) {
          setIsAuthorized(true);
          setAccessRole(record.role === 'read_write' ? 'read_write' : 'read_only');
        } else {
          setIsAuthorized(false);
          setAccessRole('none');
        }
      } catch {
        setIsAuthorized(false);
        setAccessRole('none');
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Вікно входу було закрито. Спробуйте ще раз.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Браузер заблокував спливне вікно. Дозвольте спливні вікна для цього сайту.');
      } else {
        setAuthError(err?.message || 'Помилка входу через Google.');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthReady,
        isOwnerAdmin,
        isAuthorized,
        accessRole,
        isSigningIn,
        authError,
        signInWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
