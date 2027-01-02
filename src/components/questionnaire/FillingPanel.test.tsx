// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FillingPanel } from './FillingPanel';
import { createBlankDocument } from '../../hooks/contract/contractHelpers';
import type { QuestionnaireAnswer } from '../../types';

afterEach(() => cleanup());

describe('FillingPanel: choice question', () => {
  const question = { id: 'q1', label: 'Пеня?', type: 'select', value: '', options: ['0,5%', '1%'] } as QuestionnaireAnswer;
  const renderWith = (answer: unknown) => {
    const onAnswerChange = vi.fn();
    render(
      <FillingPanel
        document={{ ...createBlankDocument(), questionnaire: [question] }}
        qaAnswers={{ q1: answer }}
        onAnswerChange={onAnswerChange}
        onUpdateDocument={vi.fn()}
      />
    );
    return { onAnswerChange, select: screen.getByRole('combobox') as HTMLSelectElement };
  };

  it('does not look answered until an option is chosen', () => {
    const { select, onAnswerChange } = renderWith('');
    expect(select.selectedOptions[0].text).toBe('Оберіть варіант');
    fireEvent.change(select, { target: { value: '0,5%' } });
    expect(onAnswerChange).toHaveBeenCalledWith('q1', '0,5%');
  });

  it('keeps showing an answer that is no longer in the list', () => {
    expect(renderWith('3%').select.selectedOptions[0].text).toBe('3%');
  });
});

describe('FillingPanel: everything in one list', () => {
  const doc = {
    ...createBlankDocument(),
    clauses: [{ id: 'c', name: 'Ц', titleRu: 'Ц', contentRu: '[Товар], ціна [Ціна], [Місто], без [Товару]' } as any],
    customVariables: { Місто: 'м. Київ' },
    questionnaire: [{ id: 'q', label: 'Що продаємо?', type: 'text', value: '', affectsVariable: 'Товар' } as QuestionnaireAnswer],
  };

  it('shows questions, fields, details and parties together, each field once', () => {
    render(<FillingPanel document={doc} qaAnswers={{}} onAnswerChange={vi.fn()} onUpdateDocument={vi.fn()} />);
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Питання', 'Поля', 'Загальне', 'Сторони']);
    expect(screen.getByLabelText('Що продаємо?')).toBeTruthy();
    expect(screen.getByLabelText('Ціна')).toBeTruthy();
    expect(screen.queryByLabelText('Товару')).toBeNull(); // filled by the question
    expect(screen.getByTitle('Залишилося заповнити: 2').textContent).toContain('Сторони');
  });

  it('a filled field stays in the list, an emptied one is not filled again', () => {
    const onUpdate = vi.fn();
    const filled = { ...doc, customVariables: { Ціна: '5' } };
    render(<FillingPanel document={filled} qaAnswers={{}} onAnswerChange={vi.fn()} onUpdateDocument={onUpdate} />);
    const input = screen.getByLabelText('Ціна') as HTMLInputElement;
    expect(input.value).toBe('5');
    fireEvent.change(input, { target: { value: '' } });
    const emptied = onUpdate.mock.calls[0][0](filled);
    cleanup();
    render(<FillingPanel document={emptied} qaAnswers={{}} onAnswerChange={vi.fn()} onUpdateDocument={vi.fn()} />);
    expect((screen.getByLabelText('Ціна') as HTMLInputElement).value).toBe('');
  });

  it('a detail changed in the form replaces the value typed in the text', () => {
    const onUpdate = vi.fn();
    render(<FillingPanel document={doc} qaAnswers={{}} onAnswerChange={vi.fn()} onUpdateDocument={onUpdate} />);
    fireEvent.change(screen.getByLabelText('Місце укладення'), { target: { value: 'м. Львів' } });
    const next = onUpdate.mock.calls[0][0](doc);
    expect(next.city).toBe('м. Львів');
    expect(next.customVariables).toEqual({});
  });
});
