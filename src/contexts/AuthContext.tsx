import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getOwnApiAccessRecord, isListedAdmin, addWorkspaceAdmin } from '../services/firebaseService';

/**
 * TEMPORARY bootstrap owner (mirrors isBootstrapOwner() in firestore.rules).
 * On first sign-in this account registers itself in /admins; after that both this
 * constant and the rules function can be removed — admins are managed in the app.
 */
const BOOTSTRAP_OWNER_EMAIL = 'dedust1980@gmail.com';

interface AuthContextValue {
  user: User | null;
  isAuthReady: boolean;
  isOwnerAdmin: boolean;
  /** True when the user is registered in /admins (not only via the temporary bootstrap email). */
  isRegisteredAdmin: boolean;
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
  const [isRegisteredAdmin, setIsRegisteredAdmin] = useState(false);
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
        setIsRegisteredAdmin(false);
        setIsAuthorized(false);
        setAccessRole('none');
        setIsAuthReady(true);
        return;
      }

      // 1. Registered admin?
      let registered = false;
      try {
        registered = await isListedAdmin(firebaseUser.uid);
      } catch {
        registered = false;
      }

      // 2. Temporary bootstrap: the owner account registers itself in /admins once.
      const isBootstrap =
        firebaseUser.email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL.toLowerCase() &&
        firebaseUser.emailVerified === true;
      if (!registered && isBootstrap) {
        try {
          await addWorkspaceAdmin({
            uid: firebaseUser.uid,
            label: firebaseUser.displayName || firebaseUser.email || 'Владелец',
            email: firebaseUser.email,
          });
          registered = true;
        } catch (err) {
          console.warn('Не удалось зарегистрировать владельца в /admins:', err);
        }
      }

      if (registered || isBootstrap) {
        setIsOwnerAdmin(true);
        setIsRegisteredAdmin(registered);
        setIsAuthorized(true);
        setAccessRole('owner');
        setIsAuthReady(true);
        return;
      }

      setIsOwnerAdmin(false);
      setIsRegisteredAdmin(false);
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
        setAuthError('Окно входа было закрыто. Попробуйте снова.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Браузер заблокировал всплывающее окно. Разрешите pop-up для этого сайта.');
      } else {
        setAuthError(err?.message || 'Ошибка входа через Google.');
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
        isRegisteredAdmin,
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
