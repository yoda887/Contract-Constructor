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
    user: { email: 'user@example.com' }, isAuthReady: true, isOwnerAdmin: h.role === 'owner',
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

const section = (name: string) => click(within(screen.getByRole('navigation', { name: 'Розділи' })).getByText(name));
const tab = (name: string) => click(within(screen.getByRole('navigation', { name: 'Режими роботи' })).getByText(name));

/** Opens a new contract made from the template. */
async function openFromTemplate() {
  await section('Шаблони');
  await click(row('Поставка'));
}

async function goToPreview(price?: string) {
  await openFromTemplate();
  await tab('Анкета');
  if (price) {
    await click(screen.getByText('Поля і змінні'));
    fireEvent.change(screen.getAllByPlaceholderText('Введіть значення...')[0], { target: { value: price } });
    await advance();
  }
  await click(screen.getByText('Перевірка і створення'));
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
    expect(screen.getByText(/Договір не знайдено/)).toBeTruthy();
    expect(row('Договор с Ромашкой')).toBeTruthy();
  });

  it('shows clause counts and dates in the dashboard table', async () => {
    await start();
    expect(row('Договор с Ромашкой').textContent).toContain('7 п.');
    expect(row('Договор с Ромашкой').textContent).toContain('25.11.2026');
    await section('Шаблони');
    expect(row('Поставка').textContent).toContain('3 п.');
    expect(row('Поставка').textContent).toContain('16.05.2026');
  });

  it('"Створити договір" saves the contract and never touches the template', async () => {
    await start();
    await goToPreview('100 грн');
    await click(screen.getByText('Створити договір'));
    expect(screen.getByText('Договір успішно створено')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
    expect(h.contractSaves[0].customVariables['Цена']).toBe('100 грн');
    await advance(5000);
    expect(h.contractSaves).toHaveLength(1);
    expect(h.templateSaves).toHaveLength(0);
  });

  it('"Створити договір" also saves a contract that was not edited', async () => {
    await start();
    await goToPreview();
    await click(screen.getByText('Створити договір'));
    expect(screen.getByText('Договір успішно створено')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
  });

  it('does not report success when the contract was not saved', async () => {
    h.saveContract = async () => { throw new Error('offline'); };
    await start();
    await goToPreview();
    await click(screen.getByText('Створити договір'));
    expect(screen.queryByText('Договір успішно створено')).toBeNull();
    expect(screen.getByText('Не вдалося зберегти договір')).toBeTruthy();
  });

  it('"Створити договір" waits for an autosave that is already running', async () => {
    let finish: (v: any) => void = () => {};
    h.saveContract = () => new Promise((resolve) => { finish = resolve; });
    await start();
    await goToPreview('100 грн');
    await advance(2000); // autosave started
    expect(h.contractSaves).toHaveLength(1);
    await click(screen.getByText('Створити договір'));
    expect(screen.queryByText('Договір успішно створено')).toBeNull();
    finish({ status: 'saved', rev: 1 });
    await advance();
    expect(screen.getByText('Договір успішно створено')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
  });

  it('does not let a read-only user create a contract', async () => {
    h.role = 'read_only';
    await start();
    await goToPreview();
    expect((screen.getByText('Створити договір') as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers "Зберегти в шаблон" only for a contract that has its template, and asks first', async () => {
    const openMenu = () => click(screen.getByLabelText('Додаткові дії'));
    await start();
    await click(row('Договор с Ромашкой')); // stored without templateId
    await openMenu();
    expect(screen.queryByText('Зберегти в шаблон')).toBeNull();
    await click(screen.getByText('Назад', { selector: 'header span' }));
    await openFromTemplate();
    await openMenu();
    await click(screen.getByText('Зберегти в шаблон'));
    await click(screen.getByText('Скасувати'));
    expect(h.templateSaves).toHaveLength(0);
    await openMenu();
    await click(screen.getByText('Зберегти в шаблон'));
    await click(screen.getByText('Замінити шаблон'));
    expect(h.templateSaves).toHaveLength(1);
  });

  it('UA/EN switches the contract to two languages', async () => {
    await start();
    await openFromTemplate();
    await click(screen.getByLabelText('UA/EN'));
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

  describe('switching to a template', () => {
    const editPriceAndLeave = async () => {
      await start();
      await openFromTemplate();
      await tab('Анкета');
      await click(screen.getByText('Поля і змінні'));
      fireEvent.change(screen.getAllByPlaceholderText('Введіть значення...')[0], { target: { value: '100 грн' } });
      await advance(200); // less than the autosave delay
      await click(screen.getByText('Назад', { selector: 'header span' }));
      await section('Шаблони');
    };

    it('saves the last edit of the open contract first', async () => {
      await editPriceAndLeave();
      expect(h.contractSaves).toHaveLength(0);
      await click(row('Поставка'));
      await advance(5000);
      expect(h.contractSaves).toHaveLength(1);
      expect(h.contractSaves[0].customVariables['Цена']).toBe('100 грн');
      expect(headerTitle()).toBeTruthy(); // the new contract is open in the editor
    });

    it('keeps the open contract when the edit cannot be saved', async () => {
      h.saveContract = async () => { throw new Error('offline'); };
      await editPriceAndLeave();
      await click(row('Поставка'));
      expect(screen.getByText(/перехід скасовано/)).toBeTruthy();
      expect(row('Поставка')).toBeTruthy(); // still on the dashboard
      h.saveContract = null;
      await advance(5000);
      expect(h.contractSaves.at(-1).customVariables['Цена']).toBe('100 грн');
    });

    it('waits for an autosave that is already running', async () => {
      const finish: Array<(v: any) => void> = [];
      h.saveContract = () => new Promise((resolve) => { finish.push(resolve); });
      await editPriceAndLeave();
      await advance(2000); // autosave started
      await click(row('Поставка'));
      expect(screen.queryByText(/перехід скасовано/)).toBeNull();
      expect(row('Поставка')).toBeTruthy();
      finish[0]({ status: 'saved', rev: 1 });
      await advance();
      expect(headerTitle()).toBeTruthy();
      expect(h.contractSaves).toHaveLength(1);
    });

    it('does not store the empty placeholder when nothing was loaded yet', async () => {
      render(<App />);
      await advance();
      act(() => { h.cb.clauses([]); h.cb.folders([]); h.cb.templates([template]); h.cb.contracts([]); });
      await advance();
      await section('Шаблони');
      await click(row('Поставка'));
      expect(h.contractSaves).toHaveLength(0);
    });
  });

  describe('position of a new clause', () => {
    // Menu item → save in the clause editor; returns clause ids in contract order
    const createClause = async (menuItem: RegExp) => {
      vi.useRealTimers(); // the editor is a lazily loaded chunk
      await act(async () => { await import('./components/modals/ClauseEditModal'); });
      vi.useFakeTimers();
      await start();
      await openFromTemplate();
      await click(document.getElementById('doc-clause-c2')!);
      await click(screen.getByText('Додати пункт'));
      await click(screen.getByText(menuItem));
      await advance(50);
      fireEvent.change(screen.getByPlaceholderText(/^Введіть текст пункту\./), { target: { value: 'Новий пункт.' } });
      await click(screen.getByText('Зберегти'));
      await advance(3000);
      return h.contractSaves.at(-1).clauses.map((c: any) => (/^c\d$/.test(c.id) ? c.id : 'new'));
    };

    it.each([
      [/^Вище пункту/, ['c1', 'new', 'c2', 'c3']],
      [/^Нижче пункту/, ['c1', 'c2', 'new', 'c3']],
      [/^На початок/, ['new', 'c1', 'c2', 'c3']],
      [/^У кінець/, ['c1', 'c2', 'c3', 'new']],
    ])('%s', async (item, expected) => {
      expect(await createClause(item)).toEqual(expected);
    });
  });

  it('a contract made from a template does not take the parties of the open one', async () => {
    h.contracts.saved1 = { ...storedContract, partyA: { name: 'ООО Ромашка', role: 'Продавец' } };
    await start();
    await click(row('Договор с Ромашкой'));
    await click(screen.getByText('Назад', { selector: 'header span' }));
    await goToPreview('100 грн');
    await advance(2000);
    expect(h.contractSaves.at(-1).id).not.toBe('saved1');
    expect(JSON.stringify(h.contractSaves.at(-1))).not.toContain('Ромашка');
  });

  it('ticks only the steps that are filled in', async () => {
    await start();
    await openFromTemplate();
    await tab('Перегляд');
    const step = (name: string) =>
      within(screen.getByRole('navigation', { name: 'Кроки заповнення' })).getByText(name).closest('button')!;
    expect(step('Загальна інформація').title).toBe('Заповнено');
    expect(step('Сторони договору').title).toBe('');
    expect(step('Поля і змінні').title).toBe('');
    // A step opens itself, not always the same one
    await click(step('Поля і змінні'));
    fireEvent.change(screen.getAllByPlaceholderText('Введіть значення...')[0], { target: { value: '5' } });
    await advance();
    expect(screen.getByRole('navigation', { name: 'Кроки заповнення' }).querySelectorAll('[title="Заповнено"]').length).toBe(3);
  });

  it('returns to the open contract from the dashboard', async () => {
    await start();
    expect(screen.queryByLabelText(/Повернутися до договору/)).toBeNull(); // only an untouched draft so far
    await click(row('Договор с Ромашкой'));
    await click(screen.getByText('Назад', { selector: 'header span' }));
    await click(screen.getByLabelText('Повернутися до договору «Договор с Ромашкой»'));
    expect(headerTitle()).toBe('Договор с Ромашкой');
  });

  it('keeps library management on the dashboard and inserting in the editor', async () => {
    await start();
    await section('Бібліотека пунктів');
    expect(screen.getByTitle(/^Імпорт пунктів/)).toBeTruthy();
    expect(screen.queryByTitle('Вставити в договір')).toBeNull();
    await openFromTemplate();
    expect(screen.queryByTitle(/^Імпорт пунктів/)).toBeNull();
    expect(screen.getAllByTitle('Вставити в договір').length).toBe(clauses.length);
  });

  it('offers administration in the account menu, to administrators only', async () => {
    await start();
    await click(screen.getByLabelText('Меню акаунта'));
    expect(screen.queryByText('Доступ і адміністратори')).toBeNull();
    expect(screen.getByText('Вийти')).toBeTruthy();
    cleanup();
    h.role = 'owner';
    await start();
    await click(screen.getByLabelText('Меню акаунта'));
    expect(screen.getByText('Доступ і адміністратори')).toBeTruthy();
  });

  it('runs the audit from the header menu', async () => {
    await start();
    await openFromTemplate();
    await click(screen.getByLabelText('Додаткові дії'));
    await click(screen.getByText('Аудит договору'));
    expect(screen.getByText('Результати юридичного аудиту')).toBeTruthy();
  });
});
