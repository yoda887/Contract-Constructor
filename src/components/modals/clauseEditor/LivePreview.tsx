import React from 'react';
import { ClauseLineNumberingOptions, numberClauseLines } from '../../../utils/numbering';
import { isTableLine } from '../../../utils/clauseSyntax';

/**
 * Highlighted overlay shown under the body textarea: [variables], {IF}/{ELSE}/{ENDIF},
 * formatting tags and column separators are coloured, and each line has the number it gets
 * in the contract. It must align with the textarea line for line; it also sets its height.
 */
// Helper to parse line text into formatted JSX elements (yellow highlight for variables & HTML tags)
// Ensures exact 1:1 font metrics and zero horizontal padding so that the overlay aligns pixel-for-pixel with the textarea
function renderPreviewLineContent(lineText: string, isTable = false) {
  // Regex splits variables [...], DSL condition tags {...}, and formatting tags <b>, <i>, <u>, <sup>, etc.
  const parts = lineText.split(/(\{[^}]+\}|\[[^\]]+\]|<\/?b>|<\/?i>|<\/?u>|<\/?sup>|<\/?del>|<\/?s>)/gi);

  return parts.map((part, index) => {
    if (!part) return null;

    if (part.startsWith('[') && part.endsWith(']')) {
      const varInner = part.slice(1, -1);
      const isRef = varInner.toLowerCase().startsWith('ref:');
      return (
        <span
          key={`var-${index}`}
          style={{
            background: isRef ? '#eef4ff' : '#fef08a',
            color: isRef ? '#1d4ed8' : '#854d0e',
            fontWeight: 'inherit',
            fontFamily: 'inherit',
            fontSize: 'inherit',
            lineHeight: 'inherit',
            letterSpacing: 'inherit',
            padding: 0,
            margin: 0,
            border: 'none',
            borderRadius: 0,
            display: 'inline'
          }}
        >
          {part}
        </span>
      );
    }

    if (part.startsWith('{') && part.endsWith('}')) {
      const isIf = part.toUpperCase().startsWith('{IF');
      const isElse = part.toUpperCase() === '{ELSE}';
      const isEndIf = part.toUpperCase() === '{ENDIF}';

      if (isIf || isElse || isEndIf) {
        return (
          <span
            key={`dsl-${index}`}
            style={{
              background: isElse ? '#fef3c7' : '#f3e8ff',
              color: isElse ? '#92400e' : '#6b21a8',
              fontWeight: 'inherit',
              fontFamily: 'inherit',
              fontSize: 'inherit',
              lineHeight: 'inherit',
              letterSpacing: 'inherit',
              padding: 0,
              margin: 0,
              border: 'none',
              borderRadius: 0,
              display: 'inline'
            }}
          >
            {part}
          </span>
        );
      }
    }

    if (/^<\/?(b|i|u|sup|del|s)>$/i.test(part)) {
      return (
        <span
          key={`tag-${index}`}
          style={{
            color: '#94a3b8',
            fontWeight: 'inherit',
            fontFamily: 'inherit',
            fontSize: 'inherit',
            lineHeight: 'inherit',
            padding: 0,
            margin: 0,
            border: 'none',
            borderRadius: 0,
            display: 'inline'
          }}
        >
          {part}
        </span>
      );
    }

    if (isTable) {
      return part.split(/(\|)/).map((piece, i) => (
        <span key={`cell-${index}-${i}`} style={piece === '|' ? { color: '#2563eb' } : undefined}>{piece}</span>
      ));
    }
    return <span key={`txt-${index}`}>{part}</span>;
  });
}

export const LivePreview: React.FC<{ text: string; numbering: ClauseLineNumberingOptions }> = ({ text, numbering }) => (
  <>
    {numberClauseLines(text, numbering).map(({ raw, number, isClauseLine }, idx) => {
      // The first line of an untitled clause has the clause's own number, even if it is a list item or a table
      const shownNumber = number || (isClauseLine ? numbering.clauseNum.replace(/\.$/, '') : '');
      return (
      <div key={idx} className={`preview-line ${isTableLine(raw) ? 'is-table' : ''}`}>
        {shownNumber && <span className="preview-number">{shownNumber}</span>}
        {raw === '' ? <br /> : /^(={3,}|\|{3,})$/.test(raw.trim()) ? (
          <span style={{ color: '#4f46e5', background: '#e0e7ff' }}>{raw}</span>
        ) : renderPreviewLineContent(raw, isTableLine(raw))}
      </div>
      );
    })}
  </>
);
