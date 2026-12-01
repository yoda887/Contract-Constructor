// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// In-memory stand-in for Firestore
const saved: any[] = [];
const store: Record<string, any> = {};
let failNextContractSave = false;
let clausesCb: (items: any[]) => void = () => {};
let templatesCb: (items: any[]) => void = () => {};
let foldersCb: (items: any[]) => void = () => {};

vi.mock('../services/firebaseService', () => ({
  SUPPORTED_SCHEMA_VERSION: 2,
  seedFirestoreIfEmpty: vi.fn(),
  getMetaSchema: vi.fn(() => Promise.resolve(null)),
  subscribeToClauses: (cb: any) => { clausesCb = cb; return () => {}; },
  subscribeToTemplates: (cb: any) => { templatesCb = cb; return () => {}; },
  subscribeToFolders: (cb: any) => { foldersCb = cb; return () => {}; },
  subscribeToContracts: () => () => {},
  sortByOrderAndName: (items: any[]) => items,
  generateContractId: () => 'ctr_' + Math.random().toString(36).slice(2, 10),
  serializeContractForSave: (c: any) => JSON.stringify(c),
  saveContractToDb: vi.fn(async (c: any) => {
    if (failNextContractSave) {
      failNextContractSave = false;
      throw new Error(JSON.stringify({ error: 'Missing or insufficient permissions.' }));
    }
    saved.push(JSON.parse(JSON.stringify(c)));
    store[c.id] = c;
  }),
  getContractFromDb: vi.fn(async (id: string) => store[id] || null),
  deleteContractFromDb: vi.fn(async (id: string) => { delete store[id]; }),
  saveTemplateToDb: vi.fn(async () => {
    throw new Error(JSON.stringify({ error: 'Missing or insufficient permissions.' }));
  }),
  deleteTemplateFromDb: vi.fn(),
}));
vi.mock('../services/auditService', () => ({ runDocumentAudit: vi.fn() }));

import { useContractManager } from './useContractManager';

const LAST_ID_KEY = 'contract-constructor:lastContractId';
const clause = { id: 'c1', name: 'Предмет', titleRu: 'Предмет', contentRu: 'Текст', titleEn: '', contentEn: '', category: '', tags: [], variables: [] };
const tpl = { id: 't1', name: 'Поставка', description: '', category: 'x', partyARole: 'Поставщик', partyBRole: 'Покупатель', clauseIds: ['c1'], questionnaire: [] };
const tpl2 = { ...tpl, id: 't2', name: 'Услуги' };

async function advance(ms = 0) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

function loadLibrary(templates: any[] = [tpl, tpl2]) {
  act(() => { clausesCb([clause]); templatesCb(templates); foldersCb([]); });
}

describe('useContractManager: contract autosave', () => {
  beforeEach(() => {
    saved.length = 0;
    for (const k of Object.keys(store)) delete store[k];
    failNextContractSave = false;
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not save an untouched contract, saves edits after the debounce', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await advance(2000);
    expect(saved).toHaveLength(0);
    expect(result.current.saveStatus).toBe('pristine');

    act(() => result.current.handleVariableChange('Сторона А', 'ООО Ромашка'));
    await advance(500);
    expect(saved).toHaveLength(0);
    expect(result.current.saveStatus).toBe('dirty');

    await advance(1500);
    expect(saved).toHaveLength(1);
    expect(saved[0].partyA.name).toBe('ООО Ромашка');
    expect(saved[0].templateId).toBe('t1');
    expect(result.current.saveStatus).toBe('saved');
    expect(localStorage.getItem(LAST_ID_KEY)).toBe(saved[0].id);
  });

  it('applying another template starts a new contract instead of overwriting', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await advance(100);
    act(() => result.current.handleVariableChange('Сторона А', 'ООО Ромашка'));
    await advance(2000);
    const firstId = saved[0].id;

    act(() => result.current.handleApplyTemplate(tpl2 as any));
    await advance(3000);
    expect(saved).toHaveLength(1);
    expect(result.current.document.id).not.toBe(firstId);

    await act(async () => { await result.current.handleOpenContract(firstId); });
    await advance(3000);
    expect(result.current.document.partyA.name).toBe('ООО Ромашка');
    expect(saved).toHaveLength(1); // opening is not a save
  });

  it('restores the last contract on startup instead of applying the default template', async () => {
    store['ctr_old'] = {
      id: 'ctr_old', title: 'Старый', clauses: [], partyA: { name: 'ООО Альфа' }, partyB: {},
      customVariables: {}, questionnaire: [], qaAnswers: { q: 1 }, templateId: 't2',
    };
    localStorage.setItem(LAST_ID_KEY, 'ctr_old');

    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await advance(3000);
    expect(result.current.document.id).toBe('ctr_old');
    expect(result.current.document.partyA.name).toBe('ООО Альфа');
    expect(result.current.document.partyA.shortName).toBe('Сторона А'); // defaults filled in
    expect(result.current.qaAnswers).toEqual({ q: 1 });
    expect(saved).toHaveLength(0);
  });

  it('never writes for a read-only user', async () => {
    const { result } = renderHook(() => useContractManager(true, false));
    await advance();
    loadLibrary([tpl]);
    await advance(100);
    act(() => result.current.handleVariableChange('Сторона А', 'X'));
    await advance(3000);
    expect(saved).toHaveLength(0);
    expect(result.current.saveStatus).toBe('readonly');
  });

  it('reports a failed save and succeeds on retry', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await advance(100);
    failNextContractSave = true;
    act(() => result.current.handleVariableChange('Сторона А', 'X'));
    await advance(2000);
    expect(result.current.saveStatus).toBe('error');
    expect(result.current.saveError).toContain('insufficient permissions');

    act(() => result.current.handleRetrySave());
    await advance();
    expect(result.current.saveStatus).toBe('saved');
    expect(saved).toHaveLength(1);
  });
});

describe('useContractManager: templates', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows an error instead of a false success when saving a template fails', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    await act(async () => { await result.current.handleSaveTemplate(tpl as any); });
    expect(result.current.toastMessage).toMatch(/Не удалось сохранить шаблон.*insufficient permissions/);
    expect(result.current.templates).toHaveLength(0);
  });
});
