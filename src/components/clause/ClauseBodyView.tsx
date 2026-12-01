import React from 'react';
import { blocks, parseLine, scanBrackets, placeholderLabel, ParsedTable, contractLineNumber } from '../../utils/clauseSyntax';

/**
 * Текст пункта так же, как в карточке Word-надстройки (template.html, formatBody):
 * номера жирным, уровни отступом, маркеры, таблицы, поля жёлтым, ссылки розовым.
 *
 * mode="view"   — карточка библиотеки;
 * mode="chips"  — предпросмотр вставки: поля кликабельны и показывают введённые значения.
 */
export interface ClauseBodyViewProps {
  text: string;
  mode?: 'view' | 'chips';
  highlight?: RegExp | null;
  values?: Record<string, string>;
  activeField?: string | null;
  onFieldClick?: (field: string) => void;
  /** Номер пункта в договоре: строки "1.", "1.1." получат "<номер>.1." */
  baseNumber?: string;
  /** У пункта показан заголовок (номера строк — вложенные: N.1.); без заголовка строки сами становятся пунктами */
  titled?: boolean;
  numbered?: boolean;
  bullets?: boolean;
  className?: string;
}

function withHighlight(text: string, re: RegExp | null | undefined, key: string): React.ReactNode {
  if (!re || !text) return text;
  const out: React.ReactNode[] = [];
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.substring(last, m.index));
    out.push(
      <span key={`${key}-h${i++}`} className="cb-hit">
        {m[0]}
      </span>
    );
    last = m.index + m[0].length;
    if (!m[0].length) re.lastIndex++;
  }
  if (!out.length) return text;
  if (last < text.length) out.push(text.substring(last));
  return out;
}

/** <b> <i> <u> <sup> -> элементы; остальное — текст. */
function formatTags(text: string, re: RegExp | null | undefined, key: string): React.ReactNode[] {
  const parts = text.split(/(<\/?(?:b|i|u|sup)>)/gi);
  const out: React.ReactNode[] = [];
  const st = { b: false, i: false, u: false, sup: false };
  parts.forEach((part, idx) => {
    if (!part) return;
    const tag = part.match(/^<(\/?)(b|i|u|sup)>$/i);
    if (tag) {
      (st as Record<string, boolean>)[tag[2].toLowerCase()] = !tag[1];
      return;
    }
    let node: React.ReactNode = withHighlight(part, re, `${key}-${idx}`);
    if (st.sup) node = <sup>{node}</sup>;
    if (st.u) node = <u>{node}</u>;
    if (st.i) node = <i>{node}</i>;
    if (st.b) node = <b>{node}</b>;
    out.push(<React.Fragment key={`${key}-${idx}`}>{node}</React.Fragment>);
  });
  return out;
}

export function renderInline(
  text: string,
  opts: Pick<ClauseBodyViewProps, 'mode' | 'highlight' | 'values' | 'activeField' | 'onFieldClick'>,
  key = 'i'
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  scanBrackets(text || '').forEach((sg, idx) => {
    const k = `${key}-${idx}`;
    if (sg.type === 'text') {
      out.push(...formatTags(sg.raw, opts.highlight, k));
      return;
    }
    if (sg.type === 'ref') {
      out.push(
        <span key={k} className="cb-ref" title="Перекрёстная ссылка">
          {sg.inner.replace(/^ref:\s*/i, '')}
        </span>
      );
      return;
    }
    const w = sg.inner.trim();
    if (!w) {
      out.push(sg.raw);
      return;
    }
    if (opts.mode === 'chips') {
      const v = opts.values?.[w];
      const filled = v !== undefined && v !== '' && v !== w;
      out.push(
        <span
          key={k}
          className={`cb-chip${filled ? ' filled' : ''}${opts.activeField === w ? ' active' : ''}`}
          onClick={opts.onFieldClick ? () => opts.onFieldClick!(w) : undefined}
          title={filled ? `Поле: ${placeholderLabel(w)}` : 'Нажмите, чтобы заполнить поле'}
        >
          {filled ? v : placeholderLabel(w)}
        </span>
      );
      return;
    }
    out.push(
      <span key={k} className="cb-placeholder">
        {withHighlight(placeholderLabel(w), opts.highlight, k)}
      </span>
    );
  });
  return out;
}

export const ClauseTableView: React.FC<{
  table: ParsedTable;
  render: (text: string, key: string) => React.ReactNode;
}> = ({ table, render }) => (
  <table className="cb-table">
    <tbody>
      {table.cells.map((row, r) => (
        <tr key={r}>
          {row.map((cell, c) =>
            cell.covered ? null : (
              <td key={c} colSpan={cell.colspan > 1 ? cell.colspan : undefined} rowSpan={cell.rowspan > 1 ? cell.rowspan : undefined}>
                {render(cell.text, `t${r}-${c}`)}
              </td>
            )
          )}
        </tr>
      ))}
    </tbody>
  </table>
);

export const ClauseBodyView: React.FC<ClauseBodyViewProps> = (props) => {
  const { text, numbered = true, bullets = false, baseNumber, titled = true, className } = props;
  if (!text) return null;
  const nodes: React.ReactNode[] = [];
  let lastNum = '';
  blocks(text).forEach((b, bi) => {
    if (b.type === 'table') {
      nodes.push(<ClauseTableView key={`tb${bi}`} table={b.table} render={(t, k) => renderInline(t, props, `${bi}-${k}`)} />);
      return;
    }
    const p = parseLine(b.line, lastNum, false, numbered);
    if (!p) return;
    if (p.rawNum && !p.isContinuation) lastNum = p.rawNum;
    let prefix = p.prefixText;
    let prefixCls = p.prefixType === 'bullet' ? 'cb-bullet-prefix' : 'cb-num-prefix';
    if (p.prefixType === 'number' && prefix) {
      if (bullets) {
        prefix = '•';
        prefixCls = 'cb-bullet-prefix';
      } else if (baseNumber) {
        prefix = contractLineNumber(p.rawNum, baseNumber, titled);
      }
    }
    nodes.push(
      <div key={`l${bi}`} className={`cb-line cb-lvl-${p.level}`}>
        {prefix ? <span className={prefixCls}>{prefix}</span> : null}
        {prefix ? ' ' : null}
        {renderInline(p.cleanText, props, `l${bi}`)}
      </div>
    );
  });
  return <div className={`cb-body${className ? ' ' + className : ''}`}>{nodes}</div>;
};
