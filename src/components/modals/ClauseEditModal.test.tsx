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

const ruBody = () => screen.getAllByPlaceholderText('Укажите текст условия клаузы...')[0] as HTMLTextAreaElement;
const enBody = () => screen.getAllByPlaceholderText('Clause body text in English...')[0] as HTMLTextAreaElement;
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
    expect(screen.getByText('Редактирование пункта')).toBeTruthy();
    expect(screen.getByText(/rev 3 • web:lawyer@example.com/)).toBeTruthy();
  });

  it('shows the ad hoc banner for a new clause in document mode', () => {
    renderModal({ clause: null, targetMode: 'document' });
    expect(screen.getByText(/Настройка Ad hoc пункта/)).toBeTruthy();
  });

  it('shows the "clause in contract" banner when editing a contract clause', () => {
    renderModal({ targetMode: 'document' });
    expect(screen.getByText(/Редактирование пункта в договоре/)).toBeTruthy();
  });

  it('lists the [fields] found in the text', () => {
    renderModal();
    expect(screen.getByText('Поля из текста (2):')).toBeTruthy();
    expect(screen.getByText('[Поставщик]')).toBeTruthy();
    expect(screen.getByText('[Покупателю]')).toBeTruthy();
  });

  it('warns about questions that refer to fields missing from the text', () => {
    renderModal({
      clause: {
        ...baseClause,
        questions: [{ id: 'q1', label: 'Срок', type: 'text', value: '', affectsVariable: 'Срок поставки' }],
      } as Clause,
    });
    expect(screen.getByText(/Несоответствие вопросов анкеты и текста пункта \(1\)/)).toBeTruthy();
    expect(screen.getByText('[Срок поставки]')).toBeTruthy();
    expect(screen.getByText(/устаревших: 1/)).toBeTruthy();
  });
});

describe('ClauseEditModal: saving', () => {
  it('saves all edited fields of an existing clause and closes', async () => {
    const { container, onSave, onClose } = renderModal();
    change(screen.getByPlaceholderText('Системное название клаузы'), 'Пеня');
    change(screen.getByPlaceholderText('Заголовок раздела в договоре'), 'Пеня за просрочку');
    change(ruBody(), 'Пеня [Размер] за день.');
    change(screen.getByPlaceholderText(/Краткое описание назначения клаузы/), 'Описание');
    change(screen.getByPlaceholderText('Условие включения (<condition>)'), "[Тип] == 'поставка'");
    change(screen.getByPlaceholderText('Оценка (<rate>)'), '5');
    change(screen.getByPlaceholderText('Теги через запятую (<tag>)'), 'пеня; поставка, ');
    change(screen.getByPlaceholderText('Ключевые слова через запятую (<keywords>)'), 'неустойка');
    change(screen.getByPlaceholderText(/Внутренние заметки и комментарии юриста/), 'Заметка');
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

  it('fills defaults for a new library clause', async () => {
    const { container, onSave } = renderModal({ clause: null });
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.name).toBe('Новый пункт библиотеки');
    expect(saved.folderId).toBe('f1');
    expect(saved.id).toMatch(/^[a-z0-9]{16}$/);
    expect(saved.showTitle).toBe(true);
    expect(saved.questions).toEqual([]);
    expect(saved.hideNumber).toBe(false);
    expect(saved.isAdHoc).toBeUndefined();
    expect(onSave.mock.calls[0][1]).toBeNull();
  });

  it('creates an ad hoc clause in document mode', async () => {
    const { container, onSave } = renderModal({ clause: null, targetMode: 'document' });
    await submit(container);
    const saved = savedClause(onSave);
    expect(saved.id).toMatch(/^adhoc-/);
    expect(saved.isAdHoc).toBe(true);
    expect(saved.name).toBe('Индивидуальный пункт (Ad hoc)');
  });

  it('can also save a document clause to the library, first', async () => {
    const order: string[] = [];
    const onSaveToLibrary = vi.fn(async () => { order.push('library'); return true; });
    const onSave = vi.fn(async () => { order.push('document'); return true; });
    const { container } = renderModal({ clause: null, targetMode: 'document', onSave, onSaveToLibrary });
    fireEvent.click(screen.getByLabelText('Сохранить также в общую библиотеку'));
    await submit(container);
    expect(order).toEqual(['library', 'document']);
    expect((onSaveToLibrary.mock.calls[0] as any[])[1]).toBeNull();
  });

  it('stops if saving to the library fails', async () => {
    const onSaveToLibrary = vi.fn(async () => false);
    const onSave = vi.fn(async () => true);
    const { container } = renderModal({ clause: null, targetMode: 'document', onSave, onSaveToLibrary });
    fireEvent.click(screen.getByLabelText('Сохранить также в общую библиотеку'));
    await submit(container);
    expect(onSaveToLibrary).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves "show title" off, favorite and the chosen folder', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getByLabelText('Отображать заголовок этого пункта в договоре'));
    fireEvent.click(screen.getByText('Избранное'));
    fireEvent.click(screen.getByText('📁 Поставка')); // open the folder dropdown (path mode)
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
    change(screen.getByPlaceholderText('Имя атрибута'), ' level ');
    change(screen.getByPlaceholderText('Значение (напр. 5)'), ' 5 ');
    fireEvent.click(screen.getByText('Атрибут'));
    change(screen.getByPlaceholderText('Имя атрибута'), 'tmp');
    fireEvent.keyDown(screen.getByPlaceholderText('Значение (напр. 5)'), { key: 'Enter' });
    expect(screen.getByText('tmp:')).toBeTruthy();
    fireEvent.click(within(screen.getByText('tmp:').parentElement!).getByTitle('Удалить атрибут'));
    await submit(container);
    expect(savedClause(onSave).attributes).toEqual({ level: '5' });
  });
});

describe('ClauseEditModal: English version', () => {
  it('adds and removes the English body', async () => {
    const { container, onSave } = renderModal();
    expect(screen.queryByPlaceholderText('Clause body text in English...')).toBeNull();
    // Two "+ English" buttons: title and body; the body one is the second
    fireEvent.click(screen.getAllByText('+ English')[1]);
    change(enBody(), 'Penalty [Amount].');
    await submit(container);
    expect(savedClause(onSave).contentEn).toBe('Penalty [Amount].');

    fireEvent.click(screen.getByTitle('Удалить английскую версию'));
    expect(screen.queryByPlaceholderText('Clause body text in English...')).toBeNull();
    await submit(container);
    expect(savedClause(onSave).contentEn).toBe('');
  });

  it('adds the English title', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getAllByText('+ English')[0]);
    change(screen.getByPlaceholderText('Title in English'), 'Liability');
    await submit(container);
    expect(savedClause(onSave).titleEn).toBe('Liability');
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

  it('appears on focus and wraps the selection in <b>', () => {
    renderModal();
    expect(screen.queryByTitle('Жирный')).toBeNull();
    focusWithSelection('один два три', 5, 8);
    fireEvent.mouseDown(screen.getByTitle('Жирный'));
    expect(ruBody().value).toBe('один <b>два</b> три');
  });

  it('inserts a [Переменная] placeholder when nothing is selected', () => {
    renderModal();
    focusWithSelection('Текст ', 6, 6);
    fireEvent.mouseDown(screen.getByTitle('Обрамить скобками или вставить [Переменная]'));
    expect(ruBody().value).toBe('Текст [Переменная]');
  });

  it('toggles bullets on the selected lines', () => {
    renderModal();
    focusWithSelection('а\nб', 0, 3);
    fireEvent.mouseDown(screen.getByTitle('Маркированный список (•)'));
    expect(ruBody().value).toBe('• а\n• б');
    ruBody().setSelectionRange(0, ruBody().value.length);
    fireEvent.mouseDown(screen.getByTitle('Маркированный список (•)'));
    expect(ruBody().value).toBe('а\nб');
  });

  it('wraps the selection in an {IF} condition', () => {
    renderModal();
    focusWithSelection('Скидка', 0, 6);
    fireEvent.mouseDown(screen.getByTitle('Условия и ветвление DSL'));
    fireEvent.mouseDown(screen.getByText('Простое условие'));
    expect(ruBody().value).toBe("{IF [ПЕРЕМЕННАЯ] == 'ЗНАЧЕНИЕ'} Скидка {ENDIF}");
  });

  it('inserts a reference to another clause of the contract', () => {
    const other = { ...baseClause, id: 'other1', titleRu: 'Оплата', name: 'Оплата', contentRu: 'Оплата.' } as Clause;
    renderModal({ targetMode: 'document', documentClauses: [baseClause, other] });
    focusWithSelection('См. ', 4, 4);
    fireEvent.mouseDown(screen.getByTitle('Вставить ссылку на другой пункт договора [ref:...]'));
    fireEvent.mouseDown(screen.getByText('[ref:other1]'));
    expect(ruBody().value).toBe('См. [ref:other1]');
  });

  it('turns numbering off and on from the toolbar', async () => {
    const { container, onSave } = renderModal();
    focusWithSelection('текст', 0, 0);
    fireEvent.mouseDown(screen.getByTitle('Нумерация включена (нажмите для отключения)'));
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ hideNumber: true, noAutoSubnumbers: true });
  });

  it('inserts the DSL built in the condition builder', () => {
    renderModal();
    focusWithSelection('Текст', 5, 5);
    fireEvent.mouseDown(screen.getByTitle('Условия и ветвление DSL'));
    fireEvent.mouseDown(screen.getByText('Конструктор условий DSL'));
    expect(screen.getByText('Визуальное проектирование логических разветвлений в тексте пункта')).toBeTruthy();
    fireEvent.click(screen.getByText('Вставить в текст'));
    expect(ruBody().value.startsWith('Текст{IF ')).toBe(true);
    expect(ruBody().value).toContain('{ENDIF}');
  });
});

describe('ClauseEditModal: columns and layout', () => {
  it('applies the 2-party requisites template and goes back to one column', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getByText('2 (Реквизиты)'));
    expect(ruBody().value).toContain('<b>[ПОКУПАТЕЛЬ]:</b>');
    expect(ruBody().value).toContain('\n===\n');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({
      isMultiColumn: true, columnsCount: 2, noAutoSubnumbers: true, category: 'Реквизиты', titleRu: 'Ответственность',
    });

    fireEvent.click(screen.getByTitle('1 колонка (обычный текст)'));
    expect(ruBody().value).not.toContain('===');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ isMultiColumn: false, columnsCount: 1 });
  });

  it('switches 2 → 3 columns without replacing text when separators exist', async () => {
    const { container, onSave } = renderModal({
      clause: { ...baseClause, contentRu: 'А\n===\nБ' } as Clause,
    });
    fireEvent.click(screen.getByText('3 (3 стороны)'));
    expect(ruBody().value).toBe('А\n===\nБ');
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ isMultiColumn: true, columnsCount: 3 });
  });

  it('highlights variables in the "С подсветкой" mode', () => {
    const { container } = renderModal();
    fireEvent.click(screen.getByText('С подсветкой'));
    const preview = container.querySelector('.live-preview')!;
    expect(preview).toBeTruthy();
    const highlighted = Array.from(preview.querySelectorAll('span')).map((s) => s.textContent);
    expect(highlighted).toContain('[Поставщик]');
    // editing still goes through the same textarea
    change(ruBody(), 'Новый [Текст]');
    expect(Array.from(container.querySelector('.live-preview')!.querySelectorAll('span')).map((s) => s.textContent)).toContain('[Текст]');
  });

  it('saves the "Без номера пункта" and auto-numbering checkboxes', async () => {
    const { container, onSave } = renderModal();
    fireEvent.click(screen.getByLabelText('Без номера пункта'));
    fireEvent.click(screen.getByLabelText('Автонумерация (1.1, 1.2...)'));
    await submit(container);
    expect(savedClause(onSave)).toMatchObject({ hideNumber: true, noAutoSubnumbers: true });
  });
});

describe('ClauseEditModal: questions', () => {
  it('opens the questionnaire editor from the title menu', async () => {
    renderModal();
    fireEvent.click(screen.getAllByText('•••')[0]);
    fireEvent.click(screen.getByText('Вопросы анкеты'));
    await waitFor(() => expect(screen.getByText('Вопросы анкеты Q&A')).toBeTruthy());
    expect(screen.getByText('Клауза: Неустойка')).toBeTruthy();
  });
});
