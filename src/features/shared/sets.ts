import type { Library } from '../../data/types';
import type { Collection, CollectionWord } from '../../domain/collection';
import { BOOKS, chapterEntries, chapterOfSetId, chapterSetId, type BookChapter, type CharBook } from '../../domain/charBook';
import { charId, idValue, isWordId, wordId, type ItemId } from '../../domain/ids';
import { allPresets, type Preset } from '../../domain/presets';
import { hskLabel, type GeneratedText } from '../../domain/text';
import { wordsFromTexts } from '../../domain/words';

/**
 * Everything the library holds, as sets: a band of the syllabus, a topic, or
 * a list of your own. They used to be three things in three places — the
 * band strip in the library, the ready-made sets under Lists to print, and
 * your lists beside them — although each is the same thing: some characters
 * and some words to look through, learn and print.
 *
 * A set is a view, not a stored thing, except a list of your own, which is
 * a collection. Printing a ready-made set makes it one of your lists, so the
 * sheet design has somewhere to be kept.
 */
export interface LibSet {
  /** `hsk-1`, `theme-food`, `wordset-zouzou-first`, `book-wcme-1`, or `list-<collection id>` */
  id: string;
  group: 'mine' | 'hsk' | 'topic' | 'book';
  name: string;
  blurb: string;
  chars: string[];
  words: string[];
  /** a list of your own */
  collection?: Collection;
  /** a ready-made set, to make a list from */
  preset?: Preset;
  /** words off the lists, with the reading and meaning they were given */
  extra?: CollectionWord[];
  /** characters of a book's chapter that the library does not have, so the page cannot show them */
  missing?: string[];
}

export const listSetId = (c: Collection) => `list-${c.id}`;

/** Ready-made sets that have pages of their own: a band, a topic, 走走's words, a book's chapter. */
const OWN_PAGE = /^(hsk-\d|theme-.+|wordset-zouzou-first|book-.+)$/;

/** The page a list belongs on: the set it was made from, or its own. */
export const setIdOfList = (c: Collection) => (c.presetId && OWN_PAGE.test(c.presetId) ? c.presetId : listSetId(c));

function split(ids: readonly ItemId[]) {
  const chars: string[] = [];
  const words: string[] = [];
  for (const id of ids) (isWordId(id) ? words : chars).push(idValue(id));
  return { chars, words };
}

export function bandSet(lib: Library, band: number): LibSet {
  return {
    id: `hsk-${band}`,
    group: 'hsk',
    name: hskLabel(band),
    blurb: allPresets(lib).find((p) => p.id === `hsk-${band}`)?.blurb ?? '',
    chars: lib.characters.filter((c) => c.hsk === band).map((c) => c.c),
    words: lib.words.filter((w) => w.hsk === band).map((w) => w.w),
  };
}

/** The topics: the themed character sets and the word sets that are not a band. */
export function topicSets(lib: Library): LibSet[] {
  return allPresets(lib)
    .filter((p) => p.group === 'theme' || (p.group === 'words' && !p.id.startsWith('wordset-hsk-')))
    .map((p) => ({ id: p.id, group: 'topic' as const, name: p.name, blurb: p.blurb, preset: p, ...split(p.items(lib)) }));
}

/**
 * A chapter of a book of characters (domain/charBook), as a set: its
 * characters in the book's order, to look through, learn and print like a
 * band. A character the library does not have is kept aside in `missing`,
 * and named on the page, rather than dropped without a word.
 */
export function chapterSet(lib: Library, book: CharBook, chapter: BookChapter): LibSet {
  const all = chapterEntries(book, chapter.n).map((e) => e.c);
  return {
    id: chapterSetId(book, chapter.n),
    group: 'book',
    name: `Chapter ${chapter.n}: ${chapter.name}`,
    blurb: `${book.title}, pages ${chapter.pages}, in the book’s order. Open a character for a memory hint built from its parts, and the page it is on.`,
    chars: all.filter((c) => lib.byChar.has(c)),
    words: [],
    missing: all.filter((c) => !lib.byChar.has(c)),
  };
}

/** Every chapter of every book, in order. */
export function bookSets(lib: Library): LibSet[] {
  return BOOKS.flatMap((book) => book.chapters.map((ch) => chapterSet(lib, book, ch)));
}

export function listSet(c: Collection): LibSet {
  // A list written around words keeps them too; its characters are its items.
  const own = split(c.items);
  const words = [...new Set([...own.words, ...(c.words ?? []).map((w) => w.w)])];
  return { id: listSetId(c), group: 'mine', name: c.name, blurb: c.note ?? '', collection: c, chars: own.chars, words };
}

/**
 * A ready-made set you have printed is one set, not two: the list made from
 * it is where its sheet is kept, and the set's page prints from it.
 */
export function withList(set: LibSet, collections: readonly Collection[]): LibSet {
  const c = collections.find((x) => x.presetId === set.id);
  return c ? { ...set, collection: c } : set;
}

/** Your own lists: those not made from a ready-made set, which show as that set. */
export function ownLists(collections: readonly Collection[]): LibSet[] {
  return collections.filter((c) => !FROM_TEXT.test(c.name) && setIdOfList(c) === listSetId(c)).map(listSet);
}

/** “New from “Reading, 14 September””: a list a text made, before shelves kept their own. */
export const FROM_TEXT = /^New from “(.+)”$/;

export const TEXT_WORDS = 'text-words';

/**
 * The words your texts use that the HSK lists do not have, as a set beside
 * the topics — outside the bands, since no band has them. Null when there are none.
 */
export function textWordsSet(lib: Library, texts: readonly GeneratedText[]): LibSet | null {
  const extra = wordsFromTexts(lib, texts);
  if (!extra.length) return null;
  return {
    id: TEXT_WORDS,
    group: 'topic',
    name: 'From your texts',
    blurb: 'Words your texts use that the HSK lists do not have',
    chars: [],
    words: extra.map((w) => w.w),
    extra,
  };
}

export function findSet(
  lib: Library,
  collections: readonly Collection[],
  id: string,
  texts: readonly GeneratedText[] = [],
): LibSet | null {
  if (id === TEXT_WORDS) return textWordsSet(lib, texts);
  const band = /^hsk-(\d)$/.exec(id);
  if (band) return withList(bandSet(lib, Number(band[1])), collections);
  const chapter = chapterOfSetId(id);
  if (chapter) return withList(chapterSet(lib, chapter.book, chapter.chapter), collections);
  if (id.startsWith('list-')) {
    const c = collections.find((x) => listSetId(x) === id);
    return c ? listSet(c) : null;
  }
  const topic = topicSets(lib).find((s) => s.id === id);
  return topic ? withList(topic, collections) : null;
}

export const charIds = (s: LibSet) => s.chars.map(charId);
export const wordIds = (s: LibSet) => s.words.map(wordId);
