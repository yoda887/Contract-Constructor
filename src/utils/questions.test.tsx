// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup, screen } from '@testing-library/react';
import { answerFromText, buildQuestion, parseQuestionOptions } from './questions';
import { escapeRegExp } from './regex';
import { ClauseQuestionsModal } from '../components/modals/ClauseQuestionsModal';
import { TemplateClauseEditor } from '../components/constructor/TemplateClauseEditor';
import { evaluateConditionExpression } from './variableResolver';
import type { ContractDocument, QuestionnaireAnswer } from '../types';

afterEach(() => cleanup());

describe('buildQuestion', () => {
  it('keeps the variable name as typed and leaves a yes/no question unanswered', () => {
    const q = buildQuestion({ label: '  Есть аванс? ', type: 'boolean', affectsVariable: '[Аванс]' });
    expect(q).toMatchObject({ label: 'Есть аванс?', type: 'boolean', affectsVariable: 'Аванс' });
    expect(q.value).toBeUndefined();
    expect(q.id).toMatch(/^q-\d+$/);
  });
  it('gives text questions an empty answer and parses select options', () => {
    expect(buildQuestion({ label: 'Сумма', affectsVariable: '' })).toMatchObject({ type: 'text', value: '', affectsVariable: undefined });
    expect(buildQuestion({ label: 'Доля', type: 'select', options: '0,5%\n \n30% \n30%' }).options).toEqual(['0,5%', '30%']);
    expect(buildQuestion({ label: 'Доля', type: 'text', options: 'a\nb' }).options).toBeUndefined();
    expect(parseQuestionOptions(undefined)).toEqual([]);
  });
  it('keeps the id and the answer when editing, unless the type changes', () => {
    const prev: QuestionnaireAnswer = { id: 'q_1', label: 'Аванс?', type: 'boolean', value: true, affectsVariable: 'АВАНС' };
    expect(buildQuestion({ label: 'Есть аванс?', type: 'boolean', affectsVariable: 'АВАНС' }, prev)).toMatchObject({ id: 'q_1', value: true });
    expect(buildQuestion({ label: 'Сумма аванса', type: 'number', affectsVariable: 'АВАНС' }, prev)).toMatchObject({ id: 'q_1', value: '' });
  });
});

it('escapeRegExp escapes pattern characters', () => {
  expect(new RegExp(escapeRegExp('[a.b](c)*')).test('x[a.b](c)*y')).toBe(true);
});

it('variable lookups ignore case, so names can be kept as typed', () => {
  expect(evaluateConditionExpression("[Аванс] == 'да'", { 'АВАНС': 'да' })).toBe(true);
  expect(evaluateConditionExpression("[АВАНС] == 'да'", { 'Аванс': 'да' })).toBe(true);
});

describe('ClauseQuestionsModal', () => {
  it('creates questions the same way as the template editor', () => {
    const onSave = vi.fn();
    render(<ClauseQuestionsModal isOpen onClose={() => {}} questions={[]} availableVariables={['Аванс']} onSave={onSave} />);
    fireEvent.change(screen.getByPlaceholderText(/розмір неустойки/), { target: { value: 'Есть аванс?' } });
    fireEvent.change(screen.getByPlaceholderText('наприклад: 0,5'), { target: { value: '[Аванс]' } });
    fireEvent.change(screen.getByDisplayValue('Текст'), { target: { value: 'boolean' } });
    fireEvent.click(screen.getByText('Додати питання до списку'));
    fireEvent.click(screen.getByText(/Зберегти|Застосувати/));
    const [saved] = onSave.mock.calls[0][0];
    expect(saved).toMatchObject({ label: 'Есть аванс?', type: 'boolean', affectsVariable: 'Аванс' });
    expect(saved.value).toBeUndefined();
  });

  it('a new choice question needs options, one per line', () => {
    const onSave = vi.fn();
    render(<ClauseQuestionsModal isOpen onClose={() => {}} questions={[]} onSave={onSave} />);
    fireEvent.change(screen.getByPlaceholderText(/розмір неустойки/), { target: { value: 'Пеня?' } });
    fireEvent.change(screen.getByDisplayValue('Текст'), { target: { value: 'select' } });
    const add = screen.getByText('Додати питання до списку').closest('button')!;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Варіанти відповіді/), { target: { value: '0,5%\n1%\n' } });
    fireEvent.click(add);
    fireEvent.click(screen.getByText('Зберегти питання'));
    expect(onSave.mock.calls[0][0]).toMatchObject([{ label: 'Пеня?', type: 'select', value: '', options: ['0,5%', '1%'] }]);
  });

  it('turns an existing question into a choice and edits its options', () => {
    const onSave = vi.fn();
    const question = { id: 'q1', label: 'Пеня?', type: 'text', value: '1%', affectsVariable: 'Пеня', affectsClauseId: 'c9' } as QuestionnaireAnswer;
    render(<ClauseQuestionsModal isOpen onClose={() => {}} questions={[question]} availableVariables={['Пеня']} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText('Тип відповіді: Пеня?'), { target: { value: 'select' } });
    expect(screen.getByText(/Додайте хоча б один варіант/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Варіанти відповіді/), { target: { value: '0,5%\n\n1%' } });
    expect(screen.queryByText(/Додайте хоча б один варіант/)).toBeNull();
    fireEvent.click(screen.getByText('Зберегти питання'));
    expect(onSave.mock.calls[0][0]).toEqual([{ ...question, type: 'select', value: '', options: ['0,5%', '1%'] }]);
  });
});

describe('TemplateClauseEditor', () => {
  const makeDoc = (): ContractDocument => ({
    id: 'd', title: 'Д', number: '', date: '', city: '',
    partyA: { name: '', role: 'Поставщик' } as any, partyB: { name: '', role: 'Покупатель' } as any,
    clauses: [{ id: 'c1', name: 'Оплата', titleRu: 'Оплата', titleEn: '', contentRu: 'Аванс [Аванс] и [аванс].', contentEn: '',
      questions: [{ id: 'q_1', label: 'Аванс?', type: 'boolean', value: true, affectsVariable: 'АВАНС' }] } as any],
    customVariables: { 'Аванс': '10' }, questionnaire: [],
  } as any);
  const renderEditor = (doc: ContractDocument, onUpdate = vi.fn()) => {
    render(<TemplateClauseEditor document={doc} template={{ id: 't', name: 'Т', category: '', description: '', partyARole: '', partyBRole: '', clauseIds: [], questionnaire: [] }} onTemplateChange={() => {}} onUpdateDocument={onUpdate} onEditClause={() => {}} onSwitchToLibrary={() => {}} />);
    return onUpdate;
  };

  it('adds a question with the variable as typed and no preset answer', () => {
    const onUpdate = renderEditor(makeDoc());
    fireEvent.click(screen.getByText('Питання'));
    fireEvent.change(screen.getByPlaceholderText(/попередньої оплати/), { target: { value: 'Сумма аванса?' } });
    fireEvent.change(screen.getByPlaceholderText('АВАНС_СУМА'), { target: { value: 'Сумма аванса' } });
    fireEvent.click(screen.getByText('Додати питання до шаблону'));
    const doc = onUpdate.mock.calls[0][0] as ContractDocument;
    expect(doc.questionnaire.at(-1)).toMatchObject({ label: 'Сумма аванса?', type: 'text', value: '', affectsVariable: 'Сумма аванса' });
  });

  it('keeps the answer when a question is edited', () => {
    const onUpdate = renderEditor(makeDoc());
    fireEvent.click(screen.getByText('Питання'));
    const editButtons = Array.from(document.querySelectorAll('button')).filter((b) => b.title === 'Редагувати питання');
    fireEvent.click(editButtons.at(-1)!);
    fireEvent.click(screen.getByText('Зберегти'));
    const doc = onUpdate.mock.calls[0][0] as ContractDocument;
    expect(doc.clauses[0].questions![0]).toMatchObject({ id: 'q_1', value: true });
  });

  it('renames a variable everywhere regardless of case', () => {
    const onUpdate = renderEditor(makeDoc());
    fireEvent.click(screen.getByText('Поля'));
    fireEvent.click(screen.getAllByText('Уніфікувати / Змінити')[0]);
    fireEvent.change(screen.getByPlaceholderText('ПЕРЕДОПЛАТА_СУМА'), { target: { value: 'Предоплата' } });
    fireEvent.click(screen.getByText('Застосувати до всього шаблону'));
    const doc = onUpdate.mock.calls[0][0] as ContractDocument;
    expect(doc.clauses[0].contentRu).toBe('Аванс [Предоплата] и [Предоплата].');
    expect(doc.clauses[0].questions![0].affectsVariable).toBe('Предоплата');
    expect(doc.customVariables).toEqual({ 'Предоплата': '10' });
  });
});

describe('answerFromText', () => {
  const as = (type: string, text: string) => answerFromText({ id: 'q', label: '', type } as any, text);
  it('converts a field value to the type of the question', () => {
    expect(as('number', '0,5')).toBe(0.5);
    expect(as('number', '1 500')).toBe(1500);
    expect(as('number', 'за домовленістю')).toBe('');
    expect(as('boolean', 'Так')).toBe(true);
    expect(as('boolean', 'ні')).toBe(false);
    expect(as('text', '0,5')).toBe('0,5');
  });
});
