import React from 'react';

/**
 * Highlighted overlay shown under the body textarea in the "С подсветкой" mode:
 * [variables], {IF}/{ELSE}/{ENDIF}, formatting tags and column separators are coloured,
 * and tab-indented lines get outline levels. It must align with the textarea line for line.
 */
// Helper to parse line text into formatted JSX elements (yellow highlight for variables & HTML tags)
// Ensures exact 1:1 font metrics and zero horizontal padding so that the overlay aligns pixel-for-pixel with the textarea
function renderPreviewLineContent(lineText: string) {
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
            background: isRef ? '#e0f2fe' : '#fef08a',
            color: isRef ? '#0369a1' : '#854d0e',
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

    return <span key={`txt-${index}`}>{part}</span>;
  });
}

// Render the entire Live Preview overlay layer with auto outline levels matching textarea line-for-line
function renderLivePreview(textValue: string) {
  if (!textValue) {
    return <div className="preview-line level-1"><br /></div>;
  }

  const lines = textValue.split('\n');

  return lines.map((rawLine, idx) => {
    if (rawLine.replace(/^\s+|\s+$/g, '') === '') {
      return (
        <div key={idx} className="preview-line level-1">
          <br />
        </div>
      );
    }

    const trimmed = rawLine.trim();
    const isDelimiter = trimmed === '===' || trimmed === '|||' || /^={3,}$/.test(trimmed) || /^\|{3,}$/.test(trimmed);

    if (isDelimiter) {
      return (
        <div key={idx} className="preview-line level-1">
          <span
            style={{
              color: '#4f46e5',
              background: '#e0e7ff',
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
            {rawLine}
          </span>
        </div>
      );
    }

    let lvl = 1;
    let textToCount = rawLine;
    while (textToCount.startsWith('\t')) {
      lvl++;
      textToCount = textToCount.substring(1);
    }
    if (lvl > 4) lvl = 4;

    return (
      <div key={idx} className={`preview-line level-${lvl}`}>
        {renderPreviewLineContent(rawLine)}
      </div>
    );
  });
}

export const LivePreview: React.FC<{ text: string }> = ({ text }) => <>{renderLivePreview(text)}</>;
