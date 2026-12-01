import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  query,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import {
  AttributeDef,
  AttributeDefsDoc,
  Clause,
  ClauseConflict,
  ContractDocument,
  ContractSummary,
  FirestoreTimestampLike,
  FolderNode,
  MetaSchemaDoc,
  SampleTemplate,
} from '../types';
import { INITIAL_CLAUSES, SAMPLE_TEMPLATES, INITIAL_FOLDERS } from '../data/initialData';
import { generateRandomDocId } from '../utils/idGenerator';
import { extractClauseVariablesFromClause } from '../utils/clauseFields';

const CLAUSES_COLLECTION = 'clauses';
const TEMPLATES_COLLECTION = 'templates';
const FOLDERS_COLLECTION = 'folders';
const CONTRACTS_COLLECTION = 'contracts';
const API_ACCESS_COLLECTION = 'api_access';
const META_COLLECTION = 'meta';

export const SUPPORTED_SCHEMA_VERSION = 2;
export const PURGE_RETENTION_DAYS = 30;
const PURGE_RETENTION_MS = PURGE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_BATCH_OPS = 450;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface ApiAccessClient {
  uid: string;
  label: string;
  email?: string;
  role: 'read_write' | 'read_only';
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface MigrationStatus {
  totalClauses: number;
  legacyClauses: number;
  totalFolders: number;
  legacyFolders: number;
  hasMetaSchema: boolean;
  schemaVersion: number | null;
  hasAttributeDefs: boolean;
}

export interface MigrationResult {
  migratedFolders: number;
  migratedClauses: number;
  createdAttributeDefs: boolean;
  createdMetaSchema: boolean;
  sampleFolder: Record<string, any> | null;
  sampleClause: Record<string, any> | null;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function getWebAuthor(): string {
  const email = auth.currentUser?.email;
  if (email) return `web:${email}`;
  const uid = auth.currentUser?.uid;
  if (uid) return `web:${uid}`;
  return 'web:anonymous';
}

export function normalizeDocId(id: string, fallbackRandom = true): string {
  const cleaned = (id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return fallbackRandom ? generateRandomDocId(16) : `doc_${Date.now()}`;
}

export function toMillis(ts: FirestoreTimestampLike | null | undefined): number | null {
  if (!ts) return null;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && 'toMillis' in ts && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  if (typeof ts === 'object' && 'seconds' in ts && typeof ts.seconds === 'number') {
    return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1e6);
  }
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function formatTimestampRu(ts: FirestoreTimestampLike): string {
  const ms = toMillis(ts);
  if (ms === null) return '—';
  try {
    return new Date(ms).toLocaleString('ru-RU', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return new Date(ms).toISOString();
  }
}

export function isItemPurgeable(item: { deleted?: boolean; deletedAt?: FirestoreTimestampLike | null }): boolean {
  if (item.deleted !== true) return false;
  const deletedMs = toMillis(item.deletedAt);
  if (deletedMs === null) return false;
  return Date.now() - deletedMs >= PURGE_RETENTION_MS;
}

export function daysUntilPurgeable(item: { deleted?: boolean; deletedAt?: FirestoreTimestampLike | null }): number {
  const deletedMs = toMillis(item.deletedAt);
  if (deletedMs === null) return PURGE_RETENTION_DAYS;
  const elapsedMs = Date.now() - deletedMs;
  if (elapsedMs >= PURGE_RETENTION_MS) return 0;
  return Math.ceil((PURGE_RETENTION_MS - elapsedMs) / (24 * 60 * 60 * 1000));
}

/**
 * Sorts folders or clauses by ascending `order`, breaking ties by `name` (Section 3, п. 6).
 */
export function sortByOrderAndName<T extends { order?: number; name?: string; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
    const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    const na = a.name || '';
    const nb = b.name || '';
    const cmp = na.localeCompare(nb, 'uk');
    return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
  });
}

export function computeOrderForAppend(siblings: { order?: number }[]): number {
  let maxOrder = 0;
  for (const s of siblings) {
    if (typeof s.order === 'number' && s.order > maxOrder) {
      maxOrder = s.order;
    }
  }
  return maxOrder + 1000;
}

export function computeOrderBetween(
  prevOrder: number | undefined,
  nextOrder: number | undefined
): { order: number; needsReindex: boolean } {
  if (prevOrder === undefined && nextOrder === undefined) {
    return { order: 1000, needsReindex: false };
  }
  if (prevOrder === undefined && nextOrder !== undefined) {
    const candidate = nextOrder / 2;
    return {
      order: candidate,
      needsReindex: nextOrder - candidate < 0.001 || candidate <= 0,
    };
  }
  if (prevOrder !== undefined && nextOrder === undefined) {
    return { order: prevOrder + 1000, needsReindex: false };
  }
  const diff = nextOrder! - prevOrder!;
  if (diff < 0.001) {
    return { order: prevOrder! + diff / 2, needsReindex: true };
  }
  return { order: (prevOrder! + nextOrder!) / 2, needsReindex: false };
}

/**
 * Recursively strips undefined values from objects and arrays for Firestore compatibility.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === undefined) {
    return null as unknown as T;
  }
  if (data === null || typeof data !== 'object') {
    return data;
  }
  if (data instanceof Timestamp) {
    return data;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data as Record<string, any>)) {
    if (value !== undefined) {
      result[key] = sanitizeForFirestore(value);
    }
  }
  return result as T;
}

function sanitizeStringArray(arr?: string[], maxLen = 100): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((v) => String(v ?? ''))
    .filter((v) => v.length > 0)
    .slice(0, maxLen);
}

function sanitizeAttributesMap(attrs?: Record<string, string>): Record<string, string> {
  if (!attrs || typeof attrs !== 'object') return {};
  const cleaned: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(attrs)) {
    const key = String(k ?? '');
    if (!key) continue;
    cleaned[key.slice(0, 128)] = String(v ?? '').slice(0, 1000);
    count++;
    if (count >= 100) break;
  }
  return cleaned;
}

function normalizeClauseFromFirestore(id: string, raw: Record<string, any>): Clause {
  const normalized: Clause = {
    ...(raw as Clause),
    id,
    name: typeof raw.name === 'string' ? raw.name : '',
    category: typeof raw.category === 'string' ? raw.category : '',
    folderId: typeof raw.folderId === 'string' ? raw.folderId : '',
    order: typeof raw.order === 'number' ? raw.order : 0,
    titleRu: typeof raw.titleRu === 'string' ? raw.titleRu : '',
    contentRu: typeof raw.contentRu === 'string' ? raw.contentRu : '',
    titleEn: typeof raw.titleEn === 'string' ? raw.titleEn : '',
    contentEn: typeof raw.contentEn === 'string' ? raw.contentEn : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    comments: typeof raw.comments === 'string' ? raw.comments : '',
    isFavorite: Boolean(raw.isFavorite),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    keywords: Array.isArray(raw.keywords) ? raw.keywords.map(String) : [],
    attributes: raw.attributes && typeof raw.attributes === 'object' ? raw.attributes : {},
    rev: typeof raw.rev === 'number' ? raw.rev : 0,
    deleted: Boolean(raw.deleted),
    deletedAt: raw.deletedAt ?? null,
    deletedBy: typeof raw.deletedBy === 'string' ? raw.deletedBy : undefined,
    deleteGroup: typeof raw.deleteGroup === 'string' ? raw.deleteGroup : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    updatedAt: raw.updatedAt ?? null,
    createdAt: raw.createdAt ?? null,
  };
  // Always compute variables dynamically from text (never trust stale stored variables)
  normalized.variables = extractClauseVariablesFromClause(normalized);
  return normalized;
}

function normalizeFolderFromFirestore(id: string, raw: Record<string, any>): FolderNode {
  return {
    ...(raw as FolderNode),
    id,
    name: typeof raw.name === 'string' ? raw.name : '',
    parentId: typeof raw.parentId === 'string' ? raw.parentId : '',
    order: typeof raw.order === 'number' ? raw.order : 0,
    rev: typeof raw.rev === 'number' ? raw.rev : 0,
    deleted: Boolean(raw.deleted),
    deletedAt: raw.deletedAt ?? null,
    deletedBy: typeof raw.deletedBy === 'string' ? raw.deletedBy : undefined,
    deleteGroup: typeof raw.deleteGroup === 'string' ? raw.deleteGroup : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    updatedAt: raw.updatedAt ?? null,
  };
}

function deepEqualField(a: any, b: any): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualField(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!deepEqualField(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

/**
 * Editable fields that the web UI understands and diffs for partial updates.
 * Unknown fields written by ClauseBuddy are NEVER touched or deleted.
 */
const WEB_EDITABLE_CLAUSE_FIELDS: (keyof Clause)[] = [
  'name',
  'folderId',
  'order',
  'titleRu',
  'contentRu',
  'titleEn',
  'contentEn',
  'titleUk',
  'contentUk',
  'description',
  'comments',
  'category',
  'conditionRule',
  'rate',
  'isFavorite',
  'tags',
  'keywords',
  'attributes',
  'showTitle',
  'level',
  'dependsOnClauseId',
  'questions',
  'formatAsTitle',
  'repeatClauseField',
  'enabledCondition',
  'position',
  'hideNumber',
  'noAutoSubnumbers',
  'columnsCount',
  'isMultiColumn',
];

function buildCreateClausePayload(
  clause: Clause,
  id: string,
  order: number,
  author: string
): Record<string, any> {
  // Byte-for-byte preservation: NEVER trim or alter titleRu/contentRu/titleEn/contentEn!
  const payload: Record<string, any> = {
    id,
    name: (clause.name ?? '').slice(0, 500),
    folderId: (clause.folderId ?? '').slice(0, 128),
    order,
    titleRu: (clause.titleRu ?? '').slice(0, 1000),
    contentRu: (clause.contentRu ?? '').slice(0, 500000),
    titleEn: (clause.titleEn ?? '').slice(0, 1000),
    contentEn: (clause.contentEn ?? '').slice(0, 500000),
    description: (clause.description ?? '').slice(0, 10000),
    comments: (clause.comments ?? '').slice(0, 10000),
    isFavorite: Boolean(clause.isFavorite),
    tags: sanitizeStringArray(clause.tags, 100),
    keywords: sanitizeStringArray(clause.keywords, 100),
    attributes: sanitizeAttributesMap(clause.attributes),
    rev: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: author.slice(0, 200),
    deleted: false,
    deletedAt: null,
  };

  // Optional fields (only set if defined)
  if (clause.category !== undefined) payload.category = String(clause.category).slice(0, 200);
  if (clause.conditionRule !== undefined) payload.conditionRule = String(clause.conditionRule).slice(0, 5000);
  if (clause.rate !== undefined) payload.rate = String(clause.rate).slice(0, 100);
  if (clause.titleUk !== undefined) payload.titleUk = String(clause.titleUk).slice(0, 1000);
  if (clause.contentUk !== undefined) payload.contentUk = String(clause.contentUk).slice(0, 500000);
  if (clause.level !== undefined) payload.level = clause.level;
  if (clause.showTitle !== undefined) payload.showTitle = Boolean(clause.showTitle);
  if (clause.dependsOnClauseId !== undefined) payload.dependsOnClauseId = String(clause.dependsOnClauseId).slice(0, 128);
  if (clause.questions !== undefined) payload.questions = sanitizeForFirestore(clause.questions.slice(0, 50));
  if (clause.formatAsTitle !== undefined) payload.formatAsTitle = Boolean(clause.formatAsTitle);
  if (clause.repeatClauseField !== undefined) payload.repeatClauseField = String(clause.repeatClauseField).slice(0, 300);
  if (clause.enabledCondition !== undefined) payload.enabledCondition = String(clause.enabledCondition).slice(0, 5000);
  if (clause.position !== undefined) payload.position = clause.position;
  if (clause.hideNumber !== undefined) payload.hideNumber = Boolean(clause.hideNumber);
  if (clause.noAutoSubnumbers !== undefined) payload.noAutoSubnumbers = Boolean(clause.noAutoSubnumbers);
  if (clause.columnsCount !== undefined) payload.columnsCount = clause.columnsCount;
  if (clause.isMultiColumn !== undefined) payload.isMultiColumn = Boolean(clause.isMultiColumn);

  return payload;
}

function buildCreateFolderPayload(
  folder: { id: string; name: string; parentId?: string | null; order: number; level?: number },
  author: string
): Record<string, any> {
  const payload: Record<string, any> = {
    id: folder.id,
    name: (folder.name || 'Папка').slice(0, 200),
    parentId: (folder.parentId || '').slice(0, 128),
    order: folder.order,
    rev: 1,
    updatedAt: serverTimestamp(),
    updatedBy: author.slice(0, 200),
    deleted: false,
    deletedAt: null,
  };
  if (typeof folder.level === 'number') {
    payload.level = folder.level;
  }
  return payload;
}

const TEMPLATE_ALLOWED_KEYS = new Set([
  'id', 'name', 'description', 'category',
  'partyARole', 'partyBRole', 'clauseIds', 'clauses',
  'questionnaire', 'defaultAnswers', 'customVariables',
]);

function prepareTemplatePayload(template: SampleTemplate): Record<string, any> {
  const safeId = normalizeDocId(template.id, true);
  const raw = sanitizeForFirestore({
    ...template,
    id: safeId,
    name: (template.name || 'Шаблон').slice(0, 500),
    category: (template.category || 'Общие').slice(0, 200),
    description: template.description ? template.description.slice(0, 5000) : '',
    clauseIds: template.clauseIds ? template.clauseIds.slice(0, 500) : [],
    clauses: template.clauses ? template.clauses.slice(0, 500) : undefined,
    questionnaire: template.questionnaire ? template.questionnaire.slice(0, 200) : [],
  }) as Record<string, any>;

  const filtered: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (TEMPLATE_ALLOWED_KEYS.has(k) && v !== undefined) {
      filtered[k] = v;
    }
  }
  return filtered;
}

const CONTRACT_ALLOWED_KEYS = new Set([
  'id', 'title', 'number', 'date', 'city',
  'partyA', 'partyB', 'clauses', 'customVariables',
  'bilingual', 'includeTitleInClause', 'includeNumbering',
  'bulletFormat', 'questionnaire', 'printTitle',
  'showSystemPreamble', 'repeatingLists',
  'templateId', 'qaAnswers',
]);

function prepareContractPayload(contract: ContractDocument): Record<string, any> {
  const safeId = normalizeDocId(contract.id, true);
  const raw = sanitizeForFirestore({
    ...contract,
    id: safeId,
    title: (contract.title || 'ДОГОВОР').slice(0, 1000),
    clauses: contract.clauses ? contract.clauses.slice(0, 500) : [],
    questionnaire: contract.questionnaire ? contract.questionnaire.slice(0, 200) : [],
  }) as Record<string, any>;

  const filtered: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (CONTRACT_ALLOWED_KEYS.has(k) && v !== undefined) {
      filtered[k] = v;
    }
  }
  return filtered;
}

// =========================================================================
// Meta Collection (/meta/schema, /meta/attributeDefs)
// =========================================================================

export async function getMetaSchema(): Promise<MetaSchemaDoc | null> {
  const path = `${META_COLLECTION}/schema`;
  try {
    const snap = await getDoc(doc(db, META_COLLECTION, 'schema'));
    if (!snap.exists()) return null;
    return snap.data() as MetaSchemaDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToAttributeDefs(callback: (docData: AttributeDefsDoc | null) => void) {
  const ref = doc(db, META_COLLECTION, 'attributeDefs');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data() as AttributeDefsDoc;
      callback({
        defs: Array.isArray(data.defs) ? data.defs : [],
        rev: typeof data.rev === 'number' ? data.rev : 1,
        updatedAt: data.updatedAt ?? null,
        updatedBy: data.updatedBy,
        deleted: Boolean(data.deleted),
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `${META_COLLECTION}/attributeDefs`);
    }
  );
}

export async function saveAttributeDefsTransactional(
  expectedRev: number | null,
  defs: AttributeDef[]
): Promise<{ status: 'saved'; rev: number } | { status: 'conflict'; remoteRev: number; remoteUpdatedBy: string }> {
  const ref = doc(db, META_COLLECTION, 'attributeDefs');
  const author = getWebAuthor();
  const cleanDefs = defs
    .filter((d) => d && d.name && d.name.trim())
    .slice(0, 100)
    .map((d) => ({
      name: d.name.trim().slice(0, 128),
      type: ['stars', 'yesno', 'tag', 'number'].includes(d.type) ? d.type : 'tag',
    }));

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          defs: cleanDefs,
          rev: 1,
          updatedAt: serverTimestamp(),
          updatedBy: author,
          deleted: false,
        });
        return { status: 'saved' as const, rev: 1 };
      }

      const remote = snap.data() as Record<string, any>;
      const remoteRev = typeof remote.rev === 'number' ? remote.rev : 0;
      if (expectedRev !== null && remoteRev !== expectedRev) {
        return {
          status: 'conflict' as const,
          remoteRev,
          remoteUpdatedBy: String(remote.updatedBy || 'неизвестно'),
        };
      }

      const nextRev = remoteRev + 1;
      tx.set(
        ref,
        {
          defs: cleanDefs,
          rev: nextRev,
          updatedAt: serverTimestamp(),
          updatedBy: author,
          deleted: false,
        },
        { merge: true }
      );
      return { status: 'saved' as const, rev: nextRev };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${META_COLLECTION}/attributeDefs`);
  }
}

// =========================================================================
// Seeding & Real-time Subscriptions
// =========================================================================

/**
 * Seeds initial clauses, templates, and folders into Firestore ONLY if all three collections are empty.
 */
export async function seedFirestoreIfEmpty() {
  try {
    const clausesSnap = await getDocs(collection(db, CLAUSES_COLLECTION));
    const templatesSnap = await getDocs(collection(db, TEMPLATES_COLLECTION));
    const foldersSnap = await getDocs(collection(db, FOLDERS_COLLECTION));

    if (clausesSnap.empty && templatesSnap.empty && foldersSnap.empty) {
      const author = getWebAuthor();
      const batch = writeBatch(db);

      INITIAL_FOLDERS.forEach((folder, idx) => {
        const clean = buildCreateFolderPayload(
          {
            id: normalizeDocId(folder.id, false),
            name: folder.name,
            parentId: folder.parentId || '',
            order: typeof folder.order === 'number' ? folder.order : (idx + 1) * 1000,
          },
          author
        );
        batch.set(doc(db, FOLDERS_COLLECTION, clean.id), clean);
      });

      INITIAL_CLAUSES.forEach((clause, idx) => {
        const safeId = normalizeDocId(clause.id, false);
        const clean = buildCreateClausePayload(clause, safeId, (idx + 1) * 1000, author);
        batch.set(doc(db, CLAUSES_COLLECTION, safeId), clean);
      });

      for (const tpl of SAMPLE_TEMPLATES) {
        const clean = prepareTemplatePayload(tpl);
        batch.set(doc(db, TEMPLATES_COLLECTION, clean.id), clean);
      }

      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CLAUSES_COLLECTION);
  }
}

/**
 * Subscribe to real-time clauses updates (includes deleted docs so Trash UI stays live).
 */
export function subscribeToClauses(callback: (clauses: Clause[]) => void) {
  const q = query(collection(db, CLAUSES_COLLECTION));
  let isFirst = true;
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Clause[] = [];
      snapshot.forEach((docSnap) => {
        items.push(normalizeClauseFromFirestore(docSnap.id, docSnap.data()));
      });
      if (items.length > 0 || !isFirst) {
        callback(sortByOrderAndName(items));
      }
      isFirst = false;
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, CLAUSES_COLLECTION);
    }
  );
}

/**
 * Subscribe to real-time templates updates
 */
export function subscribeToTemplates(callback: (templates: SampleTemplate[]) => void) {
  const q = query(collection(db, TEMPLATES_COLLECTION));
  let isFirst = true;
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SampleTemplate[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as SampleTemplate), id: docSnap.id });
      });
      if (items.length > 0 || !isFirst) {
        callback(items);
      }
      isFirst = false;
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, TEMPLATES_COLLECTION);
    }
  );
}

/**
 * Subscribe to real-time folders updates (includes deleted folders so Trash UI stays live).
 */
export function subscribeToFolders(callback: (folders: FolderNode[]) => void) {
  const q = query(collection(db, FOLDERS_COLLECTION));
  let isFirst = true;
  return onSnapshot(
    q,
    (snapshot) => {
      const items: FolderNode[] = [];
      snapshot.forEach((docSnap) => {
        items.push(normalizeFolderFromFirestore(docSnap.id, docSnap.data()));
      });
      if (items.length > 0 || !isFirst) {
        callback(sortByOrderAndName(items));
      }
      isFirst = false;
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, FOLDERS_COLLECTION);
    }
  );
}

// =========================================================================
// Clause CRUD with Optimistic Concurrency (runTransaction + rev)
// =========================================================================

/**
 * Creates a brand new clause with a random 16-char [a-z0-9] ID, rev=1, serverTimestamps, and order.
 */
export async function createClauseInDb(
  clause: Clause,
  existingSiblings: Clause[] = [],
  options?: { preserveExplicitId?: boolean }
): Promise<Clause> {
  const author = getWebAuthor();
  const folderId = clause.folderId ?? '';
  const siblingsInFolder = existingSiblings.filter(
    (c) => !c.deleted && (c.folderId ?? '') === folderId
  );
  const order =
    typeof clause.order === 'number' && clause.order > 0
      ? clause.order
      : computeOrderForAppend(siblingsInFolder);

  const newId =
    options?.preserveExplicitId && clause.id && VALID_ID_REGEX.test(clause.id)
      ? clause.id
      : generateRandomDocId(16);

  const payload = buildCreateClausePayload({ ...clause, folderId }, newId, order, author);
  const path = `${CLAUSES_COLLECTION}/${newId}`;

  try {
    await setDoc(doc(db, CLAUSES_COLLECTION, newId), payload);
    const createdClause: Clause = {
      ...clause,
      id: newId,
      folderId,
      order,
      titleRu: payload.titleRu,
      contentRu: payload.contentRu,
      titleEn: payload.titleEn,
      contentEn: payload.contentEn,
      description: payload.description,
      comments: payload.comments,
      isFavorite: payload.isFavorite,
      tags: payload.tags,
      keywords: payload.keywords,
      attributes: payload.attributes,
      rev: 1,
      updatedBy: author,
      deleted: false,
      deletedAt: null,
    };
    createdClause.variables = extractClauseVariablesFromClause(createdClause);
    return createdClause;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export type ClauseSaveResult =
  | { status: 'saved'; clause: Clause; rev: number; noChanges?: boolean }
  | { status: 'conflict'; conflict: ClauseConflict };

/**
 * Updates an existing clause inside a Firestore runTransaction:
 * - Verifies remote rev === expectedRev (loaded when editor opened).
 * - Writes ONLY changed fields via merge:true / update so unknown ClauseBuddy fields are preserved.
 * - Increments rev by 1, sets updatedAt: serverTimestamp(), updatedBy: "web:<email>".
 * - Preserves contentRu / contentEn / titleRu / titleEn byte-for-byte.
 */
export async function updateClauseTransactional(
  originalSnapshot: Clause,
  updatedClause: Clause,
  options?: { forceOverwrite?: boolean }
): Promise<ClauseSaveResult> {
  const clauseId = originalSnapshot.id;
  const ref = doc(db, CLAUSES_COLLECTION, clauseId);
  const path = `${CLAUSES_COLLECTION}/${clauseId}`;
  const author = getWebAuthor();

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Документ не найден в базе данных (возможно, был удалён навсегда).');
      }

      const rawRemote = snap.data() as Record<string, any>;
      const remoteClause = normalizeClauseFromFirestore(clauseId, rawRemote);
      const hasLegacyNoRev = typeof rawRemote.rev !== 'number';
      const remoteRev = hasLegacyNoRev ? 0 : rawRemote.rev;
      const expectedRev = typeof originalSnapshot.rev === 'number' ? originalSnapshot.rev : 0;

      if (!options?.forceOverwrite && !hasLegacyNoRev && remoteRev !== expectedRev) {
        return {
          status: 'conflict' as const,
          conflict: {
            clauseId,
            localClause: updatedClause,
            remoteClause,
            baseRev: expectedRev,
            remoteRev,
            remoteUpdatedBy: remoteClause.updatedBy || 'другой пользователь',
            remoteUpdatedAt: formatTimestampRu(remoteClause.updatedAt),
          },
        };
      }

      // Compute ONLY changed editable fields (byte-for-byte comparison)
      const changedFields: Record<string, any> = {};

      if (options?.forceOverwrite) {
        // User explicitly chose "Сохранить свою поверх" in conflict dialog
        changedFields.name = (updatedClause.name ?? '').slice(0, 500);
        changedFields.folderId = (updatedClause.folderId ?? '').slice(0, 128);
        changedFields.titleRu = (updatedClause.titleRu ?? '').slice(0, 1000);
        changedFields.contentRu = (updatedClause.contentRu ?? '').slice(0, 500000);
        changedFields.titleEn = (updatedClause.titleEn ?? '').slice(0, 1000);
        changedFields.contentEn = (updatedClause.contentEn ?? '').slice(0, 500000);
        changedFields.description = (updatedClause.description ?? '').slice(0, 10000);
        changedFields.comments = (updatedClause.comments ?? '').slice(0, 10000);
        changedFields.isFavorite = Boolean(updatedClause.isFavorite);
        changedFields.tags = sanitizeStringArray(updatedClause.tags, 100);
        changedFields.keywords = sanitizeStringArray(updatedClause.keywords, 100);
        changedFields.attributes = sanitizeAttributesMap(updatedClause.attributes);
        if (updatedClause.category !== undefined) changedFields.category = String(updatedClause.category).slice(0, 200);
        if (updatedClause.conditionRule !== undefined) changedFields.conditionRule = String(updatedClause.conditionRule).slice(0, 5000);
        if (updatedClause.rate !== undefined) changedFields.rate = String(updatedClause.rate).slice(0, 100);
        if (updatedClause.showTitle !== undefined) changedFields.showTitle = Boolean(updatedClause.showTitle);
        if (updatedClause.hideNumber !== undefined) changedFields.hideNumber = Boolean(updatedClause.hideNumber);
        if (updatedClause.noAutoSubnumbers !== undefined) changedFields.noAutoSubnumbers = Boolean(updatedClause.noAutoSubnumbers);
        if (updatedClause.questions !== undefined) changedFields.questions = sanitizeForFirestore(updatedClause.questions.slice(0, 50));
      } else {
        for (const field of WEB_EDITABLE_CLAUSE_FIELDS) {
          const prevVal = originalSnapshot[field];
          const nextVal = updatedClause[field];

          if (field === 'tags') {
            const a = sanitizeStringArray(prevVal as string[] | undefined, 100);
            const b = sanitizeStringArray(nextVal as string[] | undefined, 100);
            if (!deepEqualField(a, b)) changedFields.tags = b;
            continue;
          }
          if (field === 'keywords') {
            const a = sanitizeStringArray(prevVal as string[] | undefined, 100);
            const b = sanitizeStringArray(nextVal as string[] | undefined, 100);
            if (!deepEqualField(a, b)) changedFields.keywords = b;
            continue;
          }
          if (field === 'attributes') {
            const a = sanitizeAttributesMap(prevVal as Record<string, string> | undefined);
            const b = sanitizeAttributesMap(nextVal as Record<string, string> | undefined);
            if (!deepEqualField(a, b)) changedFields.attributes = b;
            continue;
          }
          if (
            field === 'name' ||
            field === 'folderId' ||
            field === 'titleRu' ||
            field === 'contentRu' ||
            field === 'titleEn' ||
            field === 'contentEn' ||
            field === 'description' ||
            field === 'comments'
          ) {
            const a = typeof prevVal === 'string' ? prevVal : '';
            const b = typeof nextVal === 'string' ? nextVal : '';
            if (a !== b) {
              changedFields[field] = b;
            }
            continue;
          }
          if (!deepEqualField(prevVal, nextVal) && nextVal !== undefined) {
            changedFields[field] = sanitizeForFirestore(nextVal);
          }
        }
      }

      // If opened and saved without any changes (and doc is already v2), skip write completely:
      // guarantees 0 modified bytes and avoids unnecessary rev increments.
      if (!hasLegacyNoRev && !options?.forceOverwrite && Object.keys(changedFields).length === 0) {
        return {
          status: 'saved' as const,
          clause: remoteClause,
          rev: remoteRev,
          noChanges: true,
        };
      }

      const nextRev = hasLegacyNoRev ? 1 : remoteRev + 1;
      const writePatch: Record<string, any> = {
        ...changedFields,
        rev: nextRev,
        updatedAt: serverTimestamp(),
        updatedBy: author,
      };

      // If upgrading an unmigrated legacy doc on-the-fly, ensure all mandatory v2 fields exist
      if (hasLegacyNoRev) {
        writePatch.id = clauseId;
        if (typeof rawRemote.folderId !== 'string') writePatch.folderId = updatedClause.folderId ?? '';
        if (typeof rawRemote.order !== 'number') writePatch.order = updatedClause.order ?? 1000;
        if (typeof rawRemote.titleRu !== 'string') writePatch.titleRu = updatedClause.titleRu ?? '';
        if (typeof rawRemote.contentRu !== 'string') writePatch.contentRu = updatedClause.contentRu ?? '';
        if (typeof rawRemote.titleEn !== 'string') writePatch.titleEn = updatedClause.titleEn ?? '';
        if (typeof rawRemote.contentEn !== 'string') writePatch.contentEn = updatedClause.contentEn ?? '';
        if (typeof rawRemote.description !== 'string') writePatch.description = updatedClause.description ?? '';
        if (typeof rawRemote.comments !== 'string') writePatch.comments = updatedClause.comments ?? '';
        if (typeof rawRemote.isFavorite !== 'boolean') writePatch.isFavorite = Boolean(updatedClause.isFavorite);
        if (!Array.isArray(rawRemote.tags)) writePatch.tags = sanitizeStringArray(updatedClause.tags, 100);
        if (!Array.isArray(rawRemote.keywords)) writePatch.keywords = sanitizeStringArray(updatedClause.keywords, 100);
        if (!rawRemote.attributes || typeof rawRemote.attributes !== 'object') {
          writePatch.attributes = sanitizeAttributesMap(updatedClause.attributes);
        }
        writePatch.deleted = Boolean(rawRemote.deleted);
        writePatch.deletedAt = rawRemote.deletedAt instanceof Timestamp ? rawRemote.deletedAt : null;
        if (!(rawRemote.createdAt instanceof Timestamp)) {
          const parsedMs = toMillis(rawRemote.createdAt);
          writePatch.createdAt = parsedMs ? Timestamp.fromMillis(parsedMs) : serverTimestamp();
        }
      }

      // Use set(..., { merge: true }) so unknown fields from ClauseBuddy are NEVER wiped
      tx.set(ref, writePatch, { merge: true });

      const mergedClause: Clause = {
        ...remoteClause,
        ...changedFields,
        rev: nextRev,
        updatedBy: author,
      };
      mergedClause.variables = extractClauseVariablesFromClause(mergedClause);

      return {
        status: 'saved' as const,
        clause: mergedClause,
        rev: nextRev,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Conflict option 3: saves user's edited version as a brand-new copy with a fresh random ID.
 */
export async function duplicateClauseAsCopy(
  clause: Clause,
  existingClauses: Clause[]
): Promise<Clause> {
  const copyName = clause.name
    ? `${clause.name} (копия)`
    : `${clause.titleRu || 'Пункт'} (копия)`;

  return createClauseInDb(
    {
      ...clause,
      id: '',
      name: copyName,
      order: undefined,
      rev: 1,
      deleted: false,
      deletedAt: null,
      deletedBy: undefined,
      deleteGroup: undefined,
    },
    existingClauses
  );
}

// =========================================================================
// Folder CRUD & Ordering (Section 3, п. 5–7)
// =========================================================================

export function isDescendantFolder(
  candidateParentId: string,
  folderId: string,
  allFolders: FolderNode[]
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === folderId) return true;
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  let cursor = byId.get(candidateParentId);
  const visited = new Set<string>();
  while (cursor) {
    if (cursor.id === folderId) return true;
    if (visited.has(cursor.id)) break;
    visited.add(cursor.id);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return false;
}

export async function createFolderInDb(
  name: string,
  parentId: string,
  allFolders: FolderNode[]
): Promise<FolderNode> {
  const cleanName = name.trim().slice(0, 200);
  if (!cleanName) {
    throw new Error('Имя папки не может быть пустым.');
  }
  const cleanParentId = (parentId || '').slice(0, 128);
  const siblings = allFolders.filter((f) => !f.deleted && (f.parentId || '') === cleanParentId);
  const order = computeOrderForAppend(siblings);
  const newId = generateRandomDocId(16);
  const author = getWebAuthor();

  const payload = buildCreateFolderPayload(
    { id: newId, name: cleanName, parentId: cleanParentId, order },
    author
  );
  const path = `${FOLDERS_COLLECTION}/${newId}`;

  try {
    await setDoc(doc(db, FOLDERS_COLLECTION, newId), payload);
    return {
      id: newId,
      name: cleanName,
      parentId: cleanParentId,
      order,
      rev: 1,
      updatedBy: author,
      deleted: false,
      deletedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameOrMoveFolderTransactional(
  folder: FolderNode,
  updates: { name?: string; parentId?: string; order?: number },
  allFolders: FolderNode[]
): Promise<void> {
  if (updates.parentId !== undefined && isDescendantFolder(updates.parentId, folder.id, allFolders)) {
    throw new Error('Нельзя переместить папку в саму себя или в свою подпапку.');
  }

  const ref = doc(db, FOLDERS_COLLECTION, folder.id);
  const path = `${FOLDERS_COLLECTION}/${folder.id}`;
  const author = getWebAuthor();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Папка не найдена в базе данных.');
      }
      const remote = snap.data() as Record<string, any>;
      const remoteRev = typeof remote.rev === 'number' ? remote.rev : 0;
      const expectedRev = typeof folder.rev === 'number' ? folder.rev : 0;

      if (remoteRev > 0 && expectedRev > 0 && remoteRev !== expectedRev) {
        throw new Error(
          `Папка изменена другим пользователем (${remote.updatedBy || 'неизвестно'}). Обновите список и повторите действие.`
        );
      }

      const patch: Record<string, any> = {
        rev: remoteRev > 0 ? remoteRev + 1 : 1,
        updatedAt: serverTimestamp(),
        updatedBy: author,
      };
      if (updates.name !== undefined) {
        const trimmed = updates.name.trim().slice(0, 200);
        if (!trimmed) throw new Error('Имя папки не может быть пустым.');
        patch.name = trimmed;
      }
      if (updates.parentId !== undefined) {
        patch.parentId = updates.parentId.slice(0, 128);
      }
      if (updates.order !== undefined) {
        patch.order = updates.order;
      }

      if (remoteRev === 0) {
        patch.id = folder.id;
        if (typeof remote.parentId !== 'string') patch.parentId = updates.parentId ?? folder.parentId ?? '';
        if (typeof remote.order !== 'number') patch.order = updates.order ?? folder.order ?? 1000;
        patch.deleted = Boolean(remote.deleted);
        patch.deletedAt = remote.deletedAt instanceof Timestamp ? remote.deletedAt : null;
      }

      tx.set(ref, patch, { merge: true });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Reorders a clause inside a folder using midpoint order calculation,
 * auto-reindexing the entire folder with step 1000 in a single writeBatch when gap < 0.001 (Section 3, п. 6).
 */
export async function reorderClauseInFolder(
  clauseId: string,
  targetFolderId: string,
  newIndex: number,
  allClauses: Clause[]
): Promise<void> {
  const author = getWebAuthor();
  const siblings = sortByOrderAndName(
    allClauses.filter((c) => !c.deleted && (c.folderId || '') === targetFolderId && c.id !== clauseId)
  );
  const targetClause = allClauses.find((c) => c.id === clauseId);
  if (!targetClause) return;

  const clampedIdx = Math.max(0, Math.min(siblings.length, newIndex));
  const prevItem = clampedIdx > 0 ? siblings[clampedIdx - 1] : undefined;
  const nextItem = clampedIdx < siblings.length ? siblings[clampedIdx] : undefined;

  const { order, needsReindex } = computeOrderBetween(prevItem?.order, nextItem?.order);

  if (!needsReindex) {
    await updateClauseTransactional(targetClause, {
      ...targetClause,
      folderId: targetFolderId,
      order,
    });
    return;
  }

  // Gap < 0.001 -> renumber entire folder in one writeBatch with step 1000, rev + 1 on each
  const reordered = [...siblings];
  reordered.splice(clampedIdx, 0, targetClause);

  try {
    for (let start = 0; start < reordered.length; start += MAX_BATCH_OPS) {
      const chunk = reordered.slice(start, start + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      chunk.forEach((item, offset) => {
        const idx = start + offset;
        const ref = doc(db, CLAUSES_COLLECTION, item.id);
        const currentRev = typeof item.rev === 'number' && item.rev > 0 ? item.rev : 0;
        batch.set(
          ref,
          {
            folderId: targetFolderId,
            order: (idx + 1) * 1000,
            rev: currentRev > 0 ? currentRev + 1 : 1,
            updatedAt: serverTimestamp(),
            updatedBy: author,
          },
          { merge: true }
        );
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CLAUSES_COLLECTION);
  }
}

// =========================================================================
// Soft Delete, Trash (Корзина), Restore by deleteGroup, 30-day Purge (Section 4)
// =========================================================================

/**
 * Soft-deletes a single clause inside a transaction (rev + 1, deleted: true, deleteGroup).
 * Never calls deleteDoc!
 */
export async function softDeleteClause(clause: Clause): Promise<string> {
  const ref = doc(db, CLAUSES_COLLECTION, clause.id);
  const path = `${CLAUSES_COLLECTION}/${clause.id}`;
  const author = getWebAuthor();
  const deleteGroup = generateRandomDocId(16);
  const purgeAt = Timestamp.fromMillis(Date.now() + PURGE_RETENTION_MS);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const remote = snap.data() as Record<string, any>;
      const remoteRev = typeof remote.rev === 'number' ? remote.rev : 0;
      const patch: Record<string, any> = {
        deleted: true,
        deletedAt: serverTimestamp(),
        deletedBy: author,
        deleteGroup,
        purgeAt,
        rev: remoteRev > 0 ? remoteRev + 1 : 1,
        updatedAt: serverTimestamp(),
        updatedBy: author,
      };
      if (remoteRev === 0) {
        patch.id = clause.id;
        if (typeof remote.folderId !== 'string') patch.folderId = clause.folderId ?? '';
        if (typeof remote.order !== 'number') patch.order = clause.order ?? 1000;
        if (typeof remote.titleRu !== 'string') patch.titleRu = clause.titleRu ?? '';
        if (typeof remote.contentRu !== 'string') patch.contentRu = clause.contentRu ?? '';
        if (typeof remote.titleEn !== 'string') patch.titleEn = clause.titleEn ?? '';
        if (typeof remote.contentEn !== 'string') patch.contentEn = clause.contentEn ?? '';
        if (typeof remote.description !== 'string') patch.description = clause.description ?? '';
        if (typeof remote.comments !== 'string') patch.comments = clause.comments ?? '';
        if (typeof remote.isFavorite !== 'boolean') patch.isFavorite = Boolean(clause.isFavorite);
        if (!Array.isArray(remote.tags)) patch.tags = clause.tags || [];
        if (!Array.isArray(remote.keywords)) patch.keywords = clause.keywords || [];
        if (!remote.attributes || typeof remote.attributes !== 'object') patch.attributes = clause.attributes || {};
        if (!(remote.createdAt instanceof Timestamp)) {
          const ms = toMillis(remote.createdAt);
          patch.createdAt = ms ? Timestamp.fromMillis(ms) : serverTimestamp();
        }
      }
      tx.set(ref, patch, { merge: true });
    });
    return deleteGroup;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Soft-deletes a folder together with ALL descendant subfolders and ALL clauses inside them
 * in batched atomic writes sharing a single deleteGroup, incrementing rev + 1 on every doc (Section 4, п. 2).
 */
export async function softDeleteFolderCascade(
  folderId: string,
  allFolders: FolderNode[],
  allClauses: Clause[]
): Promise<{ deleteGroup: string; foldersCount: number; clausesCount: number }> {
  const author = getWebAuthor();
  const deleteGroup = generateRandomDocId(16);
  const purgeAt = Timestamp.fromMillis(Date.now() + PURGE_RETENTION_MS);

  // Collect target folder and all non-deleted descendant folders
  const folderIdsToDelete = new Set<string>();
  const collectSubtree = (id: string) => {
    if (folderIdsToDelete.has(id)) return;
    folderIdsToDelete.add(id);
    allFolders
      .filter((f) => !f.deleted && (f.parentId || '') === id)
      .forEach((child) => collectSubtree(child.id));
  };
  collectSubtree(folderId);

  const foldersToDelete = allFolders.filter((f) => folderIdsToDelete.has(f.id) && !f.deleted);
  const clausesToDelete = allClauses.filter(
    (c) => !c.deleted && folderIdsToDelete.has(c.folderId || '')
  );

  type BatchOp = { collectionName: 'folders' | 'clauses'; id: string; item: FolderNode | Clause };
  const ops: BatchOp[] = [
    ...foldersToDelete.map((f) => ({ collectionName: 'folders' as const, id: f.id, item: f })),
    ...clausesToDelete.map((c) => ({ collectionName: 'clauses' as const, id: c.id, item: c })),
  ];

  try {
    for (let start = 0; start < ops.length; start += MAX_BATCH_OPS) {
      const chunk = ops.slice(start, start + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, op.collectionName, op.id);
        const currentRev = typeof op.item.rev === 'number' && op.item.rev > 0 ? op.item.rev : 0;
        batch.set(
          ref,
          {
            deleted: true,
            deletedAt: serverTimestamp(),
            deletedBy: author,
            deleteGroup,
            purgeAt,
            rev: currentRev > 0 ? currentRev + 1 : 1,
            updatedAt: serverTimestamp(),
            updatedBy: author,
          },
          { merge: true }
        );
      }
      await batch.commit();
    }

    return {
      deleteGroup,
      foldersCount: foldersToDelete.length,
      clausesCount: clausesToDelete.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${FOLDERS_COLLECTION}/${folderId}`);
  }
}

/**
 * Restores all folders & clauses matching a deleteGroup (or a single standalone item).
 * If a restored item's parent folder no longer exists or remains deleted, moves it to root ("").
 * Sets deleted: false, deletedAt: null, removes deleteGroup/deletedBy/purgeAt, increments rev + 1 (Section 4, п. 4.1).
 */
export async function restoreDeletedItems(
  target: { deleteGroup?: string; singleType?: 'folders' | 'clauses'; singleId?: string },
  allFolders: FolderNode[],
  allClauses: Clause[]
): Promise<{ foldersRestored: number; clausesRestored: number }> {
  const author = getWebAuthor();

  const foldersToRestore = target.deleteGroup
    ? allFolders.filter((f) => f.deleted && f.deleteGroup === target.deleteGroup)
    : target.singleType === 'folders' && target.singleId
      ? allFolders.filter((f) => f.deleted && f.id === target.singleId)
      : [];

  const clausesToRestore = target.deleteGroup
    ? allClauses.filter((c) => c.deleted && c.deleteGroup === target.deleteGroup)
    : target.singleType === 'clauses' && target.singleId
      ? allClauses.filter((c) => c.deleted && c.id === target.singleId)
      : [];

  const activeFolderIdsAfterRestore = new Set<string>([
    ...allFolders.filter((f) => !f.deleted).map((f) => f.id),
    ...foldersToRestore.map((f) => f.id),
  ]);

  type RestoreOp = {
    collectionName: 'folders' | 'clauses';
    id: string;
    rev: number;
    patch: Record<string, any>;
  };

  const ops: RestoreOp[] = [];

  for (const f of foldersToRestore) {
    const parentStillValid = f.parentId && activeFolderIdsAfterRestore.has(f.parentId);
    const currentRev = typeof f.rev === 'number' && f.rev > 0 ? f.rev : 0;
    const patch: Record<string, any> = {
      deleted: false,
      deletedAt: null,
      deletedBy: deleteField(),
      deleteGroup: deleteField(),
      purgeAt: deleteField(),
      rev: currentRev > 0 ? currentRev + 1 : 1,
      updatedAt: serverTimestamp(),
      updatedBy: author,
    };
    if (!parentStillValid) {
      patch.parentId = '';
    }
    ops.push({ collectionName: 'folders', id: f.id, rev: currentRev, patch });
  }

  for (const c of clausesToRestore) {
    const folderStillValid = c.folderId && activeFolderIdsAfterRestore.has(c.folderId);
    const currentRev = typeof c.rev === 'number' && c.rev > 0 ? c.rev : 0;
    const patch: Record<string, any> = {
      deleted: false,
      deletedAt: null,
      deletedBy: deleteField(),
      deleteGroup: deleteField(),
      purgeAt: deleteField(),
      rev: currentRev > 0 ? currentRev + 1 : 1,
      updatedAt: serverTimestamp(),
      updatedBy: author,
    };
    if (!folderStillValid) {
      patch.folderId = '';
    }
    ops.push({ collectionName: 'clauses', id: c.id, rev: currentRev, patch });
  }

  try {
    for (let start = 0; start < ops.length; start += MAX_BATCH_OPS) {
      const chunk = ops.slice(start, start + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.update(doc(db, op.collectionName, op.id), op.patch);
      }
      await batch.commit();
    }

    return {
      foldersRestored: foldersToRestore.length,
      clausesRestored: clausesToRestore.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CLAUSES_COLLECTION);
  }
}

/**
 * Permanently deletes a soft-deleted item ONLY if deleted == true AND deletedAt is older than 30 days.
 * Enforced both here and server-side in firestore.rules purgeable().
 */
export async function purgeExpiredDeletedItem(
  collectionName: 'clauses' | 'folders' | TrashableCollection,
  item: { id: string; deleted?: boolean; deletedAt?: FirestoreTimestampLike | null }
): Promise<void> {
  if (!isItemPurgeable(item)) {
    const remaining = daysUntilPurgeable(item);
    throw new Error(
      `Окончательное удаление разрешено только через ${PURGE_RETENTION_DAYS} дней после помещения в корзину (осталось ${remaining} дн.). Это защищает офлайн-копии ClauseBuddy.`
    );
  }

  const path = `${collectionName}/${item.id}`;
  try {
    await deleteDoc(doc(db, collectionName, item.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Safe idempotent cleanup of all items in Trash whose deletedAt is older than 30 days (Section 4, п. 6).
 */
export async function purgeAllExpiredTrash(
  allFolders: FolderNode[],
  allClauses: Clause[],
  allTemplates: SampleTemplate[] = [],
  allContracts: ContractSummary[] = []
): Promise<{ purgedFolders: number; purgedClauses: number; purgedTemplates: number; purgedContracts: number }> {
  const expiredFolders = allFolders.filter((f) => isItemPurgeable(f));
  const expiredClauses = allClauses.filter((c) => isItemPurgeable(c));
  const expiredTemplates = allTemplates.filter((t) => isItemPurgeable(t));
  const expiredContracts = allContracts.filter((c) => isItemPurgeable(c));

  const ops: { col: string; id: string }[] = [
    ...expiredClauses.map((c) => ({ col: CLAUSES_COLLECTION, id: c.id })),
    ...expiredFolders.map((f) => ({ col: FOLDERS_COLLECTION, id: f.id })),
    ...expiredTemplates.map((t) => ({ col: TEMPLATES_COLLECTION, id: t.id })),
    ...expiredContracts.map((c) => ({ col: CONTRACTS_COLLECTION, id: c.id })),
  ];

  try {
    for (let start = 0; start < ops.length; start += MAX_BATCH_OPS) {
      const chunk = ops.slice(start, start + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.delete(doc(db, op.col, op.id));
      }
      await batch.commit();
    }
    return {
      purgedFolders: expiredFolders.length,
      purgedClauses: expiredClauses.length,
      purgedTemplates: expiredTemplates.length,
      purgedContracts: expiredContracts.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, CLAUSES_COLLECTION);
  }
}

// =========================================================================
// XML Batch Import (Schema v2 compliant)
// =========================================================================

export async function batchImportClausesAndFolders(
  newClauses: Clause[],
  newFolders: FolderNode[],
  onProgress?: (current: number, total: number) => void,
  attributeDefs?: AttributeDef[]
): Promise<{ importedClauses: number; importedFolders: number }> {
  const author = getWebAuthor();
  let importedClauses = 0;
  let importedFolders = 0;
  const total = newFolders.length + newClauses.length;
  let current = 0;

  // Read existing docs first so we respect rev + 1 on updates and rev: 1 on creates
  const [existingFoldersSnap, existingClausesSnap] = await Promise.all([
    getDocs(collection(db, FOLDERS_COLLECTION)),
    getDocs(collection(db, CLAUSES_COLLECTION)),
  ]);

  const existingFolderRevs = new Map<string, number>();
  existingFoldersSnap.forEach((d) => {
    const r = d.data()?.rev;
    existingFolderRevs.set(d.id, typeof r === 'number' ? r : 0);
  });

  const existingClauseMeta = new Map<string, { rev: number; hasCreatedAtTimestamp: boolean }>();
  existingClausesSnap.forEach((d) => {
    const data = d.data();
    existingClauseMeta.set(d.id, {
      rev: typeof data?.rev === 'number' ? data.rev : 0,
      hasCreatedAtTimestamp: data?.createdAt instanceof Timestamp,
    });
  });

  const folderOrderCounter = new Map<string, number>();
  for (let start = 0; start < newFolders.length; start += MAX_BATCH_OPS) {
    const chunk = newFolders.slice(start, start + MAX_BATCH_OPS);
    const batch = writeBatch(db);

    for (const folder of chunk) {
      const safeId = normalizeDocId(folder.id, false);
      const parentId = folder.parentId || '';
      const nextIdx = (folderOrderCounter.get(parentId) || 0) + 1;
      folderOrderCounter.set(parentId, nextIdx);
      const order = typeof folder.order === 'number' && folder.order > 0 ? folder.order : nextIdx * 1000;

      const existingRev = existingFolderRevs.get(safeId);
      const nextRev = existingRev !== undefined && existingRev > 0 ? existingRev + 1 : 1;

      const payload: Record<string, any> = {
        id: safeId,
        name: (folder.name || 'Папка').slice(0, 200),
        parentId,
        order,
        rev: nextRev,
        updatedAt: serverTimestamp(),
        updatedBy: author,
        deleted: false,
        deletedAt: null,
      };
      if (typeof folder.level === 'number') payload.level = folder.level;

      batch.set(doc(db, FOLDERS_COLLECTION, safeId), payload, { merge: true });
      importedFolders++;
      current++;
    }

    try {
      await batch.commit();
      if (onProgress) onProgress(current, total);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, FOLDERS_COLLECTION);
    }
  }

  const clauseOrderCounter = new Map<string, number>();
  for (let start = 0; start < newClauses.length; start += MAX_BATCH_OPS) {
    const chunk = newClauses.slice(start, start + MAX_BATCH_OPS);
    const batch = writeBatch(db);

    for (const clause of chunk) {
      const safeId = normalizeDocId(clause.id, false);
      const folderId = clause.folderId || '';
      const nextIdx = (clauseOrderCounter.get(folderId) || 0) + 1;
      clauseOrderCounter.set(folderId, nextIdx);
      const order = typeof clause.order === 'number' && clause.order > 0 ? clause.order : nextIdx * 1000;

      const existingMeta = existingClauseMeta.get(safeId);
      const nextRev = existingMeta && existingMeta.rev > 0 ? existingMeta.rev + 1 : 1;

      const payload = buildCreateClausePayload({ ...clause, folderId }, safeId, order, author);
      payload.rev = nextRev;
      if (existingMeta && existingMeta.hasCreatedAtTimestamp) {
        delete payload.createdAt;
      }

      batch.set(doc(db, CLAUSES_COLLECTION, safeId), payload, { merge: true });
      importedClauses++;
      current++;
    }

    try {
      await batch.commit();
      if (onProgress) onProgress(current, total);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, CLAUSES_COLLECTION);
    }
  }

  if (attributeDefs && attributeDefs.length > 0) {
    try {
      const snap = await getDoc(doc(db, META_COLLECTION, 'attributeDefs'));
      const existingRev = snap.exists() && typeof snap.data()?.rev === 'number' ? snap.data().rev : null;
      await saveAttributeDefsTransactional(existingRev, attributeDefs);
    } catch {
      // Non-fatal if attributeDefs has concurrent edit
    }
  }

  return { importedClauses, importedFolders };
}

// =========================================================================
// Backup & Schema v2 Migration (Section 7)
// =========================================================================

function serializeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return val;
  if (val instanceof Timestamp) return { _firestoreTimestamp: val.toDate().toISOString() };
  if (Array.isArray(val)) return val.map(serializeFirestoreValue);
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

export async function exportFullDatabaseBackup(): Promise<Record<string, any>> {
  try {
    const [clausesSnap, foldersSnap, templatesSnap, contractsSnap, schemaSnap, attrDefsSnap] =
      await Promise.all([
        getDocs(collection(db, CLAUSES_COLLECTION)),
        getDocs(collection(db, FOLDERS_COLLECTION)),
        getDocs(collection(db, TEMPLATES_COLLECTION)),
        getDocs(collection(db, CONTRACTS_COLLECTION)),
        getDoc(doc(db, META_COLLECTION, 'schema')),
        getDoc(doc(db, META_COLLECTION, 'attributeDefs')),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      exportedBy: getWebAuthor(),
      collections: {
        folders: foldersSnap.docs.map((d) => ({ _docId: d.id, ...serializeFirestoreValue(d.data()) })),
        clauses: clausesSnap.docs.map((d) => ({ _docId: d.id, ...serializeFirestoreValue(d.data()) })),
        templates: templatesSnap.docs.map((d) => ({ _docId: d.id, ...serializeFirestoreValue(d.data()) })),
        contracts: contractsSnap.docs.map((d) => ({ _docId: d.id, ...serializeFirestoreValue(d.data()) })),
        meta: {
          schema: schemaSnap.exists() ? serializeFirestoreValue(schemaSnap.data()) : null,
          attributeDefs: attrDefsSnap.exists() ? serializeFirestoreValue(attrDefsSnap.data()) : null,
        },
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'backup');
  }
}

export async function inspectMigrationStatus(): Promise<MigrationStatus> {
  try {
    const [clausesSnap, foldersSnap, schemaSnap, attrDefsSnap] = await Promise.all([
      getDocs(collection(db, CLAUSES_COLLECTION)),
      getDocs(collection(db, FOLDERS_COLLECTION)),
      getDoc(doc(db, META_COLLECTION, 'schema')),
      getDoc(doc(db, META_COLLECTION, 'attributeDefs')),
    ]);

    let legacyClauses = 0;
    clausesSnap.forEach((d) => {
      const data = d.data();
      const isV2 =
        typeof data.rev === 'number' &&
        data.rev >= 1 &&
        typeof data.deleted === 'boolean' &&
        typeof data.order === 'number' &&
        typeof data.folderId === 'string' &&
        typeof data.titleEn === 'string' &&
        typeof data.contentEn === 'string' &&
        typeof data.description === 'string' &&
        typeof data.comments === 'string' &&
        Array.isArray(data.tags) &&
        Array.isArray(data.keywords) &&
        data.attributes &&
        typeof data.attributes === 'object' &&
        data.updatedAt instanceof Timestamp &&
        data.createdAt instanceof Timestamp &&
        typeof data.updatedBy === 'string';
      if (!isV2) legacyClauses++;
    });

    let legacyFolders = 0;
    foldersSnap.forEach((d) => {
      const data = d.data();
      const isV2 =
        typeof data.rev === 'number' &&
        data.rev >= 1 &&
        typeof data.deleted === 'boolean' &&
        typeof data.order === 'number' &&
        typeof data.parentId === 'string' &&
        data.updatedAt instanceof Timestamp &&
        typeof data.updatedBy === 'string';
      if (!isV2) legacyFolders++;
    });

    return {
      totalClauses: clausesSnap.size,
      legacyClauses,
      totalFolders: foldersSnap.size,
      legacyFolders,
      hasMetaSchema: schemaSnap.exists(),
      schemaVersion: schemaSnap.exists() ? Number(schemaSnap.data()?.schemaVersion ?? null) : null,
      hasAttributeDefs: attrDefsSnap.exists(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'migration-inspect');
  }
}

/**
 * Runs idempotent client-side Owner Migration to Schema v2 (Section 7):
 * - Backfills rev: 1, deleted: false, deletedAt: null, updatedBy: "migration", order, parentId/folderId: ""
 * - Converts ISO date strings updatedAt/createdAt -> Firestore Timestamp
 * - Preserves all existing & unknown fields via merge: true
 * - Creates meta/attributeDefs (if missing) and meta/schema { schemaVersion: 2, updatedAt: serverTimestamp() }
 */
export async function runMigrationToV2(
  onProgress?: (current: number, total: number) => void
): Promise<MigrationResult> {
  try {
    const [foldersSnap, clausesSnap, schemaSnap, attrDefsSnap] = await Promise.all([
      getDocs(collection(db, FOLDERS_COLLECTION)),
      getDocs(collection(db, CLAUSES_COLLECTION)),
      getDoc(doc(db, META_COLLECTION, 'schema')),
      getDoc(doc(db, META_COLLECTION, 'attributeDefs')),
    ]);

    const total = foldersSnap.size + clausesSnap.size + 2;
    let current = 0;
    let migratedFolders = 0;
    let migratedClauses = 0;
    let sampleFolder: Record<string, any> | null = null;
    let sampleClause: Record<string, any> | null = null;

    // 1. Migrate folders grouped by parentId to assign deterministic order = (idx + 1) * 1000
    const rawFolders = foldersSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
    rawFolders.sort((a, b) =>
      String(a.data.name || '').localeCompare(String(b.data.name || ''), 'uk')
    );

    const folderOrderByParent = new Map<string, number>();
    const folderUpdates: { id: string; patch: Record<string, any> }[] = [];

    for (const item of rawFolders) {
      const data = item.data;
      const parentId = typeof data.parentId === 'string' ? data.parentId : '';
      const nextIdx = (folderOrderByParent.get(parentId) || 0) + 1;
      folderOrderByParent.set(parentId, nextIdx);

      const alreadyV2 =
        typeof data.rev === 'number' &&
        data.rev >= 1 &&
        typeof data.deleted === 'boolean' &&
        typeof data.order === 'number' &&
        typeof data.parentId === 'string' &&
        data.updatedAt instanceof Timestamp &&
        typeof data.updatedBy === 'string';

      if (alreadyV2) {
        if (!sampleFolder) sampleFolder = serializeFirestoreValue({ id: item.id, ...data });
        current++;
        continue;
      }

      const nextRev = typeof data.rev === 'number' && data.rev >= 1 ? data.rev + 1 : 1;
      const patch: Record<string, any> = {
        id: item.id,
        name: typeof data.name === 'string' && data.name.length > 0 ? data.name.slice(0, 200) : 'Папка',
        parentId,
        order: typeof data.order === 'number' ? data.order : nextIdx * 1000,
        rev: nextRev,
        updatedAt: serverTimestamp(),
        updatedBy: 'migration',
        deleted: typeof data.deleted === 'boolean' ? data.deleted : false,
        deletedAt: data.deletedAt instanceof Timestamp ? data.deletedAt : null,
      };
      folderUpdates.push({ id: item.id, patch });
    }

    for (let start = 0; start < folderUpdates.length; start += MAX_BATCH_OPS) {
      const chunk = folderUpdates.slice(start, start + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const upd of chunk) {
        batch.set(doc(db, FOLDERS_COLLECTION, upd.id), upd.patch, { merge: true });
      }
      await batch.commit();
      migratedFolders += chunk.length;
      current += chunk.length;
      if (onProgress) onProgress(current, total);
    }

    // 2. Migrate clauses grouped by folderId to assign deterministic order = (idx + 1) * 1000
    const rawClauses = clausesSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
    rawClauses.sort((a, b) =>
      String(a.data.name || '').localeCompare(String(b.data.name || ''), 'uk')
    );

    const clauseOrderByFolder = new Map<string, number>();
    const discoveredAttrDefs = new Map<string, string>();
    const clauseUpdates: { id: string; patch: Record<string, any> }[] = [];

    for (const item of rawClauses) {
      const data = item.data;
      const folderId = typeof data.folderId === 'string' ? data.folderId : '';
      const nextIdx = (clauseOrderByFolder.get(folderId) || 0) + 1;
      clauseOrderByFolder.set(folderId, nextIdx);

      if (data.attributes && typeof data.attributes === 'object') {
        for (const [k, v] of Object.entries(data.attributes)) {
          if (!discoveredAttrDefs.has(k)) {
            discoveredAttrDefs.set(k, /^[1-5]$/.test(String(v).trim()) ? 'stars' : 'tag');
          }
        }
      }

      const alreadyV2 =
        typeof data.rev === 'number' &&
        data.rev >= 1 &&
        typeof data.deleted === 'boolean' &&
        typeof data.order === 'number' &&
        typeof data.folderId === 'string' &&
        typeof data.titleEn === 'string' &&
        typeof data.contentEn === 'string' &&
        typeof data.description === 'string' &&
        typeof data.comments === 'string' &&
        Array.isArray(data.tags) &&
        Array.isArray(data.keywords) &&
        data.attributes &&
        typeof data.attributes === 'object' &&
        data.updatedAt instanceof Timestamp &&
        data.createdAt instanceof Timestamp &&
        typeof data.updatedBy === 'string';

      if (alreadyV2) {
        if (!sampleClause) sampleClause = serializeFirestoreValue({ id: item.id, ...data });
        current++;
        continue;
      }

      const nextRev = typeof data.rev === 'number' && data.rev >= 1 ? data.rev + 1 : 1;
      const createdAtMs = toMillis(data.createdAt);
      const createdAtValue =
        data.createdAt instanceof Timestamp
          ? data.createdAt
          : createdAtMs !== null
            ? Timestamp.fromMillis(createdAtMs)
            : serverTimestamp();

      const patch: Record<string, any> = {
        id: item.id,
        name: typeof data.name === 'string' ? data.name : '',
        folderId,
        order: typeof data.order === 'number' ? data.order : nextIdx * 1000,
        titleRu: typeof data.titleRu === 'string' ? data.titleRu : '',
        contentRu: typeof data.contentRu === 'string' ? data.contentRu : '',
        titleEn: typeof data.titleEn === 'string' ? data.titleEn : '',
        contentEn: typeof data.contentEn === 'string' ? data.contentEn : '',
        description: typeof data.description === 'string' ? data.description : '',
        comments: typeof data.comments === 'string' ? data.comments : '',
        isFavorite: Boolean(data.isFavorite),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
        attributes: data.attributes && typeof data.attributes === 'object' ? sanitizeAttributesMap(data.attributes) : {},
        rev: nextRev,
        updatedAt: serverTimestamp(),
        updatedBy: 'migration',
        deleted: typeof data.deleted === 'boolean' ? data.deleted : false,
        deletedAt: data.deletedAt instanceof Timestamp ? data.deletedAt : null,
        createdAt: createdAtValue,
      };
      clauseUpdates.push({ id: item.id, patch });
    }

    for (let start = 0; start < clauseUpdates.length; start += MAX_BATCH_OPS) {
      const chunk = clauseUpdates.slice(start, start + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const upd of chunk) {
        batch.set(doc(db, CLAUSES_COLLECTION, upd.id), upd.patch, { merge: true });
      }
      await batch.commit();
      migratedClauses += chunk.length;
      current += chunk.length;
      if (onProgress) onProgress(current, total);
    }

    // 3. Create /meta/attributeDefs if missing
    let createdAttributeDefs = false;
    if (!attrDefsSnap.exists()) {
      const defs: AttributeDef[] = Array.from(discoveredAttrDefs.entries()).map(([name, type]) => ({
        name,
        type,
      }));
      await setDoc(doc(db, META_COLLECTION, 'attributeDefs'), {
        defs,
        rev: 1,
        updatedAt: serverTimestamp(),
        updatedBy: 'migration',
        deleted: false,
      });
      createdAttributeDefs = true;
    }
    current++;
    if (onProgress) onProgress(current, total);

    // 4. Create /meta/schema with schemaVersion: 2 if missing
    let createdMetaSchema = false;
    if (!schemaSnap.exists()) {
      await setDoc(doc(db, META_COLLECTION, 'schema'), {
        schemaVersion: SUPPORTED_SCHEMA_VERSION,
        updatedAt: serverTimestamp(),
      });
      createdMetaSchema = true;
    }
    current++;
    if (onProgress) onProgress(current, total);

    // Fetch real migrated samples from Firestore for verification report
    if (!sampleFolder && rawFolders.length > 0) {
      const fSnap = await getDoc(doc(db, FOLDERS_COLLECTION, rawFolders[0].id));
      if (fSnap.exists()) sampleFolder = serializeFirestoreValue(fSnap.data());
    }
    if (!sampleClause && rawClauses.length > 0) {
      const cSnap = await getDoc(doc(db, CLAUSES_COLLECTION, rawClauses[0].id));
      if (cSnap.exists()) sampleClause = serializeFirestoreValue(cSnap.data());
    }

    return {
      migratedFolders,
      migratedClauses,
      createdAttributeDefs,
      createdMetaSchema,
      sampleFolder,
      sampleClause,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'migration-v2');
  }
}

// =========================================================================
// Templates & Contracts CRUD
// =========================================================================

/**
 * Result of a versioned save. `conflict` means somebody else changed (or deleted)
 * the document since our copy was loaded; `remote` is their version (null if it is gone).
 */
export type VersionedSaveResult<T> =
  | { status: 'saved'; rev: number }
  | { status: 'conflict'; remote: T | null };

function currentRev(data: { rev?: unknown } | undefined): number {
  return data && typeof data.rev === 'number' && data.rev > 0 ? data.rev : 0;
}

/**
 * Writes a whole document inside a transaction with optimistic concurrency:
 * the write only happens if the stored rev still equals `expectedRev`
 * (unless `force` is set, which overwrites whatever is stored).
 */
async function versionedFullWrite<T>(
  collectionName: string,
  id: string,
  payload: Record<string, any>,
  expectedRev: number,
  force: boolean,
  toRemote: (id: string, data: Record<string, any>) => T
): Promise<VersionedSaveResult<T>> {
  const ref = doc(db, collectionName, id);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const remoteData = snap.exists() ? (snap.data() as Record<string, any>) : undefined;
    const remoteRev = currentRev(remoteData);

    if (!force) {
      const deletedRemotely = remoteData?.deleted === true;
      const goneRemotely = !remoteData && expectedRev > 0;
      if (deletedRemotely || goneRemotely || (remoteData && remoteRev !== expectedRev)) {
        return {
          status: 'conflict' as const,
          remote: remoteData && !deletedRemotely ? toRemote(id, remoteData) : null,
        };
      }
    }

    const nextRev = remoteData ? remoteRev + 1 : 1;
    tx.set(ref, {
      ...payload,
      rev: nextRev,
      updatedAt: serverTimestamp(),
      updatedBy: getWebAuthor().slice(0, 200),
      deleted: false,
    });
    return { status: 'saved' as const, rev: nextRev };
  });
}

/**
 * Saves a template (full overwrite, so keys removed from nested maps really disappear)
 * with optimistic concurrency on `template.rev`. Throws on permission/network errors.
 */
export async function saveTemplateToDb(
  template: SampleTemplate,
  options: { force?: boolean } = {}
): Promise<VersionedSaveResult<SampleTemplate>> {
  const cleanData = prepareTemplatePayload(template);
  const path = `${TEMPLATES_COLLECTION}/${cleanData.id}`;
  try {
    return await versionedFullWrite<SampleTemplate>(
      TEMPLATES_COLLECTION,
      cleanData.id,
      cleanData,
      currentRev(template),
      !!options.force,
      (id, data) => ({ ...(data as SampleTemplate), id })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/** Generates a new Firestore-safe contract id. */
export function generateContractId(): string {
  return `ctr_${generateRandomDocId(16)}`;
}

/**
 * Serializes the contract exactly as it will be written (minus server/bookkeeping fields).
 * Used both for saving and for "has anything changed since last save?" checks.
 */
export function serializeContractForSave(contract: ContractDocument): string {
  return JSON.stringify(prepareContractPayload(contract));
}

/**
 * Saves the whole contract with optimistic concurrency: `expectedRev` is the rev of the
 * version the editor started from (0 for a contract that was never saved).
 * Throws on permission/network errors.
 */
export async function saveContractToDb(
  contract: ContractDocument,
  expectedRev: number,
  options: { force?: boolean } = {}
): Promise<VersionedSaveResult<ContractDocument>> {
  const cleanData = prepareContractPayload(contract);
  const path = `${CONTRACTS_COLLECTION}/${cleanData.id}`;
  try {
    return await versionedFullWrite<ContractDocument>(
      CONTRACTS_COLLECTION,
      cleanData.id,
      cleanData,
      expectedRev,
      !!options.force,
      (id, data) => ({ ...(data as ContractDocument), id })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getContractFromDb(contractId: string): Promise<ContractDocument | null> {
  if (!VALID_ID_REGEX.test(contractId)) return null;
  const path = `${CONTRACTS_COLLECTION}/${contractId}`;
  try {
    const snap = await getDoc(doc(db, CONTRACTS_COLLECTION, contractId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as ContractDocument), id: snap.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export type TrashableCollection = 'templates' | 'contracts';

/**
 * Moves a template or contract to the trash (soft delete). It can be restored for
 * 30 days; after that it may be purged. Rules forbid physical deletes before that.
 */
export async function softDeleteDocument(collectionName: TrashableCollection, id: string): Promise<void> {
  const path = `${collectionName}/${id}`;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, collectionName, id);
      const snap = await tx.get(ref);
      if (!snap.exists() || snap.data().deleted === true) return;
      const author = getWebAuthor().slice(0, 200);
      tx.update(ref, {
        deleted: true,
        deletedAt: serverTimestamp(),
        deletedBy: author,
        rev: currentRev(snap.data()) + 1,
        updatedAt: serverTimestamp(),
        updatedBy: author,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Restores a soft-deleted template or contract from the trash. */
export async function restoreDocument(collectionName: TrashableCollection, id: string): Promise<void> {
  const path = `${collectionName}/${id}`;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, collectionName, id);
      const snap = await tx.get(ref);
      if (!snap.exists() || snap.data().deleted !== true) return;
      tx.update(ref, {
        deleted: false,
        deletedAt: null,
        deletedBy: deleteField(),
        rev: currentRev(snap.data()) + 1,
        updatedAt: serverTimestamp(),
        updatedBy: getWebAuthor().slice(0, 200),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Real-time list of contracts (including those in the trash), most recently updated first. */
export function subscribeToContracts(
  callback: (contracts: ContractSummary[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, CONTRACTS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ContractSummary[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Partial<ContractDocument>;
        items.push({
          id: docSnap.id,
          title: d.title || 'Без названия',
          number: d.number || '',
          date: d.date || '',
          partyAName: d.partyA?.name || '',
          partyBName: d.partyB?.name || '',
          // Pending local writes have updatedAt === null until the server acks; treat as "now".
          updatedAtMs: d.updatedAt ? toMillis(d.updatedAt) : Date.now(),
          updatedBy: d.updatedBy || '',
          rev: currentRev(d),
          deleted: d.deleted === true,
          deletedAt: d.deletedAt ?? null,
          deletedBy: d.deletedBy ?? null,
        });
      });
      items.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      callback(items);
    },
    (err) => {
      console.error('Contracts subscription error:', err);
      onError?.(err);
    }
  );
}

// =========================================================================
// API Access Allowlist Management (/api_access/{clientUid})
// =========================================================================

export async function getOwnApiAccessRecord(uid: string): Promise<ApiAccessClient | null> {
  if (!VALID_ID_REGEX.test(uid)) return null;
  const path = `${API_ACCESS_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, API_ACCESS_COLLECTION, uid));
    if (!snap.exists()) return null;
    return snap.data() as ApiAccessClient;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToApiAccessClients(
  callback: (clients: ApiAccessClient[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, API_ACCESS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ApiAccessClient[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as ApiAccessClient), uid: docSnap.id });
      });
      callback(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, API_ACCESS_COLLECTION);
      }
    }
  );
}

export async function createApiAccessClient(input: {
  uid: string;
  label: string;
  email?: string;
  role: 'read_write' | 'read_only';
}) {
  const uid = input.uid.trim();
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error('UID должен содержать только латинские буквы, цифры, "_" или "-" (до 128 символов).');
  }
  const currentUserUid = auth.currentUser?.uid;
  if (!currentUserUid) {
    throw new Error('Требуется авторизация владельца.');
  }
  const path = `${API_ACCESS_COLLECTION}/${uid}`;
  const payload: Record<string, any> = {
    uid,
    label: input.label.trim().slice(0, 200),
    role: input.role,
    active: true,
    createdBy: currentUserUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.email && input.email.trim()) {
    payload.email = input.email.trim().slice(0, 254);
  }
  try {
    await setDoc(doc(db, API_ACCESS_COLLECTION, uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateApiAccessClient(
  uid: string,
  updates: { label?: string; email?: string | null; role?: 'read_write' | 'read_only'; active?: boolean }
) {
  const path = `${API_ACCESS_COLLECTION}/${uid}`;
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.label !== undefined) payload.label = updates.label.trim().slice(0, 200);
  if (updates.email !== undefined) payload.email = updates.email ? updates.email.trim().slice(0, 254) : null;
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.active !== undefined) payload.active = updates.active;

  try {
    await updateDoc(doc(db, API_ACCESS_COLLECTION, uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteApiAccessClient(uid: string) {
  const path = `${API_ACCESS_COLLECTION}/${uid}`;
  try {
    await deleteDoc(doc(db, API_ACCESS_COLLECTION, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =========================================================================
// Workspace administrators (/admins/{uid})
// =========================================================================

const ADMINS_COLLECTION = 'admins';

export interface WorkspaceAdmin {
  uid: string;
  label: string;
  email?: string;
  createdBy: string;
  createdAt?: Timestamp | string;
}

/** Returns true if /admins/{uid} exists. Throws on permission/network errors. */
export async function isListedAdmin(uid: string): Promise<boolean> {
  if (!VALID_ID_REGEX.test(uid)) return false;
  const path = `${ADMINS_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, ADMINS_COLLECTION, uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToAdmins(
  callback: (admins: WorkspaceAdmin[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, ADMINS_COLLECTION));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WorkspaceAdmin[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as WorkspaceAdmin), uid: docSnap.id });
      });
      callback(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, ADMINS_COLLECTION);
    }
  );
}

/** Adds a workspace administrator. Only an existing admin may do this (enforced by rules). */
export async function addWorkspaceAdmin(input: { uid: string; label: string; email?: string | null }) {
  const uid = input.uid.trim();
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error('UID должен содержать только латинские буквы, цифры, "_" или "-" (до 128 символов).');
  }
  const currentUserUid = auth.currentUser?.uid;
  if (!currentUserUid) {
    throw new Error('Требуется авторизация администратора.');
  }
  const payload: Record<string, any> = {
    uid,
    label: (input.label.trim() || uid).slice(0, 200),
    createdBy: currentUserUid,
    createdAt: serverTimestamp(),
  };
  if (input.email && input.email.trim()) {
    payload.email = input.email.trim().slice(0, 254);
  }
  const path = `${ADMINS_COLLECTION}/${uid}`;
  try {
    await setDoc(doc(db, ADMINS_COLLECTION, uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Removes an administrator. Rules forbid removing yourself, so one admin always remains. */
export async function removeWorkspaceAdmin(uid: string) {
  if (uid === auth.currentUser?.uid) {
    throw new Error('Нельзя снять права администратора с самого себя.');
  }
  const path = `${ADMINS_COLLECTION}/${uid}`;
  try {
    await deleteDoc(doc(db, ADMINS_COLLECTION, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
