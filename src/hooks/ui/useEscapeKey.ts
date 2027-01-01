import { useEffect, useRef } from 'react';

type Handler = { current: () => void };

/** Open windows and menus, the topmost last. */
const stack: Handler[] = [];

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || stack.length === 0) return;
  e.preventDefault();
  stack[stack.length - 1].current();
}

/** Calls `onEscape` on Esc while `active`. Only the topmost open window or menu reacts. */
export function useEscapeKey(onEscape: () => void, active: boolean = true): void {
  const handler = useRef(onEscape);
  handler.current = onEscape;

  useEffect(() => {
    if (!active) return;
    if (stack.length === 0) window.addEventListener('keydown', onKeyDown);
    stack.push(handler);
    return () => {
      stack.splice(stack.indexOf(handler), 1);
      if (stack.length === 0) window.removeEventListener('keydown', onKeyDown);
    };
  }, [active]);
}
