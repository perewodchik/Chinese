import { useEffect, useRef } from 'react';
import { rememberShare, scrolledShare } from './readerProgress';

/**
 * How far down the chapter you have read, kept without anything on the
 * screen. The foot that showed it (chapters, ‹, a share, ›) went at the
 * learner's asking: the chapter is chosen in the bar now, and the next one is
 * a button at the chapter's end.
 *
 * The share is the scroll itself: what has gone by over what can go by, up to
 * the last line. It is remembered for the book's contents and the shelf, and
 * reaching the end once counts the chapter read (`onEnd`, once per chapter
 * opened). In pages (Aa › Turning) it is the pages turned.
 */
export function useChapterProgress({ on, textId, pages, onEnd }: { on: boolean; textId: string; pages: boolean; onEnd: () => void }) {
  const ended = useRef(false);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  useEffect(() => {
    ended.current = false;
    if (!on) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      // Measured on the text itself: the page scrolls in the app's own column, not always in the window.
      const text = document.querySelector<HTMLElement>('.rd-text');
      if (!text) return;
      let s: number;
      if (pages) {
        s = scrolledShare(text.scrollLeft, text.scrollWidth, text.clientWidth);
      } else {
        const top = document.querySelector('.rd-pin')?.getBoundingClientRect().bottom ?? 0;
        const bottom = window.innerHeight;
        // Up to its last line: once that is in sight, the chapter is read.
        const lines = text.querySelectorAll('.sent');
        const r = text.getBoundingClientRect();
        const end = lines.length ? lines[lines.length - 1]!.getBoundingClientRect().bottom : r.bottom;
        s = scrolledShare(top - r.top, end - r.top, bottom - top);
      }
      rememberShare(textId, s);
      if (s >= 1 && !ended.current) {
        ended.current = true;
        onEndRef.current();
      }
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    // After the text has laid out: a short chapter is all on the screen from the start.
    const first = window.setTimeout(measure, 400);
    document.addEventListener('scroll', soon, { passive: true, capture: true });
    window.addEventListener('resize', soon);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(first);
      document.removeEventListener('scroll', soon, { capture: true });
      window.removeEventListener('resize', soon);
    };
  }, [on, textId, pages]);
}
