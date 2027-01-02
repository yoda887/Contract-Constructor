// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// In-memory stand-in for Firestore (with rev-based optimistic concurrency like the real service)
const saved: any[] = [];
const store: Record<string, any> = {};
const templateStore: Record<string, any> = {};
const softDeleted: string[] = [];
let failNextContractSave = false;
let failTemplateSaves = false;
let nextClauseUpdateResult: any = null;

function versionedSave(target: Record<string, any>, item: any, expectedRev: number, force?: boolean) {
  const remote = target[item.id];
  const remoteRev = remote?.rev ?? 0;
  if (!force && (remote?.deleted || (!remote && expectedRev > 0) || (remote && remoteRev !== expectedRev))) {
    return { status: 'conflict' as const, remote: remote && !remote.deleted ? { ...remote } : null };
  }
  const rev = remote ? remoteRev + 1 : 1;
  target[item.id] = { ...JSON.parse(JSON.stringify(item)), rev, deleted: false };
  return { status: 'saved' as const, rev };
}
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
  saveContractToDb: vi.fn(async (c: any, expectedRev: number, opts?: { force?: boolean }) => {
    if (failNextContractSave) {
      failNextContractSave = false;
      throw new Error(JSON.stringify({ error: 'Missing or insufficient permissions.' }));
    }
    const result = versionedSave(store, c, expectedRev, opts?.force);
    if (result.status === 'saved') saved.push({ ...JSON.parse(JSON.stringify(c)), expectedRev, rev: result.rev });
    return result;
  }),
  getContractFromDb: vi.fn(async (id: string) => (store[id] ? { ...store[id] } : null)),
  softDeleteDocument: vi.fn(async (col: string, id: string) => {
    softDeleted.push(`${col}/${id}`);
    const target = col === 'contracts' ? store : templateStore;
    if (target[id]) target[id] = { ...target[id], deleted: true, rev: (target[id].rev ?? 0) + 1 };
  }),
  restoreDocument: vi.fn(async () => {}),
  saveTemplateToDb: vi.fn(async (t: any, opts?: { force?: boolean }) => {
    if (failTemplateSaves) throw new Error(JSON.stringify({ error: 'Missing or insufficient permissions.' }));
    return versionedSave(templateStore, t, t.rev ?? 0, opts?.force);
  }),
  updateClauseTransactional: vi.fn(async (_orig: any, updated: any) =>
    nextClauseUpdateResult ?? { status: 'saved', clause: { ...updated, rev: (updated.rev ?? 1) + 1 } }
  ),
  createClauseInDb: vi.fn(async (c: any) => ({ ...c, id: 'newclause', rev: 1 })),
  softDeleteClause: vi.fn(async () => {}),
}));
vi.mock('../services/auditService', () => ({ runDocumentAudit: vi.fn() }));

import { generateFullText } from '../services/documentTextService';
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

type Hook = { current: ReturnType<typeof useContractManager> };

/** Opens a new contract from a template, as the questionnaire does. */
async function startContract(result: Hook, template: any = tpl) {
  await act(async () => { await result.current.handleApplyTemplate(template); });
  await advance(100);
}

describe('useContractManager: contract autosave', () => {
  beforeEach(() => {
    saved.length = 0;
    for (const k of Object.keys(store)) delete store[k];
    for (const k of Object.keys(templateStore)) delete templateStore[k];
    softDeleted.length = 0;
    failNextContractSave = false;
    failTemplateSaves = false;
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
    // No template is put in by itself
    expect(result.current.hasOpenContract).toBe(false);
    expect(result.current.document.clauses).toEqual([]);

    await startContract(result);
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
    await startContract(result);
    act(() => result.current.handleVariableChange('Сторона А', 'ООО Ромашка'));
    await advance(2000);
    const firstId = saved[0].id;

    await act(async () => { await result.current.handleApplyTemplate(tpl2 as any); });
    await advance(3000);
    expect(saved).toHaveLength(1);
    expect(result.current.document.id).not.toBe(firstId);

    await act(async () => { await result.current.handleOpenContract(firstId); });
    await advance(3000);
    expect(result.current.document.partyA.name).toBe('ООО Ромашка');
    expect(saved).toHaveLength(1); // opening is not a save
  });

  it('a preset answer of a template is in the text of the new contract at once', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await startContract(result);
    const works = { id: 'works', label: 'Які роботи?', type: 'text', value: 'Монтаж', affectsVariable: 'Вид робіт' };
    await act(async () => {
      await result.current.handleApplyTemplate({
        ...tpl2, questionnaire: [works], clauseIds: [],
        clauses: [{ id: 'w', name: 'Роботи', titleRu: 'Роботи', contentRu: 'Виконати: [Вид робіт].', contentEn: '' }],
      } as any);
    });
    expect(result.current.qaAnswers).toEqual({ works: 'Монтаж' });
    expect(generateFullText(result.current.document)).toContain('Виконати: Монтаж.');

    // changing the text still changes the answer
    act(() => result.current.handleVariableChange('Вид робіт', 'Фарбування'));
    expect(result.current.qaAnswers).toEqual({ works: 'Фарбування' });
  });

  it('restores the last contract on startup', async () => {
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
    await startContract(result);
    act(() => result.current.handleVariableChange('Сторона А', 'X'));
    await advance(3000);
    expect(saved).toHaveLength(0);
    expect(result.current.saveStatus).toBe('readonly');
  });

  it('reports a failed save and succeeds on retry', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await startContract(result);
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

/** Renders the hook with the library loaded and one saved edit; returns the hook result. */
async function renderWithSavedContract() {
  const hook = renderHook(() => useContractManager(true, true));
  await advance();
  loadLibrary();
  await startContract(hook.result);
  act(() => hook.result.current.handleVariableChange('Сторона А', 'ООО Ромашка'));
  await advance(2000);
  return hook;
}

describe('useContractManager: contract versions and conflicts', () => {
  beforeEach(() => {
    saved.length = 0;
    for (const k of Object.keys(store)) delete store[k];
    for (const k of Object.keys(templateStore)) delete templateStore[k];
    softDeleted.length = 0;
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the rev it was based on with every save', async () => {
    const { result } = await renderWithSavedContract();
    expect(saved[0].expectedRev).toBe(0);
    act(() => result.current.handleVariableChange('Сторона Б', 'ООО Лютик'));
    await advance(2000);
    expect(saved).toHaveLength(2);
    expect(saved[1].expectedRev).toBe(1);
    expect(store[saved[0].id].rev).toBe(2);
  });

  it('pauses autosave on conflict and can load the other version', async () => {
    const { result } = await renderWithSavedContract();
    const id = saved[0].id;
    // Another user saves a newer version
    store[id] = { ...store[id], rev: 5, partyA: { name: 'ООО Чужая правка' }, updatedBy: 'web:colleague@example.com' };

    act(() => result.current.handleVariableChange('Сторона Б', 'Моя правка'));
    await advance(2000);
    expect(result.current.saveStatus).toBe('conflict');
    expect(result.current.contractConflict?.remote?.partyA.name).toBe('ООО Чужая правка');

    // Further edits are not saved while the conflict is open
    act(() => result.current.handleVariableChange('Сторона Б', 'Ещё правка'));
    await advance(3000);
    expect(saved).toHaveLength(1);

    act(() => result.current.handleContractConflictTakeRemote());
    await advance(2000);
    expect(result.current.contractConflict).toBeNull();
    expect(result.current.document.partyA.name).toBe('ООО Чужая правка');
    expect(result.current.saveStatus).toBe('saved');

    // Editing again continues from rev 5
    act(() => result.current.handleVariableChange('Сторона Б', 'После'));
    await advance(2000);
    expect(saved.at(-1).expectedRev).toBe(5);
  });

  it('can overwrite the other version with mine', async () => {
    const { result } = await renderWithSavedContract();
    const id = saved[0].id;
    store[id] = { ...store[id], rev: 3 };
    act(() => result.current.handleVariableChange('Сторона Б', 'Моя правка'));
    await advance(2000);
    expect(result.current.saveStatus).toBe('conflict');

    await act(async () => { await result.current.handleContractConflictOverwrite(); });
    expect(result.current.saveStatus).toBe('saved');
    expect(store[id].partyB.name).toBe('Моя правка');
    expect(store[id].rev).toBe(4);
  });

  it('can save my version as a copy', async () => {
    const { result } = await renderWithSavedContract();
    const id = saved[0].id;
    store[id] = { ...store[id], rev: 3, title: 'Их версия' };
    act(() => result.current.handleVariableChange('Сторона Б', 'Моя правка'));
    await advance(2000);

    act(() => result.current.handleContractConflictSaveCopy());
    await advance(2000);
    const copyId = result.current.document.id;
    expect(copyId).not.toBe(id);
    expect(store[copyId].partyB.name).toBe('Моя правка');
    expect(store[copyId].title).toMatch(/\(копія\)$/);
    expect(store[id].title).toBe('Их версия'); // theirs untouched
  });

  it('treats a contract deleted by someone else as a conflict', async () => {
    const { result } = await renderWithSavedContract();
    const id = saved[0].id;
    store[id] = { ...store[id], deleted: true, rev: 2 };
    act(() => result.current.handleVariableChange('Сторона Б', 'Моя правка'));
    await advance(2000);
    expect(result.current.saveStatus).toBe('conflict');
    expect(result.current.contractConflict?.remote).toBeNull();
  });

  it('moves a deleted contract to the trash instead of deleting it', async () => {
    const { result } = await renderWithSavedContract();
    const id = saved[0].id;
    await act(async () => { await result.current.handleDeleteContract(id); });
    expect(softDeleted).toEqual([`contracts/${id}`]);
    expect(store[id]).toBeDefined();
    expect(result.current.hasOpenContract).toBe(false);
    expect(result.current.document.clauses).toEqual([]); // nothing takes its place
    await advance(3000);
    expect(saved).toHaveLength(1);
  });

  it('does not reopen a trashed contract on startup', async () => {
    store['ctr_old'] = { id: 'ctr_old', title: 'Старый', clauses: [], partyA: {}, partyB: {}, deleted: true, rev: 2 };
    localStorage.setItem(LAST_ID_KEY, 'ctr_old');
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await advance(1000);
    expect(result.current.document.id).not.toBe('ctr_old');
  });
});

describe('useContractManager: templates', () => {
  beforeEach(() => {
    for (const k of Object.keys(templateStore)) delete templateStore[k];
    softDeleted.length = 0;
    failTemplateSaves = false;
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows an error instead of a false success when saving a template fails', async () => {
    failTemplateSaves = true;
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    await act(async () => { await result.current.handleSaveTemplate(tpl as any); });
    expect(result.current.toastMessage).toMatch(/Не вдалося зберегти шаблон.*insufficient permissions/);
    expect(result.current.templates).toHaveLength(0);
  });

  it('stores the new rev after saving and reports conflicts', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    await act(async () => { await result.current.handleSaveTemplate(tpl as any); });
    expect(result.current.templates[0].rev).toBe(1);

    // Someone else saves the template in the meantime
    templateStore['t1'] = { ...templateStore['t1'], rev: 4 };
    await act(async () => {
      await result.current.handleSaveTemplate({ ...result.current.templates[0], name: 'Моё имя' } as any);
    });
    expect(result.current.toastMessage).toMatch(/змінив інший користувач/);
    expect(templateStore['t1'].rev).toBe(4);
  });

  it('moves a deleted template to the trash and keeps the open contract intact', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    loadLibrary();
    await startContract(result);
    act(() => result.current.handleVariableChange('Сторона А', 'ООО Ромашка'));
    const clausesBefore = result.current.document.clauses.length;
    expect(clausesBefore).toBeGreaterThan(0);

    await act(async () => { await result.current.handleDeleteTemplate('t1'); });
    expect(softDeleted).toContain('templates/t1');
    expect(result.current.templates.map((t) => t.id)).not.toContain('t1');
    expect(result.current.deletedTemplates.map((t) => t.id)).toContain('t1');
    expect(result.current.document.clauses).toHaveLength(clausesBefore);
    expect(result.current.document.partyA.name).toBe('ООО Ромашка');
  });
});

describe('useContractManager: clause library', () => {
  const libClause = { ...clause, rev: 3, contentRu: 'Старый текст' };

  beforeEach(() => {
    nextClauseUpdateResult = null;
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function renderWithLibrary() {
    const hook = renderHook(() => useContractManager(true, true));
    await advance();
    act(() => { clausesCb([libClause]); templatesCb([tpl]); foldersCb([]); });
    await advance(100);
    act(() => hook.result.current.templateEditor.open(hook.result.current.templates[0]));
    return hook;
  }

  it('updates linked clauses in the open template when a library clause is saved', async () => {
    const { result } = await renderWithLibrary();
    expect(result.current.templateEditor.document.clauses[0].contentRu).toBe('Старый текст');

    let ok = false;
    await act(async () => {
      ok = await result.current.handleSaveClauseToLibrary({ ...libClause, contentRu: 'Новый текст' } as any, libClause as any);
    });
    expect(ok).toBe(true);
    expect(result.current.templateEditor.document.clauses[0].contentRu).toBe('Новый текст');
    expect(result.current.templateEditor.status).toBe('saved');
    expect(result.current.clauses[0].contentRu).toBe('Новый текст');
  });

  it('opens the conflict dialog when the clause was changed by someone else', async () => {
    const { result } = await renderWithLibrary();
    const remote = { ...libClause, rev: 9, contentRu: 'Чужой текст' };
    nextClauseUpdateResult = {
      status: 'conflict',
      conflict: { localClause: { ...libClause, contentRu: 'Мой текст' }, remoteClause: remote, remoteUpdatedBy: 'web:colleague@example.com' },
    };
    let ok = true;
    await act(async () => {
      ok = await result.current.handleSaveClauseToLibrary({ ...libClause, contentRu: 'Мой текст' } as any, libClause as any);
    });
    expect(ok).toBe(false);
    expect(result.current.activeConflict?.remoteClause.rev).toBe(9);

    act(() => result.current.handleResolveConflictTakeRemote());
    expect(result.current.activeConflict).toBeNull();
    expect(result.current.clauseToEdit?.contentRu).toBe('Чужой текст');
  });

  it('a clause moved to the trash stays in the templates that have it', async () => {
    const { result } = await renderWithLibrary();
    await act(async () => { await result.current.handleDeleteClauseFromLibrary('c1'); });
    expect(result.current.templateEditor.document.clauses).toHaveLength(1);
    expect(result.current.toastMessage).toMatch(/переміщено в кошик/);
  });
});

describe('useContractManager: editing contract-bound variables in the text', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('updates party requisites and keeps the value in the contract variables', async () => {
    const { result } = renderHook(() => useContractManager(true, true));
    await advance();
    act(() => result.current.handleVariableChange('[Адрес стороны А]', 'г. Киев, ул. Новая, 1'));
    act(() => result.current.handleVariableChange('Сторона 2', 'ТОВ Бета'));
    act(() => result.current.handleVariableChange('Номер договора', '15'));
    expect(result.current.document.partyA.address).toBe('г. Киев, ул. Новая, 1');
    expect(result.current.document.partyB.name).toBe('ТОВ Бета');
    expect(result.current.document.number).toBe('15');
    expect(result.current.document.customVariables['Адрес стороны А']).toBe('г. Киев, ул. Новая, 1');
  });
});

describe('useContractManager: the constructor and the questionnaire are separate', () => {
  const own = { id: 'own', name: 'Ціна', titleRu: 'Ціна', contentRu: 'Ціна: [Ціна].', isAdHoc: true };
  const last = { id: 'last', name: 'Строк', titleRu: 'Строк', contentRu: 'До [Строк].', isAdHoc: true };
  const price = { id: 'q-price', label: 'Ціна?', type: 'text', value: '', affectsVariable: 'Ціна' };
  const withPrice = { id: 'q-own', label: 'З ціною?', type: 'boolean', affectsClauseId: 'own' };
  const full = { ...tpl, rev: 1, clauseIds: ['own', 'last'], clauses: [own, last], questionnaire: [price, withPrice] };

  beforeEach(() => {
    saved.length = 0;
    for (const k of Object.keys(store)) delete store[k];
    for (const k of Object.keys(templateStore)) delete templateStore[k];
    nextClauseUpdateResult = null;
    failTemplateSaves = false;
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function renderEditor() {
    const hook = renderHook(() => useContractManager(true, true));
    await advance();
    templateStore['t1'] = { ...full };
    loadLibrary([full, tpl2]);
    await advance(100);
    act(() => hook.result.current.templateEditor.open(hook.result.current.templates[0]));
    return hook;
  }
  const edit = (result: Hook, contentRu: string) =>
    act(() => result.current.templateEditor.handleSaveClauseToDocument({ ...own, contentRu } as any));

  it('a new template is empty', async () => {
    const { result } = await renderEditor();
    act(() => result.current.templateEditor.openNew());
    expect(result.current.templateEditor.document.clauses).toEqual([]);
    expect(result.current.templateEditor.document.questionnaire).toEqual([]);
    expect(result.current.templateEditor.status).toBe('new');
    expect(result.current.templateEditor.hasUnsavedWork).toBe(false); // nothing to lose yet
  });

  it('contracts are made from the saved version of a template', async () => {
    const { result } = await renderEditor();
    expect(result.current.templateEditor.status).toBe('saved');
    edit(result, 'Нова ціна: [Ціна].');
    expect(result.current.templateEditor.status).toBe('dirty');
    await startContract(result, result.current.templates[0]);
    expect(generateFullText(result.current.document)).not.toContain('Нова ціна');

    await act(async () => { await result.current.templateEditor.save(); });
    expect(result.current.templateEditor.status).toBe('saved');
    expect(templateStore['t1'].rev).toBe(2);
    await startContract(result, result.current.templates[0]);
    expect(generateFullText(result.current.document)).toContain('Нова ціна');
  });

  it('answers of the trial do not get into the template and survive its editing', async () => {
    const { result } = await renderEditor();
    const editor = () => result.current.templateEditor;
    act(() => editor().trial.refresh());
    act(() => editor().trial.handleQaAnswerChange('q-price', '100 грн'));
    expect(generateFullText(editor().trial.document)).toContain('Ціна: 100 грн.');
    expect(editor().status).toBe('saved');
    expect(editor().document.customVariables).toEqual({});

    edit(result, 'Нова ціна: [Ціна].');
    act(() => editor().trial.refresh());
    expect(generateFullText(editor().trial.document)).toContain('Нова ціна: 100 грн.');
    act(() => editor().trial.clear());
    expect(editor().trial.qaAnswers['q-price']).toBeUndefined();
  });

  it('a switch question turns a clause of the template off and back on in its place', async () => {
    const { result } = await renderEditor();
    await startContract(result, result.current.templates[0]);
    expect(result.current.qaAnswers['q-own']).toBe(true); // the clause is in the text
    act(() => result.current.handleQaAnswerChange('q-own', false));
    expect(result.current.document.clauses.map((c) => c.id)).toEqual(['last']);
    act(() => result.current.handleQaAnswerChange('q-own', true));
    expect(result.current.document.clauses.map((c) => c.id)).toEqual(['own', 'last']);
  });

  it('settings of the template reach its contracts', async () => {
    const { result } = await renderEditor();
    act(() => result.current.templateEditor.setDocument((prev) => ({
      ...prev, city: 'м. Львів', bilingual: true, title: 'ОСОБЛИВИЙ ДОГОВІР', partyA: { ...prev.partyA, name: 'ТОВ «Наше»' },
    })));
    await act(async () => { await result.current.templateEditor.save(); });
    await startContract(result, result.current.templates[0]);
    expect(result.current.document).toMatchObject({ city: 'м. Львів', bilingual: true, partyA: { name: 'ТОВ «Наше»', role: 'Поставщик' } });
    expect(result.current.document.title).toMatch(/^ОСОБЛИВИЙ ДОГОВІР № /);
  });

  it('asks what to do when somebody else changed the template, and can save a copy', async () => {
    const { result } = await renderEditor();
    edit(result, 'Моя ціна');
    templateStore['t1'] = { ...templateStore['t1'], rev: 5, name: 'Їхня версія' };
    await act(async () => { expect(await result.current.templateEditor.save()).toBe(false); });
    expect(result.current.templateEditor.conflict?.remote?.name).toBe('Їхня версія');

    await act(async () => { result.current.templateEditor.conflictActions.saveCopy(); });
    const copyId = result.current.templateEditor.template!.id;
    expect(copyId).not.toBe('t1');
    expect(templateStore[copyId].clauses[0].contentRu).toBe('Моя ціна');
    expect(templateStore['t1'].name).toBe('Їхня версія');
    expect(result.current.templateEditor.status).toBe('saved');
  });

  it('saving a library clause does not clash with unsaved changes of the open template', async () => {
    const linked = { ...full, clauses: [{ ...clause, libraryClauseId: 'c1' }, own] };
    const { result } = await renderEditor();
    templateStore['t1'] = { ...linked };
    loadLibrary([linked]);
    act(() => result.current.templateEditor.open(result.current.templates[0]));
    edit(result, 'Моя ціна');
    await act(async () => {
      await result.current.handleSaveClauseToLibrary({ ...clause, contentRu: 'З бібліотеки' } as any, clause as any);
    });
    expect(templateStore['t1'].rev).toBe(2);
    await act(async () => { expect(await result.current.templateEditor.save()).toBe(true); });
    expect(templateStore['t1'].clauses.map((c: any) => c.contentRu)).toEqual(['З бібліотеки', 'Моя ціна']);
  });
});
