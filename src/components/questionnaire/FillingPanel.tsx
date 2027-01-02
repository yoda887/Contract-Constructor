import React, { useId, useRef } from 'react';
import { AlertTriangle, Check, RefreshCw } from 'lucide-react';
import { ContractDocument, QuestionnaireAnswer } from '../../types';
import { alignPartyVariablesWithPreamble } from '../../utils/variableResolver';
import { extractClauseVariablesFromClause, isQuestionFieldMissing, isSameField, normalizeVariableRef } from '../../utils/clauseFields';
import { dropOutdatedFieldValues, setFieldValue } from '../../utils/contractFields';
import { countUnfilled, fieldsToFill, isOwnValue, type FillingSection } from '../../utils/fillingProgress';
import { emitVariableHover } from '../../utils/variableHover';
import { PartyForm } from '../common/PartyForm';

interface FillingPanelProps {
  document: ContractDocument;
  qaAnswers: Record<string, any>;
  onAnswerChange: (questionId: string, val: any) => void;
  onUpdateDocument: React.Dispatch<React.SetStateAction<ContractDocument>>;
  showToast?: (msg: string) => void;
  /** Trying the questionnaire out in the constructor: shows what each question is linked to. */
  isTrial?: boolean;
}

const INPUT =
  'w-full h-10 bg-white border border-[#D5DCE6] rounded-lg px-3 text-[13.5px] text-[#111827] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12';
const LABEL = 'block text-[13px] font-medium text-[#334155] mb-1.5';

/** Lights the field up in the contract; with `scroll` also brings it into view. */
function pointAtField(name: string, on: boolean, scroll = false) {
  emitVariableHover(name, on);
  if (!on || !scroll) return;
  const pane = window.document.querySelector<HTMLElement>('[data-paper-scroll]');
  const field = [...(pane?.querySelectorAll<HTMLElement>('[data-field]') ?? [])].find((el) => isSameField(el.dataset.field!, name));
  if (!pane || !field) return;
  const box = pane.getBoundingClientRect();
  const at = field.getBoundingClientRect();
  if (at.top < box.top + 40 || at.bottom > box.bottom - 80) {
    pane.scrollBy({ top: at.top - box.top - box.height / 3, behavior: 'smooth' });
  }
}

/** Hovering or focusing what is inside points at the field in the contract. */
const pointsAt = (name?: string) =>
  name
    ? {
        onMouseEnter: () => pointAtField(name, true),
        onMouseLeave: () => pointAtField(name, false),
        onFocus: () => pointAtField(name, true, true),
        onBlur: () => pointAtField(name, false),
      }
    : {};

const QuestionInput: React.FC<{
  id: string;
  question: QuestionnaireAnswer;
  answer: any;
  onChange: (value: any) => void;
}> = ({ id, question: q, answer, onChange }) => {
  switch (q.type) {
    case 'boolean':
      return (
        <div className="flex items-center gap-3">
          <button
            id={id}
            type="button"
            role="switch"
            aria-checked={Boolean(answer)}
            onClick={() => onChange(!answer)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${answer ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'}`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform mt-0.5 ${
                answer ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
          <span className="text-[13px] text-slate-600">{answer ? 'Так' : 'Ні'}</span>
        </div>
      );
    case 'select':
      return (
        <select id={id} value={answer ?? ''} onChange={(e) => onChange(e.target.value)} className={INPUT}>
          <option value="">Оберіть варіант</option>
          {/* an answer that is not in the list any more stays visible */}
          {answer && !q.options?.includes(String(answer)) && <option value={answer}>{answer}</option>}
          {q.options?.map((opt, i) => <option key={i} value={opt}>{opt}</option>)}
        </select>
      );
    case 'number':
      return (
        <input
          id={id} type="number" step="any" value={answer ?? ''} className={`${INPUT} tabular-nums`}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        />
      );
    default:
      return (
        <input
          id={id} type={q.type === 'date' ? 'date' : 'text'} value={answer ?? ''} className={INPUT}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
};

/** Everything to fill in, in one list: questions, fields of the text, contract details and parties. */
export const FillingPanel: React.FC<FillingPanelProps> = ({
  document, qaAnswers, onAnswerChange, onUpdateDocument, showToast, isTrial,
}) => {
  const uid = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const unfilled = countUnfilled(document, qaAnswers);
  const fields = fieldsToFill(document);
  const textFields = isTrial ? [...new Set(document.clauses.flatMap(extractClauseVariablesFromClause))] : [];

  /** Contract details and parties; a value typed for the same field in the text gives way to the new one. */
  const updateDetails = (change: (prev: ContractDocument) => Partial<ContractDocument>) =>
    onUpdateDocument((prev) => dropOutdatedFieldValues(prev, { ...prev, ...change(prev) }));

  const changeNumber = (number: string) =>
    updateDetails((prev) => {
      let base = prev.title || 'Договір';
      const sign = base.indexOf('№');
      if (sign !== -1) base = base.substring(0, sign).trim();
      else if (prev.number && base.includes(prev.number)) base = base.replace(prev.number, '').trim();
      return { number, title: number ? `${base} № ${number}` : base };
    });

  const syncParties = () => {
    onUpdateDocument((prev) => ({ ...prev, customVariables: alignPartyVariablesWithPreamble(prev) }));
    showToast?.('Назви сторін приведено у відповідність до преамбули');
  };

  const detail = (key: 'title' | 'number' | 'date' | 'city', label: string, field: string, placeholder: string) => (
    <div {...pointsAt(field)}>
      <label htmlFor={`${uid}-${key}`} className={LABEL}>{label}</label>
      <input
        id={`${uid}-${key}`}
        type="text"
        value={document[key] || ''}
        onChange={(e) => {
          const { value } = e.target;
          if (key === 'number') changeNumber(value);
          else updateDetails(() => ({ [key]: value }));
        }}
        placeholder={placeholder}
        className={INPUT}
      />
    </div>
  );

  const sections: Array<{ id: FillingSection; label: string; action?: React.ReactNode; body: React.ReactNode }> = [];

  if (document.questionnaire.length > 0) {
    sections.push({
      id: 'questions',
      label: 'Питання',
      body: document.questionnaire.map((q) => (
        <div key={q.id} {...pointsAt(q.affectsVariable)}>
          <label htmlFor={`${uid}-q-${q.id}`} className={LABEL}>{q.label}</label>
          <QuestionInput
            id={`${uid}-q-${q.id}`}
            question={q}
            answer={qaAnswers[q.id]}
            onChange={(value) => onAnswerChange(q.id, value)}
          />
          {isTrial && q.affectsVariable && (
            <p className="mt-1 text-[12px] text-slate-500 flex items-center flex-wrap gap-x-2">
              <span>Поле: {normalizeVariableRef(q.affectsVariable)}</span>
              {isQuestionFieldMissing(q, textFields) && (
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  такого поля немає в тексті
                </span>
              )}
            </p>
          )}
        </div>
      )),
    });
  }

  if (fields.length > 0) {
    sections.push({
      id: 'fields',
      label: 'Поля',
      body: fields.map((v) => (
        <div key={v.key} {...pointsAt(v.key)}>
          <label htmlFor={`${uid}-f-${v.key}`} className={LABEL}>{v.key}</label>
          <input
            id={`${uid}-f-${v.key}`}
            type="text"
            value={v.currentValue}
            placeholder={isOwnValue(v.key) ? v.key : undefined}
            onChange={(e) => {
              const { value } = e.target;
              onUpdateDocument((prev) => setFieldValue(prev, v.key, value));
            }}
            className={INPUT}
          />
        </div>
      )),
    });
  }

  sections.push(
    {
      id: 'general',
      label: 'Загальне',
      body: (
        <>
          {detail('title', 'Назва договору', 'Назва договору', 'Договір поставки')}
          <div className="grid grid-cols-2 gap-3">
            {detail('number', 'Номер', 'Номер договору', '15/2027')}
            {detail('date', 'Дата', 'Дата договору', '16 травня 2027 р.')}
          </div>
          {detail('city', 'Місце укладення', 'Місто', 'м. Київ')}
        </>
      ),
    },
    {
      id: 'parties',
      label: 'Сторони',
      action: (
        <button
          type="button"
          onClick={syncParties}
          title="Підставити назви сторін у всі пункти так, як у преамбулі"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#2563EB] hover:underline cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Синхронізувати
        </button>
      ),
      body: (['partyA', 'partyB'] as const).map((key) => (
        <fieldset key={key} className="min-w-0">
          <legend className="text-[13.5px] font-semibold text-[#111827] mb-2.5">
            {key === 'partyA' ? 'Сторона А' : 'Сторона Б'}{document[key].role ? `: ${document[key].role}` : ''}
          </legend>
          <PartyForm
            party={document[key]}
            onChange={(party) => updateDetails(() => ({ [key]: party }))}
            colorTheme={key === 'partyA' ? 'blue' : 'emerald'}
          />
        </fieldset>
      )),
    }
  );

  const goTo = (id: FillingSection) => {
    const pane = scrollRef.current;
    const target = pane?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (pane && target) pane.scrollTo({ top: target.offsetTop, behavior: 'smooth' });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <nav aria-label="Розділи анкети" className="flex gap-1 px-3 py-2 border-b border-[#E6EAF0] overflow-x-auto shrink-0">
        {sections.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => goTo(id)}
            title={unfilled[id] === 0 ? 'Заповнено' : `Залишилося заповнити: ${unfilled[id]}`}
            className="h-8 px-2.5 rounded-lg text-[13px] font-medium text-slate-600 hover:bg-[#F1F5F9] hover:text-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {label}
            {unfilled[id] === 0
              ? <Check className="w-3.5 h-3.5 text-[#059669]" />
              : <span className="text-[12px] tabular-nums text-amber-700">{unfilled[id]}</span>}
          </button>
        ))}
      </nav>
      <div ref={scrollRef} className="relative flex-1 min-h-0 overflow-y-auto">
        {sections.map(({ id, label, action, body }) => (
          <section key={id} data-section={id} aria-label={label} className="px-4 sm:px-5 py-5 border-b border-[#EEF2F6] last:border-b-0">
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <h2 className="text-[15px] font-bold text-[#111827]">{label}</h2>
              {action}
            </div>
            <div className="space-y-4">{body}</div>
          </section>
        ))}
      </div>
    </div>
  );
};
