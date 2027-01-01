// @vitest-environment jsdom
/**
 * Characterization tests for the clause editor: they pin down the current behaviour
 * (what gets saved, keyboard and toolbar editing, columns, attributes, warnings)
 * so the component can be restructured safely.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, waitFor, cleanup, within } from '@testing-library/react';

vi.mock('../../services/firebaseService', () => ({
  formatTimestampRu: () => '01.12.2026 10:00',
}));

import { ClauseEditModal } from './ClauseEditModal';
import type { Clause, FolderNode } from '../../types';

afterEach(() => cleanup());

const folders: FolderNode[] = [
  { id: 'f1', name: 'Поставка', parentId: '', order: 1000 } as FolderNode,
  { id: 'f2', name: 'Ответственность', parentId: '', order: 2000 } as FolderNode,
];

const baseClause = {
  id: 'cl1',
  name: 'Неустойка',
  titleRu: 'Ответственность',
  titleEn: '',
  contentRu: '[Поставщик] уплачивает [Покупателю] неустойку.  \n',
  contentEn: '',
  category: 'Поставка',
  folderId: 'f1',
  isFavorite: false,
  questions: [],
  conditionRule: '',
  rate: '',
  description: '',
  tags: ['a;b', 'c'],
  keywords: ['k1'],
  attributes: {},
  comments: '',
  rev: 3,
  updatedBy: 'web:lawyer@example.com',
} as unknown as Clause;

type Props = React.ComponentProps<typeof ClauseEditModal>;

function renderModal(overrides: Partial<Props> = {}) {
  const onSave = vi.fn(async () => true as boolean | void);
  const onClose = vi.fn();
  const props: Props = {
    isOpen: true,
    onClose,
    clause: baseClause,
    folders,
    onSave,
    ...overrides,
  };
  const utils = render(<ClauseEditModal {...props} />);
  return { ...utils, onSave: (overrides.onSave as any) || onSave, onClose: (overrides.onClose as any) || onClose };
}

const ruBody = () => screen.getByPlaceholderText(/^Введіть текст пункту\./) as HTMLTextAreaElement;
const queryEnBody = () => screen.queryByPlaceholderText('Введіть текст пункту англійською');
const enBody = () => queryEnBody() as HTMLTextAreaElement;
const title = () => screen.getByPlaceholderText('Заголовок пункту') as HTMLTextAreaElement;
const change = (el: Element, value: string) => fireEvent.change(el, { target: { value } });

async function submit(container: HTMLElement) {
  await act(async () => {
    fireEvent.submit(container.querySelector('form#clause-form')!);
  });
}

function savedClause(onSave: any): Clause {
  expect(onSave).toHaveBeenCalled();
  return onSave.mock.calls.at(-1)[0];
}

describe('ClauseEditModal: rendering', () => {
  it('renders nothing when closed', () => {
    const { container } = renderModal({ isOpen: false });
    expect(container.innerHTML).toBe('');
  });

  it('shows the revision of an existing library clause', () => {
    renderModal();
    expect(screen.getByText('Редагування пункту')).toBeTruthy();
    expect(screen.getByText(/Версія 3 • web:lawyer@example.com/)).toBeTruthy();
  });

  it('says that a new contract clause is only in this contract', () => {
    renderModal({ clause: null, targetMode: 'document' });
    expect(screen.getByText('Індивідуальний пункт: є лише в цьому договорі')).toBeTruthy();
  });

  it('shows the "clause in contract" banner when editing a contract clause', () => {
    renderModal({ targetMode: 'document' });
    expect(screen.getByText(/Редагування пункту в договорі/)).toBeTruthy();
  });

  it('lists the [fields] found in the text', () => {
    renderModal();
    const settings = within(screen.getByLabelText('Налаштування пункту'));
    expect(settings.getByText('[Поставщик]')).toBeTruthy();
    expect(settings.getByText('[Покупателю]')).toBeTruthy();
  });

  it('warns about questions that refer to fields missing from the text', () => {
    renderModal({
      clause: {
        ...baseClause,
        questions: [{ id: 'q1', label: 'Срок', type: 'text', value: '', affectsVariable: 'Срок поставки' }],
      } as Clause,
    });
    expect(screen.getByText(/Є питання про поля, яких немає в тексті: \[Срок поставки\]/)).toBeTruthy();
  });

  it('does not warn when the text has another case form of the field', () => {
    renderModal({
      clause: { ...baseClause, contentRu: 'Ціна [Товару].', questions: [{ id: 'q1', label: 'Який товар?', type: 'text', value: '', affectsVariable: 'Товар' }] } as Clause,
    });
    expect(screen.queryByText(/яких немає в тексті:/)).toBeNull();
    expect(screen.getByDisplayValue('Який товар?')).toBeTruthy();
  });
});

describe('ClauseEditModal: saving', () => {
  it('saves all edited fields of an existing clause and closes', async () => {
    const { container, onSave, onClose } = renderModal();
    change(screen.getByLabelText('Назва в бібліотеці'), 'Пеня');
    change(title(), 'Пеня за просрочку');
    change(ruBody(), 'Пеня [Размер] за день.');
    change(screen.getByLabelText('Опис призначення'), 'Описание');
    change(screen.getByPlaceholderText(/Напр\. \[Тип\] == 'поставка'/), "[Тип] == 'поставка'");
    change(screen.getByPlaceholderText('Напр. 5'), '5');
    change(screen.getByPlaceholderText('поставка, відповідальність'), 'пеня; поставка, ');
    change(screen.getByPlaceholderText('неустойка, пеня'), 'неустойка');
    change(screen.getByLabelText('Внутрішні коментарі юриста'), 'Заметка');
    await submit(container);

    const saved = savedClause(onSave);
    expect(saved).toMatchObject({
      id: 'cl1',
      name: 'Пеня',
      titleRu: 'Пеня за просрочку',
      contentRu: 'Пеня [Размер] за день.',
      description: 'Описание',
      conditionRule: "[Тип] == 'поставка'",
      rate: '5',
      tags: ['пеня', 'поставка'],
      keywords: ['неустойка'],
      comments: 'Заметка',
      folderId: 'f1',
      isFavorite: false,
    });
    expect(saved.variables).toEqual(['Размер']);
    expect(onSave.mock.calls[0][1]).toBe(baseClause); // original snapshot for the rev check
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps text byte-for-byte and untouched tags/keywords as they were', async () => {
    const { container, onSave } = renderModal();
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.contentRu).toBe(baseClause.contentRu); // trailing spaces and newline kept
    expect(saved.tags).toEqual(['a;b', 'c']); // not re-split into ['a', 'b', 'c']
    expect(saved.keywords).toEqual(['k1']);
  });

  it('keeps optional fields undefined for an existing clause that did not have them', async () => {
    const { container, onSave } = renderModal({
      clause: { ...baseClause, conditionRule: undefined, rate: undefined, category: undefined } as unknown as Clause,
    });
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.showTitle).toBeUndefined();
    expect(saved.conditionRule).toBeUndefined();
    expect(saved.rate).toBeUndefined();
    expect(saved.category).toBeUndefined();
  });

  it('does not close when the save is rejected', async () => {
    const onSave = vi.fn(async () => false);
    const { container, onClose } = renderModal({ onSave });
    await submit(container);
    expect(onSave).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a new library clause starts empty and is named after its title', async () => {
    const { container, onSave } = renderModal({ clause: null });
    expect([title().value, ruBody().value]).toEqual(['', '']);
    change(title(), 'Пеня');
    change(ruBody(), 'Пеня [Розмір].');
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.name).toBe('Пеня');
    expect(saved.folderId).toBe('f1');
    expect(saved.category).toBe('Поставка');
    expect(saved.id).toMatch(/^[a-z0-9]{16}$/);
    expect(saved.showTitle).toBe(true);
    expect(saved.questions).toEqual([]);
    expect(saved.hideNumber).toBe(false);
    expect(saved.isAdHoc).toBeUndefined();
    expect(onSave.mock.calls[0][1]).toBeNull();
  });

  it('does not save a clause without text', async () => {
    const { container, onSave } = renderModal({ clause: null });
    change(title(), 'Пеня');
    fireEvent.click(screen.getByRole('tab', { name: 'Налаштування' }));
    await submit(container);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Додайте текст пункту');
    expect(screen.getByRole('tab', { name: 'Текст' }).getAttribute('aria-selected')).toBe('true');
  });

  it('creates an ad hoc clause in document mode', async () => {
    const { container, onSave } = renderModal({ clause: null, targetMode: 'document' });
    change(ruBody(), 'Сторони домовилися.');
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.id).toMatch(/^adhoc-/);
    expect(saved.isAdHoc).toBe(true);
    expect(saved.name).toBe('Сторони домовилися.'); // no title: the beginning of the text
    expect(saved.titleRu).toBe('');
  });

  it('can also save a document clause to the library, first', async () => {
    const order: string[] = [];
    const onSaveToLibrary = vi.fn(async () => { order.push('library'); return true; });
    const onSave = vi.fn(async () => { order.push('document'); return true; });
    const { container } = renderModal({ clause: null, targetMode: 'document', onSave, onSaveToLibrary });
    change(ruBody(), 'Текст');
    fireEvent.click(screen.getByLabelText('Зберегти також у бібліотеку'));
    await submit(container);
    expect(order).toEqual(['library', 'document']);
    expect((onSaveToLibrary.mock.calls[0] as any[])[1]).toBeNull();
  });

  it('stops if saving to the library fails', async () => {
    const onSaveToLibrary = vi.fn(async () => false);
    const onSave = vi.fn(async () => true);
    const { container } = renderModal({ clause: null, targetMode: 'document', onSave, onSaveToLibrary });
    change(ruBody(), 'Текст');
    fireEvent.click(screen.getByLabelText('Зберегти також у бібліотеку'));
    await submit(container);
    expect(onSaveToLibrary).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves "show title" off, favorite and the chosen folder', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getByLabelText('Показувати заголовок'));
    fireEvent.click(screen.getByLabelText('Вибране'));
    fireEvent.click(screen.getByText('Поставка')); // open the folder list
    fireEvent.click(screen.getByText('Ответственность', { selector: 'span' }));
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.showTitle).toBe(false);
    expect(saved.isFavorite).toBe(true);
    expect(saved.folderId).toBe('f2');
    expect(saved.category).toBe('Ответственность');
  });

  it('adds and removes custom attributes', async () => {
    const { container, onSave } = renderModal();
    change(screen.getByPlaceholderText('Назва атрибута'), ' level ');
    change(screen.getByPlaceholderText('Значення (напр. 5)'), ' 5 ');
    fireEvent.click(screen.getByText('Атрибут'));
    change(screen.getByPlaceholderText('Назва атрибута'), 'tmp');
    fireEvent.keyDown(screen.getByPlaceholderText('Значення (напр. 5)'), { key: 'Enter' });
    expect(screen.getByText('tmp:')).toBeTruthy();
    fireEvent.click(within(screen.getByText('tmp:').parentElement!).getByTitle('Видалити атрибут'));
    await submit(container);
    expect(savedClause(onSave).attributes).toEqual({ level: '5' });
  });
});

describe('ClauseEditModal: English version', () => {
  it('adds the translation and asks before removing it', async () => {
    const { container, onSave } = renderModal();
    expect(queryEnBody()).toBeNull();
    fireEvent.click(screen.getByText('Додати переклад англійською'));
    change(screen.getByPlaceholderText('Заголовок англійською'), 'Liability');
    change(enBody(), 'Penalty [Amount].');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ titleEn: 'Liability', contentEn: 'Penalty [Amount].' });

    fireEvent.click(screen.getByText('Прибрати переклад'));
    expect(enBody()).toBeTruthy();
    fireEvent.click(screen.getByText('Прибрати'));
    expect(queryEnBody()).toBeNull();
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ titleEn: '', contentEn: '' });
  });

  it('the toolbar edits the text that had the cursor last', () => {
    renderModal({ clause: { ...baseClause, contentRu: 'Пеня', contentEn: 'Penalty' } as Clause });
    fireEvent.focus(enBody());
    enBody().setSelectionRange(0, 7);
    fireEvent.click(screen.getByTitle('Жирний'));
    expect(enBody().value).toBe('<b>Penalty</b>');
    expect(ruBody().value).toBe('Пеня');
  });
});

describe('ClauseEditModal: closing', () => {
  const esc = () => fireEvent.keyDown(window, { key: 'Escape' });

  it('closes at once when nothing was changed', () => {
    const { onClose } = renderModal();
    esc();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Esc', esc],
    ['the cross', () => fireEvent.click(screen.getByLabelText('Закрити'))],
    ['the cancel button', () => fireEvent.click(screen.getByText('Скасувати'))],
  ])('asks before dropping edits: %s', (_, close) => {
    const { onClose } = renderModal();
    change(ruBody(), 'Новий текст');
    close();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Продовжити редагування'));
    expect(ruBody().value).toBe('Новий текст');
    close();
    fireEvent.click(screen.getByText('Не зберігати'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Esc closes only what is on top', () => {
    const { onClose } = renderModal();
    change(ruBody(), 'Новий текст');
    fireEvent.click(screen.getByText('Умова'));
    esc(); // the menu
    expect(screen.queryByText('Проста умова')).toBeNull();
    expect(screen.queryByText('Закрити без збереження?')).toBeNull();
    fireEvent.click(screen.getByText('Усі питання (0)'));
    esc(); // the questions
    expect(screen.queryByText('Питання анкети Q&A')).toBeNull();
    esc();
    expect(screen.getByText('Закрити без збереження?')).toBeTruthy();
    esc(); // the question itself
    expect(screen.queryByText('Закрити без збереження?')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Ctrl+S saves, also with the Ukrainian keyboard layout', async () => {
    const { onSave } = renderModal();
    change(ruBody(), 'Новий текст');
    await act(async () => { fireEvent.keyDown(window, { key: 'і', code: 'KeyS', ctrlKey: true }); });
    expect(savedClause(onSave).contentRu).toBe('Новий текст');
  });
});

describe('ClauseEditModal: keyboard editing in the body', () => {
  const setBody = (text: string, cursor: number) => {
    const ta = ruBody();
    change(ta, text);
    ta.setSelectionRange(cursor, cursor);
    return ta;
  };

  it('Tab indents the current line, Shift+Tab outdents it', () => {
    renderModal();
    let ta = setBody('первая\nвторая', 9);
    fireEvent.keyDown(ta, { key: 'Tab' });
    expect(ruBody().value).toBe('первая\n\tвторая');
    ta = ruBody();
    ta.setSelectionRange(9, 9);
    fireEvent.keyDown(ta, { key: 'Tab', shiftKey: true });
    expect(ruBody().value).toBe('первая\nвторая');
  });

  it('Backspace at the start of a bullet line removes the bullet', () => {
    renderModal();
    const ta = setBody('текст\n• пункт', 6);
    fireEvent.keyDown(ta, { key: 'Backspace' });
    expect(ruBody().value).toBe('текст\nпункт');
  });

  it('Backspace at the very start turns numbering off', async () => {
    const { container, onSave } = renderModal();
    const ta = setBody('текст', 0);
    fireEvent.keyDown(ta, { key: 'Backspace' });
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ hideNumber: true, noAutoSubnumbers: true });
  });
});

describe('ClauseEditModal: formatting toolbar', () => {
  const focusWithSelection = (text: string, start: number, end: number) => {
    const ta = ruBody();
    change(ta, text);
    fireEvent.focus(ta);
    ta.setSelectionRange(start, end);
    return ta;
  };

  it('is always there and wraps the selection in <b>', () => {
    renderModal();
    expect(screen.getByTitle('Жирний')).toBeTruthy();
    focusWithSelection('один два три', 5, 8);
    fireEvent.click(screen.getByTitle('Жирний'));
    expect(ruBody().value).toBe('один <b>два</b> три');
  });

  it('inserts a new field and selects its name when nothing is selected', async () => {
    renderModal();
    focusWithSelection('Текст ', 6, 6);
    fireEvent.click(screen.getByText('Поле'));
    expect(ruBody().value).toBe('Текст [Назва поля]');
    await waitFor(() => expect(ruBody().value.slice(ruBody().selectionStart, ruBody().selectionEnd)).toBe('Назва поля'));
  });

  it('inserts at the end of the text if the cursor was never in it', () => {
    renderModal({ clause: { ...baseClause, contentRu: 'Ціна ' } as Clause });
    ruBody().setSelectionRange(0, 0);
    fireEvent.click(screen.getByText('Поле'));
    expect(ruBody().value).toBe('Ціна [Назва поля]');
  });

  it('toggles bullets on the selected lines', () => {
    renderModal();
    focusWithSelection('а\nб', 0, 3);
    fireEvent.click(screen.getByTitle('Маркований список (•)'));
    expect(ruBody().value).toBe('• а\n• б');
    ruBody().setSelectionRange(0, ruBody().value.length);
    fireEvent.click(screen.getByTitle('Маркований список (•)'));
    expect(ruBody().value).toBe('а\nб');
  });

  it('wraps the selection in an {IF} condition', () => {
    renderModal();
    focusWithSelection('Скидка', 0, 6);
    fireEvent.click(screen.getByText('Умова'));
    fireEvent.click(screen.getByText('Проста умова'));
    expect(ruBody().value).toBe("{IF [ЗМІННА] == 'ЗНАЧЕННЯ'} Скидка {ENDIF}");
  });

  it('inserts a reference to another clause of the contract', () => {
    const other = { ...baseClause, id: 'other1', titleRu: 'Оплата', name: 'Оплата', contentRu: 'Оплата.' } as Clause;
    renderModal({ targetMode: 'document', documentClauses: [baseClause, other] });
    focusWithSelection('См. ', 4, 4);
    fireEvent.click(screen.getByText('Посилання'));
    fireEvent.click(screen.getByText('п. 2 Оплата'));
    expect(ruBody().value).toBe('См. [ref:other1]');
  });

  it('inserts a table of the chosen size and edits it', () => {
    renderModal();
    focusWithSelection('Ціни:', 5, 5);
    fireEvent.click(screen.getByText('Таблиця'));
    fireEvent.click(screen.getByLabelText('Рядків: 2, стовпців: 2'));
    expect(ruBody().value).toBe('Ціни:\n|   |   |\n|   |   |');
    ruBody().setSelectionRange(8, 8);
    fireEvent.click(screen.getByText('Таблиця'));
    fireEvent.click(screen.getByText('Додати стовпець праворуч'));
    expect(ruBody().value).toBe('Ціни:\n|   |   |   |\n|   |   |   |');
  });

  it('Tab and Enter in a table do not break its rows', () => {
    renderModal();
    const ta = focusWithSelection('| а | б |', 3, 3);
    fireEvent.keyDown(ta, { key: 'Enter' });
    expect(ruBody().value).toBe('| а | б |\n|   |   |');
    ta.setSelectionRange(0, 0);
    expect(fireEvent.keyDown(ta, { key: 'Enter' })).toBe(true); // at the start of the line: a usual new line
    fireEvent.keyDown(ta, { key: 'Tab' });
    expect(ruBody().value.startsWith('|')).toBe(true);
  });

  it('inserts the DSL built in the condition builder', () => {
    renderModal();
    focusWithSelection('Текст', 5, 5);
    fireEvent.click(screen.getByText('Умова'));
    fireEvent.click(screen.getByText('Конструктор умов'));
    expect(screen.getByText('Візуальне проєктування логічних розгалужень у тексті пункту')).toBeTruthy();
    fireEvent.click(screen.getByText('Вставити в текст'));
    expect(ruBody().value.startsWith('Текст{IF ')).toBe(true);
    expect(ruBody().value).toContain('{ENDIF}');
  });
});

describe('ClauseEditModal: columns and layout', () => {
  it('applies the 2-party requisites template and goes back to one column', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getByText('Колонки'));
    fireEvent.click(screen.getByText('2 колонки'));
    expect(ruBody().value).toBe(baseClause.contentRu); // asks before replacing the text
    fireEvent.click(screen.getByText('Замінити'));
    expect(ruBody().value).toContain('<b>[ПОКУПЕЦЬ]:</b>');
    expect(ruBody().value).toContain('\n===\n');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({
      isMultiColumn: true, columnsCount: 2, noAutoSubnumbers: true, category: 'Реквізити', titleRu: 'Ответственность',
    });

    fireEvent.click(screen.getByText('Колонки'));
    fireEvent.click(screen.getByText('1 колонка'));
    expect(ruBody().value).not.toContain('===');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ isMultiColumn: false, columnsCount: 1 });
  });

  it('switches 2 → 3 columns without replacing text when separators exist', async () => {
    const { container, onSave } = renderModal({
      clause: { ...baseClause, contentRu: 'А\n===\nБ' } as Clause,
    });
    fireEvent.click(screen.getByText('Колонки'));
    fireEvent.click(screen.getByText('3 колонки'));
    expect(ruBody().value).toBe('А\n===\nБ');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ isMultiColumn: true, columnsCount: 3 });
  });

  it('highlights fields at once, and the highlight can be turned off', () => {
    const { container } = renderModal();
    const preview = container.querySelector('.live-preview')!;
    expect(preview).toBeTruthy();
    const highlighted = Array.from(preview.querySelectorAll('span')).map((s) => s.textContent);
    expect(highlighted).toContain('[Поставщик]');
    fireEvent.click(screen.getByText('Підсвітка'));
    expect(container.querySelector('.editor-wrapper.plain')).toBeTruthy();
    // editing still goes through the same textarea
    change(ruBody(), 'Новый [Текст]');
    expect(Array.from(container.querySelector('.live-preview')!.querySelectorAll('span')).map((s) => s.textContent)).toContain('[Текст]');
  });

  it('shows the numbers the lines have in the contract', () => {
    const numbers = (container: HTMLElement) => [...container.querySelectorAll('.preview-number')].map((n) => n.textContent);
    const first = { ...baseClause, id: 'first' } as Clause;
    const clause = { ...baseClause, contentRu: 'А\nБ\n\tВ' } as Clause;
    const { container } = renderModal({ clause, targetMode: 'document', documentClauses: [first, clause] });
    expect(numbers(container)).toEqual(['2.1', '2.2', '2.2.1']);
    fireEvent.click(screen.getByLabelText('Нумерувати підпункти (1.1, 1.2…)'));
    expect(numbers(container)).toEqual([]);
  });

  it.each([
    ['a dash', '- А\n- Б'],
    ['a bullet', '• А\n• Б'],
    ['a table', '| А | Б |\n| 1 | 2 |'],
  ])('shows the number of an untitled clause that starts with %s', (_, contentRu) => {
    const first = { ...baseClause, id: 'first' } as Clause;
    const clause = { ...baseClause, showTitle: false, contentRu } as Clause;
    const { container } = renderModal({ clause, targetMode: 'document', documentClauses: [first, clause] });
    const numbers = () => [...container.querySelectorAll('.preview-line')].map((l) => l.querySelector('.preview-number')?.textContent ?? '');
    expect(numbers()).toEqual(['1.2', '']); // an untitled clause is numbered inside the section above it
    fireEvent.click(screen.getByLabelText('Показувати номер пункту'));
    expect(numbers()).toEqual(['', '']);
  });

  it('saves the number and sub-number checkboxes', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getByLabelText('Показувати номер пункту'));
    fireEvent.click(screen.getByLabelText('Нумерувати підпункти (1.1, 1.2…)'));
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ hideNumber: true, noAutoSubnumbers: true });
  });
});

describe('ClauseEditModal: questions', () => {
  it('opens the questionnaire editor', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Усі питання (0)'));
    await waitFor(() => expect(screen.getByText('Питання анкети Q&A')).toBeTruthy());
    expect(screen.getByText('Пункт: Неустойка')).toBeTruthy();
  });

  it('adds a question for a field in one click and lets it be worded', async () => {
    const { container, onSave } = renderModal({ clause: { ...baseClause, contentRu: 'Поставка [Товару]. [Товар] новий. Ціна [Ціна].' } as Clause });
    expect(screen.getByText('[Товару], [Товар]')).toBeTruthy(); // one field
    fireEvent.click(screen.getByLabelText('Додати питання для поля Ціна'));
    change(screen.getByLabelText('Питання для поля Ціна'), 'Яка ціна?');
    expect(screen.queryByLabelText('Додати питання для поля Ціна')).toBeNull();
    await submit(container);
    expect(savedClause(onSave).questions).toMatchObject([{ label: 'Яка ціна?', type: 'text', value: '', affectsVariable: 'Ціна' }]);
  });
});
