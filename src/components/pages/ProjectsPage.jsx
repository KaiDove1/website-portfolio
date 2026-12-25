/**
 * ProjectsPage: right-aligned list of big thin project titles, each with a bold
 * 12px info line. Reads `projects` from content.json.
 *
 * The title is a button that unfolds the project's write-up (`details`, one paragraph per
 * entry) under it and folds it away again; one project is open at a time and the others dim
 * while it is. Escape and the Close control under the write-up fold it away too. The title
 * fades on hover like every other control, except while its write-up is open, so the project
 * being read keeps a solid title. The info line is "year / stack" followed by a link for each of demoUrl
 * (labelled site.labels.demo) and githubUrl (site.labels.github), so the running app stays
 * one click away. `summary` is the item's note, revealed under the info line on hover or
 * keyboard focus and kept open with the write-up, and `preview` (an image path in public/)
 * is shown by the Shell's PreviewLayer at the same moment.
 *
 * Also exports TitleList, the shared layout used by ExperiencePage.
 */
import { Fragment, useEffect, useState } from 'react';
import content from '../../content/content.json';
import { useSetPreview } from '../../context/PreviewContext.jsx';
import ArrowLink from '../ui/ArrowLink.jsx';

const FOCUS = 'focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-4';
const SETTLE = 'transition-opacity duration-[400ms] ease-smooth motion-reduce:transition-none';
const FADE = `${SETTLE} hover:opacity-25`;
const TITLE = 'font-extralight text-[clamp(22px,6.5vw,60px)] leading-[0.95] text-balance [text-box:trim-both_cap_alphabetic]';
const UNFOLD = 'grid transition-[grid-template-rows,opacity] duration-[600ms] ease-smooth motion-reduce:transition-none';
const UNFOLD_MS = 600;

/**
 * Shared list look: items = [{ key, title: node, info: node, caption?: string, note?: string,
 * preview?: string, panel?: { id, open, content: node } }].
 * Includes the page root. Titles scale with the viewport (6.5vw, capped at 60px) and may wrap when a title
 * is longer than the frame; every row keeps ~120px clear on the left so the rows that share
 * height with the nav column on small screens never run into it.
 *
 * `caption` is one plain line that always shows under the info line.
 * `note` opens under the info line while the row is hovered or holds keyboard focus, by
 * animating the wrapper's grid row from 0fr to 1fr. Touch screens have no hover, so there
 * (pointer-coarse) it is always open. Screen readers read it either way.
 * `panel` is a longer block that the page opens and closes itself (`panel.open`), with the
 * same grid-row animation. While closed it is `inert`, so its links cannot be tabbed to or
 * read out, and it is kept from widening the row (and with it the hover area). It is clipped
 * top and bottom only, so the focus ring of a control at its right edge is not cut off. While one
 * panel is open its note stays open too and the other rows dim until hovered or focused.
 * `preview` is handed to the Shell on the same hover/focus and cleared on leave, blur and
 * unmount, so a screenshot never outlives the page.
 * Rows enter one after another (`rise`, app.css; --i is the row's place in the queue). The
 * dimming sits on a wrapper inside the row because `rise` owns the row's own opacity.
 */
export function TitleList({ items }) {
  const setPreview = useSetPreview();
  useEffect(() => () => setPreview(null), [setPreview]);
  const anyOpen = items.some(({ panel }) => panel?.open);

  return (
    <div className="relative min-h-full w-full">
      <section className="pt-[calc(var(--pad)*2+96px)] xl:pt-[calc(var(--pad)*2+125px)] px-[calc(var(--pad)*2)] pb-[calc(var(--pad)*2)] text-right">
        <ul className="flex flex-col items-end gap-y-[30px] md:gap-y-[45px]">
          {items.map(({ key, title, info, caption, note, preview, panel }, index) => {
            const open = Boolean(panel?.open);
            return (
              <li
                key={key}
                style={{ '--i': index }}
                className="group rise max-w-[calc(100%-120px)]"
                {...(preview && {
                  onMouseEnter: () => setPreview(preview),
                  onMouseLeave: () => setPreview(null),
                  onFocus: () => setPreview(preview),
                  onBlur: () => setPreview(null),
                })}
              >
                <div
                  className={`${SETTLE} ${
                    anyOpen && !open ? 'opacity-25 group-hover:opacity-100 group-focus-within:opacity-100' : 'opacity-100'
                  }`}
                >
                  <h2 className={TITLE}>{title}</h2>
                  <p className="mt-[2vw] md:mt-[15px] leading-normal">{info}</p>
                  {caption && <p className="mt-[2px] font-normal leading-normal">{caption}</p>}
                  {note && (
                    <div
                      className={`${UNFOLD} ${
                        open
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-focus-within:grid-rows-[1fr] group-focus-within:opacity-100 pointer-coarse:grid-rows-[1fr] pointer-coarse:opacity-100'
                      }`}
                    >
                      <p className="overflow-hidden">
                        <span className="ml-auto block max-w-[34ch] pt-[8px] font-normal leading-normal text-balance">{note}</span>
                      </p>
                    </div>
                  )}
                  {panel && (
                    <div
                      id={panel.id}
                      inert={!open}
                      className={`${UNFOLD} ${open ? 'grid-rows-[1fr] opacity-100' : 'w-0 min-w-full grid-rows-[0fr] opacity-0'}`}
                    >
                      <div className="min-h-0 overflow-y-clip">{panel.content}</div>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export default function ProjectsPage() {
  const [openId, setOpenId] = useState(null);
  const { labels } = content.site;

  // Fetch the hover screenshots up front wherever PreviewLayer can show them (xl and a fine
  // pointer), so the first hover fades in a finished image instead of an empty box.
  useEffect(() => {
    if (!window.matchMedia('(min-width: 80rem)').matches || window.matchMedia('(pointer: coarse)').matches) return;
    content.projects.forEach(({ preview }) => {
      if (preview) new Image().src = import.meta.env.BASE_URL + preview;
    });
  }, []);

  // Fold the write-up away. If focus was inside it (the Close control), hand it back to the
  // title, which may have scrolled off; the folded write-up is inert and would drop it.
  const close = (id) => {
    const focusInside = document.getElementById(`${id}-details`)?.contains(document.activeElement);
    setOpenId(null);
    if (focusInside) document.getElementById(`${id}-title`)?.focus();
  };

  // Once a write-up has unfolded, bring the whole row into view if it fits, or its title to
  // the top if it does not (the scroller's scroll padding keeps it clear of the header).
  useEffect(() => {
    if (!openId) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(
      () => {
        const row = document.getElementById(`${openId}-details`)?.closest('li');
        row?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
      },
      still ? 0 : UNFOLD_MS
    );
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close(openId);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openId]);

  const items = content.projects.map(({ id, name, year, stack, summary, details = [], preview, demoUrl, githubUrl }) => {
    const open = id === openId;
    const panelId = `${id}-details`;

    // The button is a block so the title's cap-height trim applies to its own lines; the focus
    // ring goes on the text inside, which is taller than the trimmed box and holds descenders.
    const title = details.length ? (
      <button
        type="button"
        id={`${id}-title`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpenId(open ? null : id)}
        className={`group/title block ml-auto cursor-pointer text-right outline-none [text-box:trim-both_cap_alphabetic] ${open ? SETTLE : FADE}`}
      >
        <span className="group-focus-visible/title:outline-1 group-focus-visible/title:outline-white group-focus-visible/title:outline-offset-4">
          {name}
        </span>
      </button>
    ) : (
      name
    );

    const links = [demoUrl && { label: labels.demo, href: demoUrl }, githubUrl && { label: labels.github, href: githubUrl }].filter(Boolean);
    const info = (
      <>
        {[year, stack].filter(Boolean).join(' / ')}
        {links.map((link) => (
          <Fragment key={link.label}>
            {' / '}
            <ArrowLink {...link} />
          </Fragment>
        ))}
      </>
    );

    const panel = details.length
      ? {
          id: panelId,
          open,
          content: (
            <div className="flex flex-col items-end gap-y-[10px] pt-[14px] pb-[5px] font-normal leading-normal">
              {details.map((detail) => (
                <p key={detail} className="max-w-[62ch] text-pretty">
                  {detail}
                </p>
              ))}
              <button type="button" onClick={() => close(id)} className={`mt-[6px] cursor-pointer font-semibold ${FADE} ${FOCUS}`}>
                {labels.close}
                {' ×'}
              </button>
            </div>
          ),
        }
      : undefined;

    return { key: id, title, info, note: summary, preview, panel };
  });

  return <TitleList items={items} />;
}
