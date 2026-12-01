import { RefObject, useEffect, useRef } from 'react';

/**
 * Calls `onOutside` on a mousedown outside the element (menus, popovers, dropdowns).
 * The listener is attached only while `active` is true.
 */
export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  onOutside: () => void,
  active: boolean = true
): void {
  const callbackRef = useRef(onOutside);
  callbackRef.current = onOutside;

  useEffect(() => {
    if (!active) return;
    const handle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) callbackRef.current();
    };
    window.document.addEventListener('mousedown', handle);
    return () => window.document.removeEventListener('mousedown', handle);
  }, [ref, active]);
}
