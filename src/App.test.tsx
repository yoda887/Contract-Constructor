// @vitest-environment jsdom
// User paths through the redesigned screens: dashboard → editor → questionnaire → preview → success.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup, within } from '@testing-library/react';

const h = vi.hoisted(() => ({
  cb: {} as Record<string, (items: any[]) => void>,
  role: 'read_write',
  templateSaves: [] as any[],
  contractSaves: [] as any[],
  contracts: {} as Record<string, any>,
  saveContract: null as null | (() => Promise<any>),
  nextId: 0,
}));

vi.mock('./contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { email: 'user@example.com' }, isAuthReady: true, isOwnerAdmin: false,
    isAuthorized: true, accessRole: h.role, logout: () => {},
  }),
}));

vi.mock('./services/firebaseService', () => {
  const subscribe = (name: string) => (cb: any) => { h.cb[name] = cb; return () => {}; };
  return {
    SUPPORTED_SCHEMA_VERSION: 2,
    seedFirestoreIfEmpty: vi.fn(),
    getMetaSchema: async () => null,
    subscribeToClauses: subscribe('clauses'),
    subscribeToTemplates: subscribe('templates'),
    subscribeToFolders: subscribe('folders'),
    subscribeToContracts: subscribe('contracts'),
    sortByOrderAndName: (items: any[]) => items,
    toMillis: (ts: any) => ts?.toMillis?.() ?? null,
    generateContractId: () => `ctr_${++h.nextId}`,
    serializeContractForSave: (c: any) => JSON.stringify(c),
    saveContractToDb: async (c: any) => {
      h.contractSaves.push(JSON.parse(JSON.stringify(c)));
      return h.saveContract ? h.saveContract() : { status: 'saved', rev: h.contractSaves.length };
    },
    // Like the real service: anything that is not a valid id is "not found"
    getContractFromDb: async (id: any) => (typeof id === 'string' ? h.contracts[id] ?? null : null),
    saveTemplateToDb: async (t: any) => { h.templateSaves.push(t); return { status: 'saved', rev: 2 }; },
    softDeleteDocument: vi.fn(),
    restoreDocument: vi.fn(),
  };
});

import App from './App';

const clause = (id: string, title: string, extra: object = {}) => ({
  id, name: title, titleRu: title, contentRu: `Текст [Цена]`, titleEn: '', contentEn: '',
  category: '', tags: [], variables: [], ...extra,
});
const clauses = [
  clause('c1', 'Предмет'),
  clause('c2', 'Скрытый', { enabledCondition: '[ЭДО] = "да"' }),
  clause('c3', 'Расчеты'),
];
const template = {
  id: 't1', name: 'Поставка', description: '', category: 'Торговля', partyARole: 'Поставщик', partyBRole: 'Покупатель',
  clauseIds: clauses.map((c) => c.id), clauses, questionnaire: [],
  updatedAt: { toMillis: () => new Date(2026, 4, 16, 12).getTime() },
};
const storedContract = {
  id: 'saved1', title: 'Договор с Ромашкой', clauses: [clauses[0]], questionnaire: [], customVariables: {}, rev: 3,
};
const summary = {
  id: 'saved1', title: 'Договор с Ромашкой', number: '', date: '', partyAName: '', partyBName: '', clauseCount: 7,
  updatedAtMs: new Date(2026, 10, 25, 12).getTime(), updatedBy: '', rev: 3, deleted: false,
};

const advance = (ms = 10) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await advance(); };
const row = (title: string) => screen.getByText(title).closest('tr')!;
const headerTitle = () => document.querySelector('header h1')?.textContent;

async function start() {
  render(<App />);
  await advance();
  act(() => {
    h.cb.clauses(clauses); h.cb.folders([]); h.cb.templates([template]); h.cb.contracts([summary]);
  });
  await advance();
}

async function goToPreview(price?: string) {
  await click(screen.getByText('Анкетирование'));
  if (price) {
    await click(screen.getByText('Поля и переменные'));
    fireEvent.change(screen.getAllByPlaceholderText('Введите значение...')[0], { target: { value: price } });
    await advance();
  }
  await click(screen.getByText('Проверка и создание'));
}

describe('App: redesigned screens', () => {
  beforeEach(() => {
    h.role = 'read_write';
    h.templateSaves.length = 0;
    h.contractSaves.length = 0;
    h.saveContract = null;
    h.contracts = { saved1: storedContract };
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('opens a saved contract from the dashboard', async () => {
    await start();
    await click(row('Договор с Ромашкой'));
    expect(headerTitle()).toBe('Договор с Ромашкой');
  });

  it('stays on the dashboard when the contract cannot be opened', async () => {
    h.contracts = {};
    await start();
    await click(row('Договор с Ромашкой'));
    expect(screen.getByText(/Договор не найден/)).toBeTruthy();
    expect(row('Договор с Ромашкой')).toBeTruthy();
  });

  it('shows clause counts and dates in the dashboard table', async () => {
    await start();
    expect(row('Договор с Ромашкой').textContent).toContain('7 п.');
    expect(row('Договор с Ромашкой').textContent).toContain('25.11.2026');
    expect(row('Поставка').textContent).toContain('16.05.2026');
  });

  it('"Создать договор" saves the contract and never touches the template', async () => {
    await start();
    await goToPreview('100 грн');
    await click(screen.getByText('Создать договор'));
    expect(screen.getByText('Договор успешно создан')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
    expect(h.contractSaves[0].customVariables['Цена']).toBe('100 грн');
    await advance(5000);
    expect(h.contractSaves).toHaveLength(1);
    expect(h.templateSaves).toHaveLength(0);
  });

  it('"Создать договор" also saves a contract that was not edited', async () => {
    await start();
    await goToPreview();
    await click(screen.getByText('Создать договор'));
    expect(screen.getByText('Договор успешно создан')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
  });

  it('does not report success when the contract was not saved', async () => {
    h.saveContract = async () => { throw new Error('offline'); };
    await start();
    await goToPreview();
    await click(screen.getByText('Создать договор'));
    expect(screen.queryByText('Договор успешно создан')).toBeNull();
    expect(screen.getByText('Не удалось сохранить договор')).toBeTruthy();
  });

  it('"Создать договор" waits for an autosave that is already running', async () => {
    let finish: (v: any) => void = () => {};
    h.saveContract = () => new Promise((resolve) => { finish = resolve; });
    await start();
    await goToPreview('100 грн');
    await advance(2000); // autosave started
    expect(h.contractSaves).toHaveLength(1);
    await click(screen.getByText('Создать договор'));
    expect(screen.queryByText('Договор успешно создан')).toBeNull();
    finish({ status: 'saved', rev: 1 });
    await advance();
    expect(screen.getByText('Договор успешно создан')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
  });

  it('does not let a read-only user create a contract', async () => {
    h.role = 'read_only';
    await start();
    await goToPreview();
    expect((screen.getByText('Создать договор') as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers "Сохранить в шаблон" only for a contract that has its template', async () => {
    await start();
    await click(row('Договор с Ромашкой')); // stored without templateId
    expect(screen.queryByText('Сохранить в шаблон')).toBeNull();
    cleanup();
    localStorage.clear();
    await start();
    await click(screen.getByText('Библиотека клауз'));
    expect(screen.getByText('Сохранить в шаблон')).toBeTruthy();
  });

  it('RU/EN switches the contract to two languages', async () => {
    await start();
    await click(screen.getByText('Библиотека клауз'));
    await click(screen.getByLabelText('RU/EN'));
    expect(screen.getAllByText(/English translation pending/).length).toBeGreaterThan(0);
    await advance(2000);
    expect(h.contractSaves[0].bilingual).toBe(true);
  });

  it('preview outline lists the same clauses as the paper', async () => {
    await start();
    await goToPreview();
    const outline = screen.getByText('Структура документа').closest('aside')!;
    expect(within(outline).queryByText(/Скрытый/)).toBeNull();
    expect(outline.textContent).toContain('2.Расчеты');
    expect(document.querySelector('.paper-formal')!.textContent).toContain('2. Расчеты');
  });

  it('runs the audit from the header menu', async () => {
    await start();
    await click(screen.getByText('Библиотека клауз'));
    await click(screen.getByLabelText('Дополнительные действия'));
    await click(screen.getByText('Аудит договора'));
    expect(screen.getByText('Результаты юридического аудита')).toBeTruthy();
  });
});
