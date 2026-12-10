import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { bookOf, isFrontMatter, type Book } from '../../domain/bookshelf';
import { shelve, taughtTexts, type GeneratedText } from '../../domain/text';
import { paths } from '../../navigation/paths';
import { useQuery } from '../../navigation/query';
import { useStore } from '../../store/store';
import { Icon } from '../../ui/Icon';
import { useTitle } from '../../ui/useTitle';
import { BookCover } from '../shared/BookCover';
import { shelfWords } from '../shared/bookWords';
import { lastReading } from '../shared/lastRead';
import { useLibrary } from '../shared/library';
import { FROM_TEXT, textWordsSet, withList } from '../shared/sets';
import { useWordKnowledge } from '../shared/useWordKnowledge';
import { FromTexts } from './FromTexts';
import { WordList, type ListWord } from './WordList';
import './wordlist.css';

/** A book with its words: each with the chapter it first comes in (its number, 0 for the page before them). */
export interface BookWithWords {
  book: Book;
  words: Array<ListWord & { chapter: number }>;
  chapters: number;
  /** how many of its words are not known yet */
  fresh: number;
  reading: boolean;
}

/**
 * Every book on the shelves that has words, the one being read first, then
 * the ones read last: what Library's slider and /library/books show.
 */
export function useBookWords(): BookWithWords[] {
  const lib = useLibrary();
  const know = useWordKnowledge();
  const texts = useStore((s) => s.texts);
  const sets = useStore((s) => s.sets);
  return useMemo(() => {
    const { bySet } = shelve(texts, sets);
    const now = lastReading()?.setId ?? null;
    const last = (list: GeneratedText[]) => Math.max(0, ...list.map((t) => t.lastReadAt ?? 0));
    const out: Array<BookWithWords & { last: number }> = [];
    for (const set of sets) {
      const list = bySet.get(set.id) ?? [];
      if (!list.length) continue;
      const taught = taughtTexts(list);
      // Chapter numbers as the book counts them: the page of who is who before them is none.
      const numbers: number[] = [];
      let n = 0;
      for (const t of taught) numbers.push(isFrontMatter(t) ? 0 : ++n);
      const skip = new Set(set.skip ?? []);
      const words = shelfWords(taught, set.study ?? [], lib).filter((w) => !skip.has(w.w)).map((w) => {
        const e = lib.byWord.get(w.w);
        return { w: w.w, py: w.py || e?.py || '', d: w.d || e?.d || '', ex: e?.ex, chapter: w.at >= 0 ? numbers[w.at]! : -1 };
      });
      if (!words.length) continue;
      out.push({
        book: bookOf(set, list),
        words,
        chapters: n,
        fresh: words.filter((w) => know.level(w.w) === 0).length,
        reading: set.id === now,
        last: last(list),
      });
    }
    return out.sort((a, b) => Number(b.reading) - Number(a.reading) || b.last - a.last || b.book.set.createdAt - a.book.set.createdAt);
  }, [lib, know, texts, sets]);
}

/** "9 not known yet", or that it is all known. */
export const freshLine = (b: BookWithWords) => (b.fresh ? `${b.fresh} not known yet` : 'Every word known');

/**
 * /library/books — the words of every book, a row a book with its cover, and
 * under them the words your texts use that the lists do not have.
 *
 * States: no books with words (a line says where words come from); a book
 * with every word known.
 */
export function BookWordsPage() {
  useTitle('Words from your books');
  const lib = useLibrary();
  const books = useBookWords();
  const collections = useStore((s) => s.collections);
  const texts = useStore((s) => s.texts);
  const own = useMemo(() => {
    const s = textWordsSet(lib, texts);
    return s ? withList(s, collections) : null;
  }, [lib, texts, collections]);
  const fromTexts = useMemo(() => collections.filter((c) => FROM_TEXT.test(c.name)), [collections]);

  return (
    <div className="common-page">
      <div className="page-head">
        <Link className="back-link" to={paths.library()}>
          <Icon name="back" />
          Library
        </Link>
      </div>
      <h1 className="common-title">Words from your books</h1>
      <p className="lede common-lede">Every word your books teach, book by book. The one you are reading comes first.</p>
      {books.length ? (
        <ul className="bw-books">
          {books.map((b) => (
            <li key={b.book.set.id}>
              <Link className="bw-book" to={paths.bookWordsOf(b.book.set.id)}>
                <BookCover book={b.book} width={56} bookmark={b.reading} />
                <span className="bw-book-text">
                  <b className={/\p{Script=Han}/u.test(b.book.title) ? 'hanzi' : undefined}>{b.book.title}</b>
                  <span className="small muted">
                    {freshLine(b)}, {b.words.length} in all
                  </span>
                  <i className="common-share bw-share" aria-hidden>
                    <i style={{ width: `${Math.round(((b.words.length - b.fresh) / b.words.length) * 100)}%` }} />
                  </i>
                </span>
                <Icon name="chevron" className="muted" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty compact">
          <span className="big">书</span>
          <p>A book's words come with its chapters. Add a text in Read, and its words are here.</p>
        </div>
      )}
      {(own || fromTexts.length > 0) && (
        <section className="block">
          <h2 className="block-title">Off the HSK lists</h2>
          {own && (
            <div className="list">
              <Link className="lib-ref" to={paths.librarySet(own.id)}>
                <span className="grow">
                  <b>{own.name}</b>
                  <span className="small muted">{own.words.length} word{own.words.length === 1 ? '' : 's'} your texts use that no HSK band has</span>
                </span>
                <Icon name="chevron" className="muted" />
              </Link>
            </div>
          )}
          {fromTexts.length > 0 && <FromTexts lists={fromTexts} />}
        </section>
      )}
    </div>
  );
}

const PER = 5;

/**
 * /library/books/:setId — one book's words in the order its chapters bring
 * them, five chapters at a time or all of them (?ch=2 for chapters 6–10).
 *
 * States: a book of one chapter (no chips); a group of chapters with no new
 * words; a book that is not there (back to the books).
 */
export function OneBookWordsPage() {
  const { setId = '' } = useParams();
  const books = useBookWords();
  const [query, setQuery] = useQuery();
  const b = books.find((x) => x.book.set.id === setId) ?? null;
  useTitle(b ? `Words of ${b.book.title}` : 'Words from your books');
  const groups = b ? Math.ceil(b.chapters / PER) : 0;
  const asked = Number(query.get('ch'));
  const g = Number.isInteger(asked) && asked >= 1 && asked <= groups ? asked : 0;
  const words = useMemo(() => {
    if (!b) return [];
    // The page before the chapters goes with the first five.
    return g ? b.words.filter((w) => w.chapter >= 0 && Math.max(1, Math.ceil(w.chapter / PER)) === g) : b.words;
  }, [b, g]);

  if (!b)
    return (
      <div className="common-page">
        <div className="page-head">
          <Link className="back-link" to={paths.bookWords()}>
            <Icon name="back" />
            Your books
          </Link>
        </div>
        <div className="empty compact">
          <span className="big">书</span>
          <p>This book is not on the shelves, or has no words yet.</p>
        </div>
      </div>
    );

  const range = (i: number) => `${(i - 1) * PER + 1}–${Math.min(b.chapters, i * PER)}`;
  return (
    <div className="common-page">
      <div className="page-head">
        <Link className="back-link" to={paths.bookWords()}>
          <Icon name="back" />
          Your books
        </Link>
        <span className="spacer" />
        <Link className="btn quiet sm" to={paths.shelf(b.book.set.id)}>
          Open the book
        </Link>
      </div>
      <div className="bw-head">
        <BookCover book={b.book} width={64} bookmark={b.reading} />
        <span>
          <h1 className={/\p{Script=Han}/u.test(b.book.title) ? 'hanzi bw-title' : 'bw-title'}>{b.book.title}</h1>
          <span className="small muted">Its words in the order its chapters bring them</span>
        </span>
      </div>
      {groups > 1 && (
        <div className="common-hundreds bw-chapters" role="group" aria-label="Chapters">
          <button aria-pressed={!g} onClick={() => setQuery('ch', '', '')}>
            All chapters
          </button>
          {Array.from({ length: groups }, (_, i) => i + 1).map((i) => (
            <button key={i} aria-pressed={g === i} onClick={() => setQuery('ch', String(i), '')} aria-label={`Chapters ${range(i)}`}>
              Ch. {range(i)}
            </button>
          ))}
        </div>
      )}
      <WordList words={words} where={g ? `chapters ${range(g)}` : 'the whole book'} resetKey={`${setId}:${g}`} />
    </div>
  );
}
