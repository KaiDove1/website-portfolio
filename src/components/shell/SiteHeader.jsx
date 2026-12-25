import content from '../../content/content.json';
import { pageHref, usePage } from '../../hooks/usePage';
import { usePageKeys } from '../../hooks/usePageKeys';

/**
 * Top-left header inside the frame: the name, the one-line label and the vertical
 * page list. Reads `site.name`, `site.label` and `nav` from content.json. The item for
 * the current page (from the URL hash via usePage) hides its text and shows a dot in
 * its place, the same way the reference site marks "you are here". That link is also
 * taken out of the tab order: it is invisible, so a focus stop there would show no ring.
 * Each item has its position printed small in the margin between the frame line and the
 * list (centred there at any --pad): pressing that number key opens the page (usePageKeys).
 * The numbers are hidden on touch screens, which have no keys, and from screen readers, which
 * get the shortcut through aria-keyshortcuts instead.
 */
const NAV_IDS = content.nav.map(({ id }) => id);

const LINK =
  'inline-block transition-opacity duration-[400ms] ease-smooth motion-reduce:transition-none hover:opacity-25 focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-4';
const DOT =
  'absolute left-0 -top-px text-[14px] leading-none transition-opacity duration-[400ms] ease-smooth motion-reduce:transition-none';
const KEY = 'absolute -left-[calc(var(--pad)*0.5+3px)] top-0 font-normal opacity-65 pointer-coarse:hidden';

export default function SiteHeader() {
  const page = usePage();
  const { site, nav } = content;
  usePageKeys(NAV_IDS);

  return (
    <header className="absolute z-40 top-[calc(var(--pad)*2)] left-[calc(var(--pad)*2)] mix-blend-difference text-white whitespace-nowrap">
      <h1 className="-mt-[0.1em] -ml-[0.04em] text-[30px] xl:text-[60px] font-extralight leading-none">
        {site.name}
      </h1>
      <p className="mt-[5px] font-light">{site.label}</p>

      <nav aria-label="Site" className="mt-[54px]">
        <ul className="flex flex-col gap-y-[15px]">
          {nav.map(({ id, label }, index) => {
            const active = id === page;
            return (
              <li key={id} className="relative">
                <span aria-hidden="true" className={KEY}>
                  {index + 1}
                </span>
                <a
                  href={pageHref(id)}
                  aria-current={active ? 'page' : undefined}
                  aria-keyshortcuts={index + 1}
                  tabIndex={active ? -1 : undefined}
                  className={`${LINK} ${active ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
                >
                  {label}
                </a>
                <span aria-hidden="true" className={`${DOT} ${active ? 'opacity-100' : 'opacity-0'}`}>
                  {'●'}
                </span>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
