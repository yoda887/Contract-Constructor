import { describe, it, expect } from 'vitest';
import {
  parseCondition,
  validateCondition,
  evaluateConditionString,
  ConditionSyntaxError,
  type ConditionContext,
} from './conditionParser';
import { evaluateConditionExpression } from './variableResolver';
import type { ContractDocument } from '../types';

function ctx(vars: Record<string, string>, assigned: string[] = []): ConditionContext {
  return {
    resolve: (name) => vars[name.trim()],
    isAssigned: (name) => assigned.includes(name) || !!vars[name],
  };
}

const vars = {
  'Тип оплаты': 'Предоплата',
  'Сумма': '1 500,50',
  'ЭДО': 'да',
  'Санкции': 'нет',
  'Юрисдикция': 'Украина (Хозяйственный суд)',
  'Комментарий': 'a || b && c',
  include_edo: 'true',
};
const ev = (expr: string, v: Record<string, string> = vars) => evaluateConditionString(expr, ctx(v));

describe('conditionParser: comparisons (behaviour kept from the old evaluator)', () => {
  it('compares strings case-insensitively', () => {
    expect(ev("[Тип оплаты] == 'предоплата'")).toBe(true);
    expect(ev('[Тип оплаты] == "Отсрочка"')).toBe(false);
    expect(ev("[Тип оплаты] != 'Отсрочка'")).toBe(true);
  });

  it('compares numbers with spaces and decimal commas', () => {
    expect(ev('[Сумма] > 1000')).toBe(true);
    expect(ev('[Сумма] >= 1500,5')).toBe(true);
    expect(ev('[Сумма] < 1 000')).toBe(false);
    expect(ev('[Сумма] == 1500.50')).toBe(true);
  });

  it('maps да/нет, true/false, 1/0 and empty to booleans', () => {
    expect(ev("[ЭДО] == 'true'")).toBe(true);
    expect(ev('[ЭДО] == 1')).toBe(true);
    expect(ev("[Санкции] == 'false'")).toBe(true);
    expect(ev("[Не задана] == 'нет'")).toBe(true);
  });

  it('treats так/ні like да/нет, so templates written in either language keep working', () => {
    expect(ev("[ЭДО] == 'так'")).toBe(true);
    expect(ev("[Санкции] == 'ні'")).toBe(true);
    expect(ev("[X] == 'да'", { X: 'Так' })).toBe(true);
    expect(ev('[X]', { X: 'Ні' })).toBe(false);
    expect(ev('[X]', { X: 'так' })).toBe(true);
  });

  it('accepts a bare value with spaces and parentheses on the right', () => {
    expect(ev('[Юрисдикция] == Украина (Хозяйственный суд)')).toBe(true);
    expect(ev('[Юрисдикция] == Украина')).toBe(false);
  });

  it('compares two variables', () => {
    expect(ev('[Сумма] == [Сумма]')).toBe(true);
    expect(ev('[Тип оплаты] == [ЭДО]')).toBe(false);
  });

  it('treats "=" as an alias of "=="', () => {
    expect(ev("[Тип оплаты] = 'Предоплата'")).toBe(true);
  });
});

describe('conditionParser: truthiness and @assigned', () => {
  it('checks variable presence with [VAR] and bare names', () => {
    expect(ev('[ЭДО]')).toBe(true);
    expect(ev('[Санкции]')).toBe(false);
    expect(ev('[Не задана]')).toBe(false);
    expect(ev('include_edo')).toBe(true);
    expect(ev('Тип оплаты')).toBe(true);
  });

  it('supports @assigned with brackets and #', () => {
    const c = ctx({}, ['seller^company-name']);
    expect(evaluateConditionString('@assigned([seller^company-name])', c)).toBe(true);
    expect(evaluateConditionString('@assigned(#seller^company-name)', c)).toBe(true);
    expect(evaluateConditionString('@ASSIGNED(buyer^name)', c)).toBe(false);
  });
});

describe('conditionParser: logic, parentheses and negation (new)', () => {
  it('uses standard precedence: && binds tighter than ||', () => {
    expect(ev("[ЭДО] || [Санкции] && [Не задана]")).toBe(true);
    expect(ev("([ЭДО] || [Санкции]) && [Не задана]")).toBe(false);
  });

  it('supports parentheses produced by the XML importer', () => {
    expect(ev("([Тип оплаты] == 'Предоплата' && [ЭДО] == 'да')")).toBe(true);
    expect(ev("([Тип оплаты] == 'Отсрочка' || ([Сумма] > 1000 && [ЭДО]))")).toBe(true);
  });

  it('supports ! negation, including !(...) from the XML importer', () => {
    expect(ev('![Санкции]')).toBe(true);
    expect(ev("!([Тип оплаты] == 'Предоплата' && [ЭДО])")).toBe(false);
    expect(ev('!!include_edo')).toBe(true);
    expect(ev('!@assigned([Не задана])')).toBe(true);
  });

  it('does not split on && / || inside quotes or variable names', () => {
    expect(ev("[Комментарий] == 'a || b && c'")).toBe(true);
    const weird = { 'A || B': 'x' };
    expect(ev("[A || B] == 'x'", weird)).toBe(true);
  });

  it('handles a bare right-hand value inside parentheses', () => {
    expect(ev('([Сумма] > 1000) && ([Юрисдикция] == Украина (Хозяйственный суд))')).toBe(true);
  });
});

describe('conditionParser: syntax errors', () => {
  it.each([
    ['([ЭДО]', 'Не закрито дужку'],
    ['[ЭДО])', 'Зайва закривальна дужка'],
    ["[ЭДО] == 'да", 'Не закрито лапку'],
    ['[ЭДО == 1', 'Не закрито квадратну дужку'],
    ['[ЭДО] &&', 'Очікувалася умова'],
    ['[ЭДО] ==', 'Очікувалося значення'],
  ])('%s → %s', (expr, message) => {
    expect(() => parseCondition(expr)).toThrow(ConditionSyntaxError);
    expect(validateCondition(expr)).toContain(message);
  });

  it('evaluates malformed or empty conditions to false', () => {
    expect(ev('([ЭДО]')).toBe(false);
    expect(ev('')).toBe(false);
    expect(ev('   ')).toBe(false);
  });

  it('accepts valid and empty conditions in validateCondition', () => {
    expect(validateCondition("[A] == 'x' && !([B] || [C])")).toBeNull();
    expect(validateCondition('')).toBeNull();
  });

  it('limits nesting depth instead of overflowing the stack', () => {
    expect(validateCondition('('.repeat(500) + '[A]' + ')'.repeat(500))).toContain('вкладеність');
  });
});

describe('evaluateConditionExpression (integration with variableResolver)', () => {
  const doc = {
    partyA: { name: 'ООО Альфа' },
    partyB: { name: '' },
    customVariables: {},
    repeatingLists: { '#товары': ['Сталь'] },
  } as unknown as ContractDocument;

  it('resolves custom variables', () => {
    expect(evaluateConditionExpression("[Оплата] == 'Предоплата'", { 'Оплата': 'Предоплата' }, doc)).toBe(true);
  });

  it('checks party fields and repeating lists in @assigned', () => {
    expect(evaluateConditionExpression('@assigned(seller^name)', {}, doc)).toBe(true);
    expect(evaluateConditionExpression('@assigned(buyer^name)', {}, doc)).toBe(false);
    expect(evaluateConditionExpression('@assigned(#товары)', {}, doc)).toBe(true);
    expect(evaluateConditionExpression('@assigned(seller^name) && !@assigned(buyer^name)', {}, doc)).toBe(true);
  });
});
