/**
 * Security Rules Specification Tests (Schema v2 — ClauseBuddy ↔ Firestore)
 * Verifies the "Dirty Dozen" adversarial payloads and v2 concurrency/soft-delete invariants.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on clauses',
    collectionPath: '/clauses/71',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unauthenticated create on clauses',
    collectionPath: '/clauses/evil-1',
    operation: 'create',
    auth: null,
    payload: { id: 'evil-1', name: 'Evil', rev: 1, deleted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'User not listed in /admins (e-mail grants no rights)',
    collectionPath: '/clauses/71',
    operation: 'get',
    auth: { uid: 'spoof-uid', email: 'former-owner@example.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unauthorized authenticated user listing clauses',
    collectionPath: '/clauses',
    operation: 'list',
    auth: { uid: 'stranger-uid', email: 'stranger@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Non-owner self-assigning api_access entry',
    collectionPath: '/api_access/stranger-uid',
    operation: 'create',
    auth: { uid: 'stranger-uid', email: 'stranger@example.com', email_verified: true },
    payload: { uid: 'stranger-uid', label: 'Hack', role: 'read_write', active: true, createdBy: 'stranger-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Authorized bot trying to list api_access collection',
    collectionPath: '/api_access',
    operation: 'list',
    auth: { uid: 'bot-uid-1', email: 'bot@example.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Read-only bot attempting to create clause',
    collectionPath: '/clauses/c-ro-1',
    operation: 'create',
    auth: { uid: 'bot-readonly-uid', email: 'ro@example.com', email_verified: false },
    payload: { id: 'c-ro-1', name: 'Test', rev: 1, deleted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Revoked bot (active: false) attempting to read clause',
    collectionPath: '/clauses/71',
    operation: 'get',
    auth: { uid: 'bot-revoked-uid', email: 'revoked@example.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Update without rev + 1 increment (silent overwrite attempt)',
    collectionPath: '/clauses/71',
    operation: 'update',
    auth: { uid: 'bot-uid-1', email: 'bot@example.com', email_verified: false },
    payload: { rev: 1, contentRu: 'Overwritten silently' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Update with client-forged updatedAt != request.time',
    collectionPath: '/clauses/71',
    operation: 'update',
    auth: { uid: 'owner-uid', email: 'admin@example.com', email_verified: true },
    payload: { rev: 2, updatedAt: '2026-01-01T00:00:00Z', updatedBy: 'web:admin@example.com', deleted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Premature physical delete of clause deleted less than 30 days ago',
    collectionPath: '/clauses/71',
    operation: 'delete',
    auth: { uid: 'owner-uid', email: 'admin@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized update on /meta/schema (immutable after bootstrap)',
    collectionPath: '/meta/schema',
    operation: 'update',
    auth: { uid: 'owner-uid', email: 'admin@example.com', email_verified: true },
    payload: { schemaVersion: 3 },
    expected: 'PERMISSION_DENIED',
  },
];
