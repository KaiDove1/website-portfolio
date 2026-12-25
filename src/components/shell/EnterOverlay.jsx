import { useEffect, useState } from 'react';
import content from '../../content/content.json';

/**
 * Full-screen opaque curtain shown on first load: "Kai Dove  Portfolio" centered on the
 * surface color. It holds for ~900 ms, fades out over ~700 ms, then unmounts itself.
 * `onLeave` fires the moment the fade starts so the shell can fade its page layer in
 * underneath. With prefers-reduced-motion the curtain never renders at all (the initial
 * phase is already 'gone', so not even one frame of it is painted).
 * It plays once per visit: the first showing leaves a mark in sessionStorage, which lasts
 * until the tab is closed, so a reload or a return to the tab goes straight to the page.
 * Text comes from `site.enter`.
 */
const HOLD_MS = 900;
const FADE_MS = 700;
const SEEN_KEY = 'portfolio-entered';

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// Storage can be blocked (private modes, strict settings); then the curtain just plays again.
const alreadySeen = () => {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* nothing to do */
  }
};

export default function EnterOverlay({ onLeave }) {
  // 'shown' -> 'leaving' (fading) -> 'gone' (unmounted)
  const [phase, setPhase] = useState(() => (prefersReducedMotion() || alreadySeen() ? 'gone' : 'shown'));

  useEffect(() => {
    if (phase === 'gone') {
      onLeave?.();
      return undefined;
    }
    markSeen();
    const leave = setTimeout(() => {
      setPhase('leaving');
      onLeave?.();
    }, HOLD_MS);
    const done = setTimeout(() => setPhase('gone'), HOLD_MS + FADE_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
    // The sequence runs once per mount; onLeave only flips a flag in the shell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') return null;

  const { name, word } = content.site.enter;
  const leaving = phase === 'leaving';

  return (
    <div
      aria-hidden={leaving ? 'true' : undefined}
      className={`fixed inset-0 z-50 flex items-center justify-center gap-x-[0.5em] bg-surface text-ink text-[30px] transition-opacity duration-[700ms] ease-smooth motion-reduce:transition-none ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <span className="font-normal">{name}</span>
      <span className="font-extralight">{word}</span>
    </div>
  );
}
