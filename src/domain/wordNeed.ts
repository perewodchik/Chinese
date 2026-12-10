import type { Library } from '../data/types';

/**
 * How much a word from a book is worth learning now, 0 to 10 in tenths, for a
 * learner at HSK 1–2: what Library's book pages sort and show by.
 *
 * Nobody tagged the words, so the score is read off what the app already
 * knows about each one, in this order of weight:
 *
 * - its HSK band: the lower, the sooner it is needed (1 and 2 first, 7–9 last);
 * - off the lists, its hardest character: 回家 and 来到 are on no list but are
 *   made of characters from bands 1–2, so they are everyday words and nearly
 *   free to learn; 撕票 has a band-7 character and is neither;
 * - how common it is (`top`, the 1000 commonest), and whether its characters
 *   are rare;
 * - whether it belongs to an everyday topic (food, family, school, time…: the
 *   library's themes);
 * - how often this book uses it: a word that keeps coming back is worth more
 *   to you than one the story needs once;
 * - a name (蒋丞, 四中) is to be recognised, not learned: it comes last.
 *
 * The score does not depend on how well the word is known, so a list sorted
 * by it stays put while words are marked.
 */

/** A word's place on the lists: its band 1–7 (7 stands for 7–9), 'other' off them, 'name' for a name. */
export type Band = number | 'other' | 'name';

export const BAND_LABEL = (b: Band) => (b === 'name' ? 'Name' : b === 'other' ? 'Other' : b === 7 ? 'HSK 7–9' : `HSK ${b}`);

/** The bands in the order the filter shows them. */
export const BANDS: Band[] = [1, 2, 3, 4, 5, 6, 7, 'other', 'name'];

const ON_LIST: Record<number, number> = {
  1: 8.8,
  2: 8.4,
  3: 7.6,
  4: 6.4,
  5: 5.2,
  6: 4.2,
  7: 2.8,
};
/** Off the lists, by the band of its hardest character; 8 for a character the library does not have. */
const OFF_LIST: Record<number, number> = {
  1: 7.4,
  2: 7.0,
  3: 6.2,
  4: 5.2,
  5: 4.2,
  6: 3.4,
  7: 2.4,
  8: 1.4,
};

/** A name: the pinyin starts with a capital (Jiǎng Chéng, Sì Zhōng), or the meaning says it is one. */
export function isName(py: string, d: string): boolean {
  return /^\p{Lu}/u.test(py.trim()) || /\((a |the )?(name|surname|nickname|place)\b/i.test(d);
}

const everyday = new WeakMap<Library, Set<string>>();

/** Every character of the library's everyday themes: numbers, family, food, time, school… */
function everydayChars(lib: Library): Set<string> {
  let s = everyday.get(lib);
  if (!s) {
    s = new Set(lib.themes.flatMap((t) => t.items));
    everyday.set(lib, s);
  }
  return s;
}

/** Where a word stands: its band on the lists, else a name, else other. */
export function bandOf(lib: Library, w: string, py: string, d: string): Band {
  const e = lib.byWord.get(w);
  if (e) return e.hsk;
  return isName(py, d) ? 'name' : 'other';
}

/** How many times `w` comes in these lines. */
export function usesIn(lines: Iterable<string>, w: string): number {
  let n = 0;
  for (const l of lines) {
    for (let i = l.indexOf(w); i >= 0; i = l.indexOf(w, i + w.length)) n += 1;
  }
  return n;
}

/**
 * The score for one word. `uses` is how many times the book has it (0 when
 * not counted).
 */
export function wordNeed(lib: Library, x: { w: string; py: string; d: string; uses?: number }): number {
  const band = bandOf(lib, x.w, x.py, x.d);
  const chars = [...x.w];
  const book = x.uses && x.uses > 1 ? Math.min(1, 0.35 * Math.log2(x.uses)) : 0;
  if (band === 'name') return round(0.6 + book);

  let score: number;
  if (typeof band === 'number') {
    score = ON_LIST[band] ?? 2.8;
  } else {
    const entries = chars.map((c) => lib.byChar.get(c));
    const hardest = Math.max(...entries.map((e) => e?.hsk ?? 8));
    score = OFF_LIST[Math.min(8, Math.max(1, hardest))]!;
    // A rare character costs more than its band says.
    const rarest = Math.max(...entries.map((e) => e?.freq ?? 9999));
    if (rarest > 2000) score -= 0.5;
    // Four characters and more off the lists is an idiom or a phrase, not a word to learn as one.
    if (chars.length >= 4) score -= 1;
  }

  const top = lib.byWord.get(x.w)?.top;
  if (top) score += 1.2 * (1 - (top - 1) / 1000);
  const days = everydayChars(lib);
  if (chars.every((c) => days.has(c))) score += 0.4;
  score += book;
  return round(score);
}

const round = (n: number) => Math.round(Math.min(10, Math.max(0, n)) * 10) / 10;
