import { useEffect, useRef } from 'react';

/**
 * ScrollThumb: the frame's right-hand line doubles as the scrollbar. The page scroller hides
 * its native scrollbar, so without this nothing says a list runs on below the frame. A 3px bar
 * sits centred on the 1px line; its length is the share of the page that is in view and its
 * position follows the scroll. It fades out on pages that fit without scrolling.
 *
 * It only shows position: it takes no pointer events (wheel, touch and keys already scroll)
 * and is hidden from assistive tech, which has the scroller itself.
 *
 * `scrollerRef` is the Shell's scroll container. The bar is moved by writing styles straight
 * to the element, so scrolling never re-renders React. A ResizeObserver on the scroller and on
 * its content box catches everything else that changes the numbers: a window resize, a page
 * change, a project write-up unfolding. The page's height is read from that content box, not
 * from the scroller's scrollHeight: a page that is fading out still overflows the scroller for
 * a moment, and the bar should already describe the page coming in. `data-scroll-thumb` is how scripts/screenshots.js
 * finds the bar.
 *
 * The bar is `bg-ink` rather than white under the difference blend like the rest of the
 * chrome: over the frame line (50% white, which that blend always turns mid grey) a blended
 * white bar would come out the very same grey and vanish.
 */
const MIN_LENGTH = 24; // px; a very long page still gets a bar that can be seen

export default function ScrollThumb({ scrollerRef }) {
  const thumbRef = useRef(null);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const thumb = thumbRef.current;
    if (!scroller || !thumb) return undefined;

    const content = scroller.firstElementChild; // the box the current page sits in

    const update = () => {
      const { scrollTop, clientHeight } = scroller;
      const pageHeight = content ? content.offsetHeight : scroller.scrollHeight;
      const range = pageHeight - clientHeight;
      if (range <= 1) {
        thumb.style.opacity = '0';
        return;
      }
      const track = thumb.parentElement.clientHeight; // the frame's inner height
      const length = Math.max((track * clientHeight) / pageHeight, MIN_LENGTH);
      const progress = Math.min(Math.max(scrollTop / range, 0), 1);
      thumb.style.height = `${length}px`;
      thumb.style.translate = `0 ${(track - length) * progress}px`;
      thumb.style.opacity = '1';
    };

    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (observer) {
      observer.observe(scroller);
      if (content) observer.observe(content);
    }

    return () => {
      scroller.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [scrollerRef]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-(--pad) z-30">
      <div
        ref={thumbRef}
        data-scroll-thumb=""
        className="absolute -right-px top-0 w-[3px] bg-ink opacity-0 transition-[opacity,background-color] duration-[400ms,900ms] ease-smooth motion-reduce:transition-none"
      />
    </div>
  );
}
