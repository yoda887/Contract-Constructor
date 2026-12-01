/**
 * Highlighting a [variable] everywhere it appears when the mouse is over one of its
 * occurrences (contract text, questionnaire, variables list). Components talk through
 * a window event so they do not need to know about each other.
 */
const EVENT_NAME = 'variable-hover';

/** Normalised key: lower case, without brackets and surrounding spaces. */
export function variableHoverKey(varKey: string): string {
  return varKey.toLowerCase().trim().replace(/^\[/, '').replace(/\]$/, '').trim();
}

export function emitVariableHover(varKey: string, hovered: boolean): void {
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { key: variableHoverKey(varKey), hovered } }));
}

/** Subscribes to hover events; returns the unsubscribe function (use as an effect cleanup). */
export function onVariableHover(listener: (key: string, hovered: boolean) => void): () => void {
  const handler = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (detail) listener(detail.key, detail.hovered);
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}
