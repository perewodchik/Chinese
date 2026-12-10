import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { bookOf, isFrontMatter, type Book } from '../../domain/bookshelf';
import { shelve, taughtTexts, type GeneratedText } from '../../domain/text';
import { BAND_LABEL, BANDS, bandOf, usesIn, wordNeed, type Band } from '../../domain/wordNeed';
import { paths } from '../../navigation/paths';
import { oneOf, useQuery } from '../../navigation/query';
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

/** A book's word: the chapter it first comes in (its number, 0 for the page before them), its band and how much it is needed. */
export type BookWord = ListWord & { chapter: number; need: number; at: Band };

/** A book with its words. */
export interface BookWithWords {
  book: Book;
  words: BookWord[];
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
      const lines = taught.flatMap((t) => t.lines.map((l) => l.zh));
      const words = shelfWords(taught, set.study ?? [], lib)
        .filter((w) => !skip.has(w.w))
        .map((w): BookWord => {
          const e = lib.byWord.get(w.w);
          const py = w.py || e?.py || '';
          const d = w.d || e?.d || '';
          const at = bandOf(lib, w.w, py, d);
          const need = wordNeed(lib, { w: w.w, py, d, uses: usesIn(lines, w.w) });
          return { w: w.w, py, d, ex: e?.ex, chapter: w.at >= 0 ? numbers[w.at]! : -1, need, at, band: BAND_LABEL(at) };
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
const SORTS = ['need', 'book'] as const;

/** The bands chosen, from ?hsk=1.2.other; none chosen is every band. */
const bandsOf = (raw: string | null): Band[] =>
  (raw ?? '')
    .split('.')
    .map((x) => (x === 'other' || x === 'name' ? x : Number(x)))
    .filter((x): x is Band => BANDS.includes(x as Band));

/**
 * /library/books/:setId — one book's words, the most needed now first or in
 * the order its chapters bring them (?sort=book), of the bands chosen
 * (?hsk=1.2, any number at once, none for all), five chapters at a time or
 * all of them (?ch=2 for chapters 6–10).
 *
 * Each word shows how much it is needed, 0 to 10 (domain/wordNeed), and its
 * band. On a wide screen the choices stand in a column beside the words.
 *
 * States: a book of one chapter (no chapter chips); a group of chapters with
 * no new words; bands chosen that the chapters have none of; a book that is
 * not there (back to the books).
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
  const sort = oneOf(query.get('sort'), SORTS, 'need');
  const chosen = bandsOf(query.get('hsk'));
  const inChapters = useMemo(() => {
    if (!b) return [];
    // The page before the chapters goes with the first five.
    return g ? b.words.filter((w) => w.chapter >= 0 && Math.max(1, Math.ceil(w.chapter / PER)) === g) : b.words;
  }, [b, g]);
  // The bands the whole book has, so the chips stay put from one group of chapters to the next.
  const bands = useMemo(() => BANDS.filter((x) => b?.words.some((w) => w.at === x)), [b]);
  const counts = useMemo(() => {
    const c = new Map<Band, number>();
    for (const w of inChapters) c.set(w.at, (c.get(w.at) ?? 0) + 1);
    return c;
  }, [inChapters]);
  const hskKey = chosen.join('.');
  const words = useMemo(() => {
    const only = bandsOf(hskKey);
    const some = only.length ? inChapters.filter((w) => only.includes(w.at)) : inChapters;
    // A stable sort: words as needed as each other keep the book's order.
    return sort === 'need' ? [...some].sort((x, y) => y.need - x.need) : some;
  }, [inChapters, hskKey, sort]);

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
  const toggle = (x: Band) => {
    const next = chosen.includes(x) ? chosen.filter((y) => y !== x) : [...chosen, x];
    setQuery('hsk', BANDS.filter((y) => next.includes(y)).join('.'), '');
  };
  const where = [g ? `chapters ${range(g)}` : 'the whole book', ...(chosen.length ? [chosen.map(BAND_LABEL).join(', ')] : [])].join(', ');
  return (
    <div className="bw-frame">
      <div className="common-page bw-page">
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
        <div className="bw-cols">
          <div className="bw-side">
            <div className="bw-head">
              <BookCover book={b.book} width={64} bookmark={b.reading} />
              <span>
                <h1 className={/\p{Script=Han}/u.test(b.book.title) ? 'hanzi bw-title' : 'bw-title'}>{b.book.title}</h1>
                <span className="small muted">
                  {freshLine(b)}, {b.words.length} in all
                </span>
              </span>
            </div>
            <p className="bw-rule">
              The number before a word is how much you need it now, from 0 to 10: low HSK bands and everyday words first, then what this
              book keeps using; names last.
            </p>
            <div className="seg bw-sort" role="group" aria-label="Order">
              <button aria-pressed={sort === 'need'} onClick={() => setQuery('sort', 'need', 'need')}>
                Most needed
              </button>
              <button aria-pressed={sort === 'book'} onClick={() => setQuery('sort', 'book', 'need')}>
                Book order
              </button>
            </div>
            <div className="bw-strip bw-bands" role="group" aria-label="HSK bands">
              <button className="chip" aria-pressed={!chosen.length} onClick={() => setQuery('hsk', '', '')}>
                All bands
              </button>
              {bands.map((x) => (
                <button key={x} className="chip" aria-pressed={chosen.includes(x)} onClick={() => toggle(x)}>
                  {BAND_LABEL(x)}
                  <span className="count">{counts.get(x) ?? 0}</span>
                </button>
              ))}
            </div>
            {groups > 1 && (
              <div className="bw-strip bw-chapters" role="group" aria-label="Chapters">
                <button className="chip" aria-pressed={!g} onClick={() => setQuery('ch', '', '')}>
                  All chapters
                </button>
                {Array.from({ length: groups }, (_, i) => i + 1).map((i) => (
                  <button
                    key={i}
                    className="chip"
                    aria-pressed={g === i}
                    onClick={() => setQuery('ch', String(i), '')}
                    aria-label={`Chapters ${range(i)}`}
                  >
                    Ch. {range(i)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="bw-main">
            <WordList words={words} where={where} resetKey={`${setId}:${g}:${hskKey}:${sort}`} />
          </div>
        </div>
      </div>
    </div>
  );
}
