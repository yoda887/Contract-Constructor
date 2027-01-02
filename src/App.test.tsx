// @vitest-environment jsdom
// User paths through both parts: the constructor (templates) and the questionnaire (contracts).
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

const part = (name: 'Конструктор' | 'Анкета') =>
  click(within(screen.getByRole('navigation', { name: 'Частини застосунку' })).getByText(name));
const back = () => click(screen.getByLabelText('Назад'));
const paperText = () => document.querySelector('.paper-formal')!.textContent;

/** Opens the template in the constructor. */
const openTemplate = () => click(row('Поставка'));

async function openContracts() {
  await part('Анкета');
  await section('Мої договори');
}

/** Opens a new contract made from the template, in the questionnaire. */
async function fillTemplate(price?: string) {
  await part('Анкета');
  await openTemplate();
  if (price) await typePrice(price);
}

async function typePrice(price: string) {
  fireEvent.change(screen.getByLabelText('Цена'), { target: { value: price } });
  await advance();
}

describe('App', () => {
  beforeEach(() => {
    h.role = 'read_write';
    h.templateSaves.length = 0;
    h.contractSaves.length = 0;
    h.saveContract = null;
    h.contracts = { saved1: storedContract };
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('opens a saved contract from the list', async () => {
    await start();
    await openContracts();
    await click(row('Договор с Ромашкой'));
    expect(headerTitle()).toBe('Договор с Ромашкой');
  });

  it('stays on the list when the contract cannot be opened', async () => {
    h.contracts = {};
    await start();
    await openContracts();
    await click(row('Договор с Ромашкой'));
    expect(screen.getByText(/Договір не знайдено/)).toBeTruthy();
    expect(row('Договор с Ромашкой')).toBeTruthy();
  });

  it('shows clause counts and dates in the lists', async () => {
    await start();
    expect(row('Поставка').textContent).toContain('3 п.');
    expect(row('Поставка').textContent).toContain('16.05.2026');
    await openContracts();
    expect(row('Договор с Ромашкой').textContent).toContain('7 п.');
    expect(row('Договор с Ромашкой').textContent).toContain('25.11.2026');
  });

  it('"Створити договір" saves the contract and never touches the template', async () => {
    await start();
    await fillTemplate('100 грн');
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
    await fillTemplate();
    await click(screen.getByText('Створити договір'));
    expect(screen.getByText('Договір успішно створено')).toBeTruthy();
    expect(h.contractSaves).toHaveLength(1);
  });

  it('does not report success when the contract was not saved', async () => {
    h.saveContract = async () => { throw new Error('offline'); };
    await start();
    await fillTemplate();
    await click(screen.getByText('Створити договір'));
    expect(screen.queryByText('Договір успішно створено')).toBeNull();
    expect(screen.getByText('Не вдалося зберегти договір')).toBeTruthy();
  });

  it('"Створити договір" waits for an autosave that is already running', async () => {
    let finish: (v: any) => void = () => {};
    h.saveContract = () => new Promise((resolve) => { finish = resolve; });
    await start();
    await fillTemplate('100 грн');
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
    await fillTemplate();
    expect((screen.getByText('Створити договір') as HTMLButtonElement).disabled).toBe(true);
  });

  it('the questionnaire has the contract beside it, updated while typing, and no text editing', async () => {
    await start();
    await fillTemplate();
    expect(screen.queryByText('Бібліотека')).toBeNull();
    expect(document.querySelector('.paper-editor')).toBeNull();
    await typePrice('100 грн');
    expect(paperText()).toContain('Текст 100 грн');
  });

  it('a direct link opens the questionnaire of its template once', async () => {
    window.history.replaceState(null, '', '/#/anketa/t1');
    await start();
    expect(headerTitle()).toMatch(/ПОСТАВКА/);
    expect(window.location.hash).toBe('#/anketa');
  });

  it('says so when the template of a direct link is gone', async () => {
    window.history.replaceState(null, '', '/#/anketa/other');
    await start();
    expect(screen.getByText(/Шаблон із посилання не знайдено/)).toBeTruthy();
    expect(row('Поставка')).toBeTruthy();
  });

  it('the constructor saves the template only on request and never makes contracts', async () => {
    await start();
    await openTemplate();
    const save = () => screen.getByText('Зберегти') as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    await click(screen.getByLabelText('UA/EN'));
    expect(screen.getAllByText(/English translation pending/).length).toBeGreaterThan(0);
    await advance(5000);
    expect(h.templateSaves).toHaveLength(0);
    await click(save());
    expect(h.templateSaves).toHaveLength(1);
    expect(h.templateSaves[0].defaultAnswers.document.bilingual).toBe(true);
    expect(h.contractSaves).toHaveLength(0);
  });

  it('the constructor tries the questionnaire out without saving the answers', async () => {
    await start();
    await openTemplate();
    await tab('Перевірка анкети');
    await typePrice('7 грн');
    expect(paperText()).toContain('Текст 7 грн');
    await tab('Перегляд');
    expect(paperText()).toContain('Текст 7 грн');
    await tab('Текст шаблону');
    expect(document.querySelector('.paper-editor')!.textContent).not.toContain('7 грн');
    await advance(5000);
    expect([...h.templateSaves, ...h.contractSaves]).toHaveLength(0);
  });

  it('a new template is an empty sheet', async () => {
    await start();
    await click(screen.getByText('Новий шаблон'));
    expect((screen.getByLabelText('Назва шаблону') as HTMLInputElement).value).toBe('Новий договір');
    expect(document.querySelectorAll('[id^="doc-clause-"]')).toHaveLength(0);
  });

  it('asks before unsaved changes of a template are dropped', async () => {
    await start();
    await openTemplate();
    await click(screen.getByLabelText('UA/EN'));
    await back();
    await click(screen.getByText('Новий шаблон'));
    await click(screen.getByText('Повернутися до шаблону'));
    expect((screen.getByLabelText('UA/EN') as HTMLInputElement).checked).toBe(true);
    await back();
    await click(screen.getByText('Новий шаблон'));
    await click(screen.getByText('Відкрити без збереження'));
    expect(document.querySelectorAll('[id^="doc-clause-"]')).toHaveLength(0);
  });

  it('makes a template from the text of a contract, without its answers', async () => {
    await start();
    await fillTemplate('100 грн');
    await click(screen.getByLabelText('Додаткові дії'));
    await click(screen.getByText('Створити шаблон із цього договору'));
    await advance(50);
    await click(screen.getByText('Зберегти'));
    expect(h.templateSaves).toHaveLength(1);
    expect(h.templateSaves[0].clauses).toHaveLength(3);
    expect(JSON.stringify(h.templateSaves[0])).not.toContain('100 грн');
    expect(h.templateSaves[0].id).not.toBe('t1');
  });

  it('preview outline lists the same clauses as the paper', async () => {
    await start();
    await openTemplate();
    await tab('Перегляд');
    const outline = screen.getByText('Структура документа').closest('aside')!;
    expect(within(outline).queryByText(/Скрытый/)).toBeNull();
    expect(outline.textContent).toContain('2.Расчеты');
    expect(paperText()).toContain('2. Расчеты');
  });

  describe('starting one more contract', () => {
    const editPriceAndLeave = async () => {
      await start();
      await fillTemplate('100 грн');
      await advance(200); // less than the autosave delay
      await back();
    };

    it('saves the last edit of the open contract first', async () => {
      await editPriceAndLeave();
      expect(h.contractSaves).toHaveLength(0);
      await click(row('Поставка'));
      await advance(5000);
      expect(h.contractSaves).toHaveLength(1);
      expect(h.contractSaves[0].customVariables['Цена']).toBe('100 грн');
      expect(headerTitle()).toBeTruthy(); // the new contract is open
    });

    it('keeps the open contract when the edit cannot be saved', async () => {
      h.saveContract = async () => { throw new Error('offline'); };
      await editPriceAndLeave();
      await click(row('Поставка'));
      expect(screen.getByText(/перехід скасовано/)).toBeTruthy();
      expect(row('Поставка')).toBeTruthy(); // still on the list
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
      await fillTemplate();
      await advance(3000);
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
      await openTemplate();
      await click(document.getElementById('doc-clause-c2')!);
      await click(screen.getByText('Додати пункт'));
      await click(screen.getByText(menuItem));
      await advance(50);
      fireEvent.change(screen.getByPlaceholderText(/^Введіть текст пункту\./), { target: { value: 'Новий пункт.' } });
      await click(screen.getAllByText('Зберегти').at(-1)!); // of the clause editor
      await click(screen.getByText('Зберегти')); // of the template
      return h.templateSaves.at(-1).clauses.map((c: any) => (/^c\d$/.test(c.id) ? c.id : 'new'));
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
    await openContracts();
    await click(row('Договор с Ромашкой'));
    await back();
    await section('Новий договір');
    await openTemplate();
    await typePrice('100 грн');
    await advance(2000);
    expect(h.contractSaves.at(-1).id).not.toBe('saved1');
    expect(JSON.stringify(h.contractSaves.at(-1))).not.toContain('Ромашка');
  });

  it('shows how much is left to fill in', async () => {
    await start();
    await fillTemplate();
    const nav = screen.getByRole('navigation', { name: 'Розділи анкети' });
    const left = (name: string) => within(nav).getByText(name, { exact: false }).closest('button')!.title;
    expect(left('Загальне')).toBe('Заповнено');
    expect(left('Сторони')).toBe('Залишилося заповнити: 2');
    expect(left('Поля')).toBe('Залишилося заповнити: 1');
    await typePrice('5');
    expect(left('Поля')).toBe('Заповнено');
  });

  it('returns to the open contract from the list', async () => {
    await start();
    await part('Анкета');
    expect(screen.queryByLabelText(/Повернутися до договору/)).toBeNull();
    await section('Мої договори');
    await click(row('Договор с Ромашкой'));
    await back();
    await click(screen.getByLabelText('Повернутися до договору «Договор с Ромашкой»'));
    expect(headerTitle()).toBe('Договор с Ромашкой');
  });

  it('keeps library management in its section and inserting in the template', async () => {
    await start();
    await section('Бібліотека пунктів');
    expect(screen.getByTitle(/^Імпорт пунктів/)).toBeTruthy();
    expect(screen.queryByTitle('Вставити в шаблон')).toBeNull();
    await section('Шаблони');
    await openTemplate();
    expect(screen.queryByTitle(/^Імпорт пунктів/)).toBeNull();
    expect(screen.getAllByTitle('Вставити в шаблон').length).toBe(clauses.length);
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
    await openTemplate();
    await click(screen.getByLabelText('Додаткові дії'));
    await click(screen.getByText('Аудит шаблону'));
    expect(screen.getByText('Результати юридичного аудиту')).toBeTruthy();
  });
});
