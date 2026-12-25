import { useEffect } from 'react';
import { pageHref } from './usePage';

/**
 * Number keys switch pages: 1 opens the first id in `ids`, 2 the second, and so on. The
 * header prints the same numbers beside the nav, so the two always agree (both follow the
 * order of `nav` in content.json).
 *
 * The key only sets the URL hash; usePage and the page transition take it from there, exactly
 * as a click on the nav link would. It is ignored while a modifier is held (Ctrl+1 is the
 * browser's "first tab"), while the key auto-repeats, and while the visitor is typing in a
 * field (there are none today; the guard is for the day one is added).
 *
 * `ids` must keep its identity between renders (build it once, outside the component).
 */
export function usePageKeys(ids) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!/^[1-9]$/.test(event.key)) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const id = ids[Number(event.key) - 1];
      if (!id) return;
      event.preventDefault();
      window.location.hash = pageHref(id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ids]);
}
