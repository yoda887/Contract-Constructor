// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QuestionnaireStepperView } from './QuestionnaireStepperView';
import { createBlankDocument } from '../../hooks/contract/contractHelpers';
import type { QuestionnaireAnswer } from '../../types';

afterEach(() => cleanup());

describe('QuestionnaireStepperView: choice question', () => {
  const question = { id: 'q1', label: 'Пеня?', type: 'select', value: '', options: ['0,5%', '1%'] } as QuestionnaireAnswer;
  const renderWith = (answer: unknown) => {
    const onAnswerChange = vi.fn();
    render(
      <QuestionnaireStepperView
        document={{ ...createBlankDocument(), questionnaire: [question] }}
        questionnaire={[question]}
        qaAnswers={{ q1: answer }}
        onAnswerChange={onAnswerChange}
        onUpdateDocument={vi.fn()}
        step={2}
        onGoToStep={vi.fn()}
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
