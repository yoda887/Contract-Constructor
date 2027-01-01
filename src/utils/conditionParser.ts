/**
 * Parser and evaluator for clause conditions (conditionRule, enabledCondition, inline {IF ...}).
 *
 * Grammar (precedence from low to high):
 *   expr     := or
 *   or       := and ( "||" and )*
 *   and      := unary ( "&&" unary )*
 *   unary    := "!" unary | primary
 *   primary  := "(" expr ")"
 *             | "@assigned(" name ")"
 *             | operand [ compareOp rhs ]
 *   operand  := "[" name "]" | 'text' | "text" | bareName
 *   rhs      := "[" name "]" | 'text' | "text" | bareValue
 *   compareOp:= "==" | "!=" | ">=" | "<=" | ">" | "<" | "="   ("=" is an alias of "==")
 *
 * Compatibility notes (kept from the previous regex-based evaluator):
 * - A bare value on the right-hand side may contain spaces and balanced parentheses,
 *   e.g. `[Юрисдикция] == Украина (Хозяйственный суд)`.
 * - A bare name (without brackets) is a variable name, e.g. `include_edo`.
 * - Comparison rules (numbers, "да/нет" booleans, case-insensitive strings) are unchanged.
 *
 * New compared to the old evaluator:
 * - Parentheses and "!" negation (the XML importer produces `(a && b)` and `!(...)`).
 * - "&&" / "||" inside quoted strings or [variable names] no longer split the condition.
 * - Malformed conditions are reported as ConditionSyntaxError (and evaluate to false).
 */

export type CompareOp = '==' | '!=' | '>=' | '<=' | '>' | '<';

export type ConditionOperand =
  | { kind: 'var'; name: string }
  | { kind: 'literal'; value: string };

export type ConditionNode =
  | { type: 'or'; items: ConditionNode[] }
  | { type: 'and'; items: ConditionNode[] }
  | { type: 'not'; expr: ConditionNode }
  | { type: 'compare'; left: ConditionOperand; op: CompareOp; right: ConditionOperand }
  | { type: 'truthy'; operand: ConditionOperand }
  | { type: 'assigned'; name: string };

export interface ConditionContext {
  /** Returns the current value of a variable, or undefined if it is not set. */
  resolve: (name: string) => string | undefined;
  /** Clause9 @assigned(name): true if the variable / concept field has a value. */
  isAssigned: (name: string) => boolean;
}

export class ConditionSyntaxError extends Error {
  constructor(message: string, public readonly position: number) {
    super(`${message} (позиція ${position + 1})`);
    this.name = 'ConditionSyntaxError';
  }
}

const MAX_DEPTH = 100;

class Parser {
  private i = 0;
  private depth = 0;

  constructor(private readonly s: string) {}

  parse(): ConditionNode {
    const node = this.parseOr();
    this.skipWs();
    if (this.i < this.s.length) {
      const ch = this.s[this.i];
      throw new ConditionSyntaxError(
        ch === ')' ? 'Зайва закривальна дужка' : `Неочікуваний текст «${this.s.slice(this.i, this.i + 20)}»`,
        this.i
      );
    }
    return node;
  }

  private skipWs() {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }

  private startsWith(str: string): boolean {
    return this.s.startsWith(str, this.i);
  }

  private enter() {
    if (++this.depth > MAX_DEPTH) {
      throw new ConditionSyntaxError('Надто глибока вкладеність умови', this.i);
    }
  }

  private parseOr(): ConditionNode {
    const items = [this.parseAnd()];
    for (;;) {
      this.skipWs();
      if (!this.startsWith('||')) break;
      this.i += 2;
      items.push(this.parseAnd());
    }
    return items.length === 1 ? items[0] : { type: 'or', items };
  }

  private parseAnd(): ConditionNode {
    const items = [this.parseUnary()];
    for (;;) {
      this.skipWs();
      if (!this.startsWith('&&')) break;
      this.i += 2;
      items.push(this.parseUnary());
    }
    return items.length === 1 ? items[0] : { type: 'and', items };
  }

  private parseUnary(): ConditionNode {
    this.skipWs();
    if (this.startsWith('!') && !this.startsWith('!=')) {
      this.i++;
      this.enter();
      const expr = this.parseUnary();
      this.depth--;
      return { type: 'not', expr };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ConditionNode {
    this.skipWs();
    if (this.i >= this.s.length) {
      throw new ConditionSyntaxError('Очікувалася умова', this.i);
    }

    if (this.startsWith('(')) {
      const openAt = this.i;
      this.i++;
      this.enter();
      const expr = this.parseOr();
      this.depth--;
      this.skipWs();
      if (!this.startsWith(')')) {
        throw new ConditionSyntaxError('Не закрито дужку', openAt);
      }
      this.i++;
      return expr;
    }

    const assigned = /^@assigned\(([^)]*)\)/i.exec(this.s.slice(this.i));
    if (assigned) {
      this.i += assigned[0].length;
      let name = assigned[1].trim();
      if (name.startsWith('[') && name.endsWith(']')) name = name.slice(1, -1);
      if (name.startsWith('#')) name = name.slice(1);
      return { type: 'assigned', name };
    }

    const left = this.parseOperand(false);
    this.skipWs();
    const op = this.readCompareOp();
    if (!op) {
      return { type: 'truthy', operand: left };
    }
    const right = this.parseOperand(true);
    return { type: 'compare', left, op, right };
  }

  private readCompareOp(): CompareOp | null {
    for (const op of ['==', '!=', '>=', '<='] as const) {
      if (this.startsWith(op)) {
        this.i += 2;
        return op;
      }
    }
    const ch = this.s[this.i];
    if (ch === '>' || ch === '<') {
      this.i++;
      return ch;
    }
    if (ch === '=') {
      this.i++;
      return '==';
    }
    return null;
  }

  private parseOperand(isRhs: boolean): ConditionOperand {
    this.skipWs();
    const start = this.i;
    const ch = this.s[this.i];

    if (ch === '[') {
      const end = this.s.indexOf(']', this.i + 1);
      if (end < 0) throw new ConditionSyntaxError('Не закрито квадратну дужку «[»', start);
      this.i = end + 1;
      return { kind: 'var', name: this.s.slice(start + 1, end) };
    }

    if (ch === "'" || ch === '"') {
      const end = this.s.indexOf(ch, this.i + 1);
      if (end < 0) throw new ConditionSyntaxError('Не закрито лапку', start);
      this.i = end + 1;
      return { kind: 'literal', value: this.s.slice(start + 1, end) };
    }

    return isRhs ? this.readBareValue() : this.readBareName();
  }

  /** Bare variable name on the left: stops at operators, parentheses, brackets and quotes. */
  private readBareName(): ConditionOperand {
    const start = this.i;
    while (this.i < this.s.length) {
      const ch = this.s[this.i];
      if ('()[]"\'=<>!'.includes(ch) || this.startsWith('&&') || this.startsWith('||')) break;
      this.i++;
    }
    const name = this.s.slice(start, this.i).trim();
    if (!name) {
      throw new ConditionSyntaxError('Очікувалася змінна, наприклад [Змінна]', start);
    }
    return { kind: 'var', name };
  }

  /**
   * Bare value on the right of a comparison: everything up to the next top-level
   * "&&" / "||" or an unmatched ")" (which belongs to an outer group).
   */
  private readBareValue(): ConditionOperand {
    const start = this.i;
    let parens = 0;
    while (this.i < this.s.length) {
      if (this.startsWith('&&') || this.startsWith('||')) break;
      const ch = this.s[this.i];
      if (ch === '(') parens++;
      if (ch === ')') {
        if (parens === 0) break;
        parens--;
      }
      this.i++;
    }
    const value = this.s.slice(start, this.i).trim();
    if (!value) {
      throw new ConditionSyntaxError('Очікувалося значення для порівняння', start);
    }
    return { kind: 'literal', value };
  }
}

export function parseCondition(source: string): ConditionNode {
  return new Parser(source).parse();
}

/** Returns a human-readable syntax error, or null if the condition is valid (empty counts as valid). */
export function validateCondition(source: string): string | null {
  if (!source || !source.trim()) return null;
  try {
    parseCondition(source);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

const BOOL_TRUE = ['true', 'так', 'да', '1', 'yes'];
const BOOL_FALSE = ['false', 'ні', 'нет', '0', 'no', ''];
const FALSY_VALUES = ['', 'false', 'ні', 'нет', '0'];

function operandValue(operand: ConditionOperand, ctx: ConditionContext): string {
  if (operand.kind === 'literal') return operand.value;
  return ctx.resolve(operand.name) || '';
}

function toNumber(value: string): number {
  return parseFloat(value.replace(/\s/g, '').replace(',', '.'));
}

export function compareValues(leftRaw: string, op: CompareOp, rightRaw: string): boolean {
  const numLeft = toNumber(String(leftRaw));
  const numRight = toNumber(String(rightRaw));
  if (!isNaN(numLeft) && !isNaN(numRight)) {
    switch (op) {
      case '==': return numLeft === numRight;
      case '!=': return numLeft !== numRight;
      case '>': return numLeft > numRight;
      case '<': return numLeft < numRight;
      case '>=': return numLeft >= numRight;
      case '<=': return numLeft <= numRight;
    }
  }

  const left = String(leftRaw).trim().toLowerCase();
  const right = String(rightRaw).trim().toLowerCase();

  // Boolean-like values ("так"/"ні", "да"/"нет", "true"/"false", "1"/"0", empty) compare as booleans.
  // Kept exactly as in the previous evaluator: ordering operators behave like "!=" here.
  const isBool = (s: string) => BOOL_TRUE.includes(s) || BOOL_FALSE.includes(s);
  if (isBool(left) && isBool(right)) {
    const equal = BOOL_TRUE.includes(left) === BOOL_TRUE.includes(right);
    return op === '==' ? equal : !equal;
  }

  switch (op) {
    case '==': return left === right;
    case '!=': return left !== right;
    case '>': return left > right;
    case '<': return left < right;
    case '>=': return left >= right;
    case '<=': return left <= right;
  }
}

export function evaluateCondition(node: ConditionNode, ctx: ConditionContext): boolean {
  switch (node.type) {
    case 'or':
      return node.items.some((item) => evaluateCondition(item, ctx));
    case 'and':
      return node.items.every((item) => evaluateCondition(item, ctx));
    case 'not':
      return !evaluateCondition(node.expr, ctx);
    case 'assigned':
      return ctx.isAssigned(node.name);
    case 'truthy': {
      const value = operandValue(node.operand, ctx).toString().trim().toLowerCase();
      return !FALSY_VALUES.includes(value);
    }
    case 'compare':
      return compareValues(operandValue(node.left, ctx), node.op, operandValue(node.right, ctx));
  }
}

const reportedSyntaxErrors = new Set<string>();

/**
 * Parses and evaluates a condition string. Empty or malformed conditions evaluate to false;
 * each malformed condition is reported to the console once.
 */
export function evaluateConditionString(source: string, ctx: ConditionContext): boolean {
  if (!source || !source.trim()) return false;
  let node: ConditionNode;
  try {
    node = parseCondition(source);
  } catch (err) {
    if (!reportedSyntaxErrors.has(source)) {
      reportedSyntaxErrors.add(source);
      console.warn(`Некоректна умова «${source}»:`, err instanceof Error ? err.message : err);
    }
    return false;
  }
  return evaluateCondition(node, ctx);
}
