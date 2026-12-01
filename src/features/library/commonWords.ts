import type { Library, SyllabusWord } from '../../data/types';
import type { WordKnowledge } from '../../domain/words';

export const COMMON = 1000;
export const HUNDREDS = COMMON / 100;

const cache = new WeakMap<Library, SyllabusWord[]>();

/** The 1000 commonest words, commonest first (`top` in words.json, from scripts/common_words.py). */
export function commonWords(lib: Library): SyllabusWord[] {
  let list = cache.get(lib);
  if (!list) {
    list = lib.words.filter((w) => w.top).sort((a, b) => a.top! - b.top!);
    cache.set(lib, list);
  }
  return list;
}

/** One hundred of them: 0 is the 1st to the 100th. */
export const hundredOf = (list: SyllabusWord[], h: number) => list.slice(h * 100, h * 100 + 100);

/** How each hundred is known: its share known (level 2 or more), and the first hundred not all known. */
export function hundredsKnown(list: SyllabusWord[], know: WordKnowledge) {
  const shares = Array.from({ length: HUNDREDS }, (_, h) => {
    const part = hundredOf(list, h);
    const known = part.filter((w) => know.level(w.w) >= 2).length;
    return { known, total: part.length, share: part.length ? known / part.length : 0 };
  });
  const next = shares.findIndex((s) => s.known < s.total);
  return { shares, next: next < 0 ? 0 : next };
}
