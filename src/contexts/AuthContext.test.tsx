// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';

let authCallback: (user: any) => void = () => {};
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: (_auth: unknown, cb: (user: any) => void) => {
    authCallback = cb;
    return () => {};
  },
}));
vi.mock('../lib/firebase', () => ({ auth: {} }));

const admins = new Set<string>();
let failAddAdmin = false;
const apiAccess: Record<string, any> = {};
vi.mock('../services/firebaseService', () => ({
  isListedAdmin: vi.fn(async (uid: string) => admins.has(uid)),
  addWorkspaceAdmin: vi.fn(async ({ uid }: { uid: string }) => {
    if (failAddAdmin) throw new Error('permission-denied');
    admins.add(uid);
  }),
  getOwnApiAccessRecord: vi.fn(async (uid: string) => apiAccess[uid] ?? null),
}));

import { AuthProvider, useAuth } from './AuthContext';
import { addWorkspaceAdmin } from '../services/firebaseService';

const wrapper = ({ children }: { children: React.ReactNode }) => <AuthProvider>{children}</AuthProvider>;

async function signIn(user: any) {
  const hook = renderHook(() => useAuth(), { wrapper });
  authCallback(user);
  await waitFor(() => expect(hook.result.current.isAuthReady).toBe(true));
  return hook.result.current;
}

describe('AuthContext: admin detection', () => {
  beforeEach(() => {
    admins.clear();
    failAddAdmin = false;
    for (const k of Object.keys(apiAccess)) delete apiAccess[k];
    vi.mocked(addWorkspaceAdmin).mockClear();
  });

  it('treats a user listed in /admins as admin, whatever their email', async () => {
    admins.add('u-anna');
    const auth = await signIn({ uid: 'u-anna', email: 'anna@example.com', emailVerified: true });
    expect(auth.isOwnerAdmin).toBe(true);
    expect(auth.isRegisteredAdmin).toBe(true);
    expect(auth.accessRole).toBe('owner');
    expect(addWorkspaceAdmin).not.toHaveBeenCalled();
  });

  it('registers the bootstrap owner in /admins on first sign-in', async () => {
    const auth = await signIn({ uid: 'u-owner', email: 'DEDUST1980@gmail.com', emailVerified: true, displayName: 'Владелец' });
    expect(addWorkspaceAdmin).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u-owner' }));
    expect(admins.has('u-owner')).toBe(true);
    expect(auth.isOwnerAdmin).toBe(true);
    expect(auth.isRegisteredAdmin).toBe(true);
  });

  it('keeps the bootstrap owner as admin even if registration fails (old rules)', async () => {
    failAddAdmin = true;
    const auth = await signIn({ uid: 'u-owner', email: 'dedust1980@gmail.com', emailVerified: true });
    expect(auth.isOwnerAdmin).toBe(true);
    expect(auth.isRegisteredAdmin).toBe(false);
  });

  it('does not trust an unverified bootstrap email', async () => {
    const auth = await signIn({ uid: 'u-spoof', email: 'dedust1980@gmail.com', emailVerified: false });
    expect(auth.isOwnerAdmin).toBe(false);
    expect(auth.isAuthorized).toBe(false);
    expect(addWorkspaceAdmin).not.toHaveBeenCalled();
  });

  it('falls back to /api_access for non-admins', async () => {
    apiAccess['u-bot'] = { active: true, role: 'read_only' };
    const auth = await signIn({ uid: 'u-bot', email: 'bot@example.com', emailVerified: true });
    expect(auth.isOwnerAdmin).toBe(false);
    expect(auth.isAuthorized).toBe(true);
    expect(auth.accessRole).toBe('read_only');
  });

  it('denies a signed-in user who is neither admin nor in /api_access', async () => {
    const auth = await signIn({ uid: 'u-guest', email: 'guest@example.com', emailVerified: true });
    expect(auth.isAuthorized).toBe(false);
    expect(auth.accessRole).toBe('none');
  });
});
