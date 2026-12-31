import type { Library } from '../data/types';
import wcme from '../data/books/written-chinese-made-easy.json';

/**
 * A printed textbook of characters, taken along beside the app: which
 * characters it teaches in which chapter, on which page, with the readings and
 * example words it lists. The book is read on paper; the app keeps count of
 * what in each chapter is known, and gives each character a short memory hint
 * of its own, built from the character's parts. The book's own drawings and
 * stories stay in the book: they are its authors' work, so the hints here are
 * written afresh and only point to the page.
 *
 * One book for now, Written Chinese Made Easy (Tuttle, 2022), chapters 1 and 2;
 * more chapters are added to its file as they are typed in from the pages.
 */

export interface BookWord {
  w: string;
  py: string;
  en: string;
}

export interface BookEntry {
  /** the character */
  c: string;
  /** the chapter, from 1 */
  ch: number;
  /** the section of the chapter, an id from its `sections` */
  sec: string;
  page: number;
  /** the readings the book gives, the main one first */
  py: string[];
  sc: number;
  en: string;
  /** the traditional form, where the book gives one that differs */
  trad?: string;
  /** the example words the book lists under it */
  words: BookWord[];
  /** a memory hint of this site's own, from the character's parts */
  hint: string;
}

export interface BookSection {
  id: string;
  name: string;
  zh: string;
  page: number;
}

export interface BookChapter {
  n: number;
  name: string;
  pages: string;
  sections: BookSection[];
}

export interface CharBook {
  id: string;
  title: string;
  authors: string;
  publisher: string;
  year: number;
  note: string;
  chapters: BookChapter[];
  /** in the book's order, page by page */
  entries: BookEntry[];
}

export const WCME = wcme as CharBook;

export const BOOKS: readonly CharBook[] = [WCME];

const byChar = new Map<string, { book: CharBook; entry: BookEntry }>();
for (const book of BOOKS) for (const entry of book.entries) if (!byChar.has(entry.c)) byChar.set(entry.c, { book, entry });

/** Where a character is taught in a book, and what the book and the hint say of it. */
export const bookEntryOf = (c: string) => byChar.get(c) ?? null;

export const chapterSetId = (book: CharBook, n: number) => `book-${book.id}-${n}`;

/** The book and chapter a set id names (`book-wcme-2`), or null. */
export function chapterOfSetId(id: string): { book: CharBook; chapter: BookChapter } | null {
  const m = /^book-([a-z]+)-(\d+)$/.exec(id);
  if (!m) return null;
  const book = BOOKS.find((b) => b.id === m[1]);
  const chapter = book?.chapters.find((c) => c.n === Number(m[2]));
  return book && chapter ? { book, chapter } : null;
}

export const chapterEntries = (book: CharBook, n: number) => book.entries.filter((e) => e.ch === n);

/**
 * A chapter's characters by HSK band, on the library's own 2026 lists (7 is
 * bands 7–9): the same band each character shows everywhere else in the app.
 * A character the library does not have counts as off the lists, under 0.
 */
export function bandCounts(lib: Library, chars: readonly string[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of chars) {
    const band = lib.byChar.get(c)?.hsk || 0;
    out.set(band, (out.get(band) ?? 0) + 1);
  }
  return out;
}

export interface BandChoice {
  /** 1 to 7 (7 is bands 7–9), or 0 for off the lists */
  band: number;
  /** as on the HSK switch of the library: “1”, “7–9”; “not listed” for 0 */
  label: string;
  n: number;
}

/** The bands a chapter's characters can be narrowed to, lowest first, off the lists last. */
export function bandChoices(lib: Library, chars: readonly string[]): BandChoice[] {
  return [...bandCounts(lib, chars)]
    .sort(([a], [b]) => (a || 99) - (b || 99))
    .map(([band, n]) => ({ band, label: band === 0 ? 'not listed' : band === 7 ? '7–9' : String(band), n }));
}

export interface BookGroup {
  /** null for the chapter's opening page, whose characters come before the first section */
  section: BookSection | null;
  page: number;
  chars: string[];
}

/**
 * A chapter's characters under the book's own headings, in the book's order,
 * so the page can be followed with the book open beside it. The characters on
 * the opening page (数 and 色 on page 9) belong to later sections but stand
 * before them all, so they are a group of their own. A group none of whose
 * characters is in the pile (a filter took them) is left out.
 */
export function bySection(book: CharBook, n: number, chars: readonly string[]): BookGroup[] {
  const pile = new Set(chars);
  const sections = book.chapters.find((c) => c.n === n)?.sections ?? [];
  const out: BookGroup[] = [];
  for (const e of chapterEntries(book, n)) {
    if (!pile.has(e.c)) continue;
    const own = sections.find((s) => s.id === e.sec);
    const section = own && e.page >= own.page ? own : null;
    const last = out[out.length - 1];
    if (last && last.section === section) last.chars.push(e.c);
    else out.push({ section, page: section?.page ?? e.page, chars: [e.c] });
  }
  return out;
}

/**
 * The bands a pile of characters spans, short enough for a card: “HSK 1–9,
 * most in 1”. The 7 that stands for 7–9 reads as 9 at the top end. Nothing
 * for a pile none of whose characters is on the lists.
 */
export function bandSpan(lib: Library, chars: readonly string[]): string {
  const counts = [...bandCounts(lib, chars)].filter(([band]) => band > 0);
  if (!counts.length) return '';
  const bands = counts.map(([b]) => b);
  const lo = Math.min(...bands);
  const hi = Math.max(...bands);
  const top = (b: number) => (b === 7 ? '9' : String(b));
  const most = counts.reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a))[0];
  const span = lo === hi ? `HSK ${lo === 7 ? '7–9' : lo}` : `HSK ${lo}–${top(hi)}`;
  return lo === hi ? span : `${span}, most in ${most === 7 ? '7–9' : most}`;
}
