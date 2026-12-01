import React from 'react';

/**
 * Wraps every match of `re` (search query) in <span class="cb-hit">.
 * Returns the text unchanged when there is nothing to highlight.
 */
export function highlightMatches(text: string, re: RegExp | null | undefined, keyPrefix = 'h'): React.ReactNode {
  if (!re || !text) return text;
  const out: React.ReactNode[] = [];
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.substring(last, m.index));
    out.push(
      <span key={`${keyPrefix}-h${i++}`} className="cb-hit">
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
