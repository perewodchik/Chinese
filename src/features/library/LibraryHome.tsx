import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '../../navigation/query';
import { Link, useNavigate } from 'react-router';
import { nextCollectionName } from '../../domain/collection';
import { charId, wordId } from '../../domain/ids';
import { flat, lookup } from '../../domain/lookup';
import { pendingSheets, type PrintedSheet } from '../../domain/memory';
import { HSK_BANDS } from '../../domain/text';
import { useOpenItem } from '../../navigation/itemDrawer';
import { useLevelOf } from '../shared/levels';
import { LevelBar } from '../../ui/LevelMark';
import { useWordKnowledge } from '../shared/useWordKnowledge';
import { paths } from '../../navigation/paths';
import { createCollection, discardSheet, startListPlan } from '../../store/commands';
import { useStore } from '../../store/store';
import { Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { useTitle } from '../../ui/useTitle';
import { useLibrary } from '../shared/library';
import { bandSet, bookSets, ownLists, textWordsSet, topicSets, withList, type LibSet } from '../shared/sets';
import { bandSpan, BOOKS, chapterOfSetId } from '../../domain/charBook';
import { HanziTile } from '../../ui/HanziTile';
import { WordRow } from '../../ui/WordRow';
import { BookCover } from '../shared/BookCover';
import { commonWords, hundredsKnown } from './commonWords';
import { freshLine, useBookWords } from './BookWordsPage';
import './home.css';

/** How many characters a search shows before All, and at most. */
const CHARS_SHOWN = 12;
const CHARS_MOST = 60;

/**
 * How much of a set is known, from review alone: its characters and words
 * counted at each level, 0 to 3, and how many are met at least.
 */
export function useSetProgress() {
  const levelOf = useLevelOf();
  const know = useWordKnowledge();
  return (set: LibSet) => {
    const levels: [number, number, number, number] = [0, 0, 0, 0];
    let chars = 0;
    let words = 0;
    for (const c of set.chars) {
      const l = levelOf(charId(c));
      levels[l] += 1;
      if (l > 0) chars += 1;
    }
    for (const w of set.words) {
      const l = know.level(w);
      levels[l] += 1;
      if (l > 0) words += 1;
    }
    return { chars, words, levels, share: (chars + words) / Math.max(1, set.chars.length + set.words.length) };
  };
}

function count(set: LibSet) {
  const parts = [];
  if (set.chars.length) parts.push(`${set.chars.length.toLocaleString('en')} character${set.chars.length === 1 ? '' : 's'}`);
  if (set.words.length) parts.push(`${set.words.length.toLocaleString('en')} word${set.words.length === 1 ? '' : 's'}`);
  return parts.join(', ') || 'Empty';
}

/**
 * The library, at /library: every set of characters and words in one place —
 * your own lists, the HSK bands, the topics — and the things to look up
 * beside them: the radicals, their families, blank paper.
 *
 * It took over Lists to print. A list is a set you made; a band is a set the
 * syllabus made; both are looked through, learned from and printed the same
 * way, from the set's own page.
 */
export function LibraryHome() {
  useTitle('Library');
  const lib = useLibrary();
  const navigate = useNavigate();
  const openItem = useOpenItem();
  const collections = useStore((s) => s.collections);
  const levelOf = useLevelOf();
  const know = useWordKnowledge();
  const band = useStore((s) => s.settings.hskBand);
  const waiting = pendingSheets(useStore((s) => s.sheets));
  const progress = useSetProgress();
  // Kept in the address (?q=) as it is typed, so a reload finds the same search.
  const [query, setQuery] = useQuery();
  const [q, setQ] = useState(() => query.get('q') ?? '');
  const [allLists, setAllLists] = useState(false);

  const bands = useMemo(() => HSK_BANDS.map((b) => withList(bandSet(lib, b.id), collections)), [lib, collections]);
  const texts = useStore((s) => s.texts);
  // The words your texts brought that no band has come first: they are the ones you have met.
  const ownWords = useMemo(() => {
    const own = textWordsSet(lib, texts);
    return own ? withList(own, collections) : null;
  }, [lib, collections, texts]);
  const topics = useMemo(() => topicSets(lib).map((t) => withList(t, collections)), [lib, collections]);
  const levelSet = bands.find((b) => b.id === `hsk-${band}`) ?? bands[0]!;
  // Another level looked at here, without changing yours (Settings does that).
  const [pickedBand, setPickedBand] = useState<string | null>(null);
  const shownBand = bands.find((b) => b.id === pickedBand) ?? levelSet;
  const mine = useMemo(() => ownLists(collections), [collections]);

  const found = useMemo(() => {
    const typed = q.trim();
    const needle = flat(typed);
    if (!needle) return null;
    // The best match first (domain/lookup): "hao" is 好, not every character read shao or zhao.
    // Among equals the commoner character first.
    const chars = lookup(typed, lib.characters, (c) => ({ zh: c.c, py: c.py, def: c.def })).sort((a, b) => a.rank - b.rank || a.entry.freq - b.entry.freq);
    const words = lookup(typed, lib.words, (w) => ({ zh: w.w, py: [w.py], def: w.d }));
    return {
      chars: chars.map((x) => x.entry),
      words: words.slice(0, 20).map((x) => x.entry),
      // Whichever answers better comes first: "pengyou" is a word, "hao" a character.
      wordsFirst: words.length > 0 && (!chars.length || words[0]!.rank < chars[0]!.rank),
      sets: [...mine, ...bands, ...(ownWords ? [ownWords] : []), ...topics].filter((s) => flat(s.name).includes(needle)),
      // B6: the same search in your texts, so a word looked up here is found where it was read.
      texts: texts.filter((t) => t.titleZh.includes(typed) || t.lines.some((l) => l.zh.includes(typed))),
    };
  }, [q, lib, mine, bands, ownWords, topics, texts]);
  // Three rows of characters on a phone, the rest behind All: the words under them stay within reach.
  const [allChars, setAllChars] = useState(false);
  useEffect(() => setAllChars(false), [q]);

  function newList() {
    const c = createCollection({ name: nextCollectionName(collections) });
    navigate(paths.collection(c.id, 'items'));
  }

  // Newest first: the three made last, the rest behind All.
  const newest = useMemo(() => [...mine].reverse(), [mine]);
  const shownLists = allLists ? newest : newest.slice(0, 3);

  return (
    <div className="lib-home">
      <header className="page-head">
        <h1>Library</h1>
        <span className="spacer" />
        <Menu
          label={
            <>
              <Icon name="plus" size={18} />
              New list
            </>
          }
          title="Make a new list"
          className="btn tonal sm read-add"
        >
          {(close) => (
            <>
              <button role="menuitem" className="btn ghost sm" onClick={() => (close(), newList())}>
                An empty list
                <span className="tiny muted">fill it from the library</span>
              </button>
              <button
                role="menuitem"
                className="btn ghost sm"
                onClick={() => (close(), startListPlan(), navigate(paths.buildList('describe')))}
              >
                Words, written with Claude
                <span className="tiny muted">a topic in, explained words out</span>
              </button>
            </>
          )}
        </Menu>
      </header>

      <label className="search">
        <Icon name="search" />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setQuery('q', e.target.value);
          }}
          placeholder="好, hao or good"
          aria-label="Search characters, words and sets"
        />
      </label>

      {found ? (
        <>
          {found.sets.length > 0 && (
            <section className="block">
              <h2 className="block-title">Sets</h2>
              <div className="list">
                {found.sets.map((s) => (
                  <SetRow key={s.id} set={s} progress={progress(s)} />
                ))}
              </div>
            </section>
          )}
          {found.chars.length + found.words.length === 0 && (
            <section className="block">
              <h2 className="block-title">Nothing found</h2>
              <p className="small muted">Try the character itself, its pinyin without tones, or an English word.</p>
            </section>
          )}
          {[found.wordsFirst ? 'words' : 'chars', found.wordsFirst ? 'chars' : 'words'].map((kind) =>
            kind === 'chars'
              ? found.chars.length > 0 && (
                  <section className="block" key="chars">
                    <div className="block-head">
                      <h2 className="block-title">Characters</h2>
                      <span className="spacer" />
                      {found.chars.length > CHARS_SHOWN && (
                        <button className="btn quiet sm lib-more" onClick={() => setAllChars((a) => !a)}>
                          {allChars ? 'Fewer' : `All ${Math.min(found.chars.length, CHARS_MOST)}`}
                        </button>
                      )}
                    </div>
                    <div className="hz-tiles">
                      {found.chars.slice(0, allChars ? CHARS_MOST : CHARS_SHOWN).map((c) => (
                        <HanziTile key={c.c} text={c.c} py={c.py[0] ?? ''} gloss={c.def} level={levelOf(charId(c.c))} onOpen={() => openItem(charId(c.c))} />
                      ))}
                    </div>
                  </section>
                )
              : found.words.length > 0 && (
                  <section className="block" key="words">
                    <h2 className="block-title">Words</h2>
                    <ul className="hz-words" data-cols="2">
                      {found.words.map((w) => (
                        <WordRow key={w.w} word={w.w} py={w.py} gloss={w.d} id={wordId(w.w)} level={know.level(w.w)} onOpen={() => openItem(wordId(w.w))} />
                      ))}
                    </ul>
                  </section>
                ),
          )}
          <section className="block">
            <div className="list">
              <Link className="lib-ref" to={paths.radicals(q.trim())}>
                <span className="hanzi lib-ref-mark" aria-hidden>
                  部
                </span>
                <span className="grow">
                  <b>Look for “{q.trim()}” among the radicals</b>
                </span>
                <Icon name="chevron" className="muted" />
              </Link>
            </div>
          </section>
          {found.texts.length > 0 && (
            <section className="block">
              <div className="block-head">
                <h2 className="block-title">In your texts</h2>
                <span className="spacer" />
                {found.texts.length > 5 && (
                  <Link className="btn quiet sm" to={paths.readSearch(q.trim())}>
                    All {found.texts.length}
                  </Link>
                )}
              </div>
              <div className="list">
                {found.texts.slice(0, 5).map((t) => (
                  <Link key={t.id} className="lib-ref" to={paths.text(t.id)}>
                    <span className="grow">
                      <b className="hanzi">{t.titleZh || t.title}</b>
                      <span className="small muted">{t.title}</span>
                    </span>
                    <Icon name="chevron" className="muted" />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="lib-cols">
            <div>
              {/* What to learn next first: the commonest words, then your books' and the topics, then your level. */}
              <CommonCard />

              <BooksSlider />

              <CharBooks />

              <section className="block">
                <h2 className="block-title">Topics</h2>
                <div className="lib-slider" role="list">
                  {topics.map((t) => {
                    const p = progress(t);
                    const total = t.chars.length + t.words.length;
                    const known = p.levels[2] + p.levels[3];
                    return (
                      <Link key={t.id} role="listitem" className="lib-topic" to={paths.librarySet(t.id)}>
                        <span className="hanzi lib-topic-zh" aria-hidden>
                          {(t.chars.length ? t.chars : t.words).slice(0, 3).join('')}
                        </span>
                        <b>{t.name}</b>
                        <span className="small muted">
                          {known} of {total} known
                        </span>
                        <i className="lib-share" aria-hidden>
                          <i style={{ width: `${Math.round((known / Math.max(1, total)) * 100)}%` }} />
                        </i>
                      </Link>
                    );
                  })}
                </div>
              </section>

              <section className="block">
                <h2 className="block-title">HSK levels</h2>
                <div className="seg lib-bands" role="group" aria-label="HSK level">
                  {bands.map((b) => (
                    <button key={b.id} aria-pressed={b.id === shownBand.id} onClick={() => setPickedBand(b.id)}>
                      {b.id === 'hsk-7' ? '7–9' : b.id.replace('hsk-', '')}
                    </button>
                  ))}
                </div>
                <LevelCard set={shownBand} progress={progress(shownBand)} band={Number(shownBand.id.replace('hsk-', ''))} />
              </section>
            </div>

            <div>
              <section className="block">
                <div className="block-head">
                  <h2 className="block-title">Your lists</h2>
                  <span className="spacer" />
                  {mine.length > 3 && (
                    <button className="btn quiet sm lib-more" onClick={() => setAllLists((a) => !a)}>
                      {allLists ? 'Fewer' : `All ${mine.length}`}
                    </button>
                  )}
                </div>
                {mine.length ? (
                  <div className="list">
                    {shownLists.map((s) => (
                      <SetRow key={s.id} set={s} progress={progress(s)} strip />
                    ))}
                  </div>
                ) : (
                  <p className="small muted">What you print and write out. None yet.</p>
                )}
                {waiting.length > 0 && <SheetsToMark sheets={waiting} />}
              </section>

              <section className="block">
                <h2 className="block-title">Look things up</h2>
                <div className="list">
                  <Link className="lib-ref" to={paths.radicals()}>
                    <span className="hanzi lib-ref-mark" aria-hidden>
                      部
                    </span>
                    <span className="grow">
                      <b>Radicals</b>
                      <span className="small muted">The 214 parts characters are built from</span>
                    </span>
                    <Icon name="chevron" className="muted" />
                  </Link>
                  <Link className="lib-ref" to={paths.family()}>
                    <span className="hanzi lib-ref-mark" aria-hidden>
                      族
                    </span>
                    <span className="grow">
                      <b>Families</b>
                      <span className="small muted">What one part grows into, drawn as a tree</span>
                    </span>
                    <Icon name="chevron" className="muted" />
                  </Link>
                  <Link className="lib-ref" to={paths.paper()}>
                    <span className="hanzi lib-ref-mark" aria-hidden>
                      纸
                    </span>
                    <span className="grow">
                      <b>Blank paper</b>
                      <span className="small muted">Practice grids, writing paper and dictation sheets to print</span>
                    </span>
                    <Icon name="chevron" className="muted" />
                  </Link>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** A set's items by level, as one bar of deepening greens: solid first, then known, then met. */
function Bar({ levels }: { levels: readonly number[] }) {
  return <LevelBar levels={levels} />;
}

function SetRow({ set, progress, strip }: { set: LibSet; progress: ReturnType<ReturnType<typeof useSetProgress>>; strip?: boolean }) {
  const sample = set.chars.length ? set.chars : set.words;
  return (
    <Link className="lib-set" to={paths.librarySet(set.id)}>
      <span className="grow">
        <b>{set.name}</b>
        {strip && sample.length > 0 && (
          <span className="hanzi lib-strip" aria-hidden>
            {sample.slice(0, 14).join(set.chars.length ? '' : '  ')}
          </span>
        )}
        <span className="small muted">
          {count(set)}
          {set.collection && set.group !== 'mine' ? ', printed as your list' : ''}
        </span>
        <Bar levels={progress.levels} />
      </span>
      <Icon name="chevron" className="muted" />
    </Link>
  );
}

/**
 * The learner's own HSK level, as one card (B2): how much of it is met, in
 * characters and in words, its bar, and the two things to do with it —
 * look through it, or say what is known already.
 */
function LevelCard({ set, progress, band }: { set: LibSet; progress: ReturnType<ReturnType<typeof useSetProgress>>; band: number }) {
  return (
    <div className="lib-level">
      <div className="lib-level-head">
        <span className="lib-band-n">{set.name.replace('HSK ', '')}</span>
        <span className="grow">
          <b>{set.name}</b>
          <span className="small muted">
            {progress.chars} of {set.chars.length.toLocaleString('en')} characters · {progress.words} of {set.words.length.toLocaleString('en')} words met
          </span>
        </span>
      </div>
      <Bar levels={progress.levels} />
      <div className="row">
        <Link className="btn tonal sm" to={paths.librarySet(set.id)}>
          Browse
        </Link>
        <Link className="btn quiet sm" to={paths.sweep(band <= 4 ? band : undefined)}>
          Check what you know
        </Link>
      </div>
    </div>
  );
}


/**
 * Printed sheets waiting to be marked, under Your lists (B1): one line, "2
 * printed sheets to mark", unfolding to each with Mark it and Dismiss.
 * Marking a sheet is something done with a list, not the first thing in the
 * Library, so it no longer stands at its top.
 *
 * States: folded; unfolded; a sheet dismissed (its row goes; the line goes
 * with the last).
 */
function SheetsToMark({ sheets }: { sheets: PrintedSheet[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lib-sheets">
      <div className="lib-sheets-head">
        <span className="small">
          {sheets.length} printed sheet{sheets.length === 1 ? '' : 's'} to mark
        </span>
        <button className="btn quiet sm lib-sheets-fold" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide' : 'Show'}
        </button>
      </div>
      {open && (
        <ul className="list">
          {sheets.map((w) => (
            <li key={w.id} className="lib-sheet">
              <span className="grow">
                <b>{w.name}</b>
                <span className="small muted">Printed {new Date(w.printedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</span>
              </span>
              <button className="btn quiet sm" onClick={() => discardSheet(w.id)}>
                Dismiss
              </button>
              <Link className="btn tonal sm" to={paths.gradeSheet(w.id)}>
                Mark it
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The 1000 commonest words, first on the page: a column a hundred, as high
 * as it is known, each a tap from its hundred; the next words not known yet,
 * each a tap from its drawer; and on to the first hundred not all known.
 *
 * States: nothing known yet (every column at its floor); all known (on to
 * the first hundred, to go over it).
 */
function CommonCard() {
  const lib = useLibrary();
  const know = useWordKnowledge();
  const openItem = useOpenItem();
  const all = useMemo(() => commonWords(lib), [lib]);
  const { shares, next } = useMemo(() => hundredsKnown(all, know), [all, know]);
  const known = shares.reduce((n, s) => n + s.known, 0);
  const met = useMemo(() => all.filter((w) => know.level(w.w) === 1).length, [all, know]);
  const fresh = useMemo(() => all.filter((w) => know.level(w.w) === 0).slice(0, 5), [all, know]);
  if (!all.length) return null;
  return (
    <section className="block">
      <h2 className="block-title">The words to know first</h2>
      <div className="lib-common">
        <div className="lib-common-head">
          <b>{all.length} commonest words</b>
          <Link className="btn quiet sm" to={paths.commonWords(next)}>
            Open
          </Link>
        </div>
        <p className="small lib-common-line">
          {known ? `You know ${known}${met ? ` and have met ${met}` : ''}.` : 'None marked known yet.'} Tap a hundred to work through it.
        </p>
        <div className="lib-cols-bar" role="group" aria-label="Each hundred, how much of it you know">
          {shares.map((sh, i) => (
            <Link key={i} to={paths.commonWords(i)} aria-label={`Words ${i * 100 + 1} to ${(i + 1) * 100}: ${sh.known} of ${sh.total} known`}>
              <i style={{ height: `${Math.max(6, Math.round(sh.share * 100))}%` }} />
            </Link>
          ))}
        </div>
        <div className="lib-cols-n" aria-hidden>
          {shares.map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        {fresh.length > 0 && (
          <>
            <p className="tiny muted lib-common-next">Next words not known yet</p>
            <ul className="hz-words lib-common-words">
              {fresh.map((w) => (
                <WordRow key={w.w} word={w.w} py={w.py} gloss={w.d} id={wordId(w.w)} level={0} onOpen={() => openItem(wordId(w.w))} />
              ))}
            </ul>
          </>
        )}
        <Link className="btn primary lib-common-go" to={paths.commonWords(next)}>
          Go on with {next * 100 + 1}–{(next + 1) * 100}
        </Link>
      </div>
    </section>
  );
}

/** Your books' words, a cover each along a slider, the one being read first; All opens them all. */
function BooksSlider() {
  const books = useBookWords();
  if (!books.length) return null;
  return (
    <section className="block">
      <div className="block-head">
        <h2 className="block-title">Words from your books</h2>
        <span className="spacer" />
        <Link className="btn quiet sm lib-more" to={paths.bookWords()}>
          All {books.length}
        </Link>
      </div>
      <div className="lib-slider" role="list">
        {books.map((b) => (
          <Link key={b.book.set.id} role="listitem" className="lib-book" to={paths.bookWordsOf(b.book.set.id)} aria-label={`${b.book.title}: ${freshLine(b)}`}>
            <BookCover book={b.book} width={104} bookmark={b.reading} />
            <b>{freshLine(b)}</b>
            <span className="small muted">{b.words.length} words in it</span>
            <i className="lib-share" aria-hidden>
              <i style={{ width: `${Math.round(((b.words.length - b.fresh) / b.words.length) * 100)}%` }} />
            </i>
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * The books of characters read on paper beside the app (domain/charBook): one
 * block of one height however many chapters come — a card a chapter along a
 * slider, like the topics, with how many of its characters are known, the
 * HSK bands they span and the bar; the book's total over it. “Known” counts as the topics count it,
 * level 2 and up; the bar shows the met ones too, in the lightest green.
 */
function CharBooks() {
  const lib = useLibrary();
  const collections = useStore((s) => s.collections);
  const progress = useSetProgress();
  const sets = useMemo(() => bookSets(lib).map((s) => withList(s, collections)), [lib, collections]);
  return (
    <>
      {BOOKS.map((book) => {
        const chapters = sets.filter((s) => s.id.startsWith(`book-${book.id}-`));
        const counts = chapters.map((s) => {
          const p = progress(s);
          return { set: s, known: p.levels[2] + p.levels[3], total: s.chars.length };
        });
        const known = counts.reduce((n, c) => n + c.known, 0);
        const total = counts.reduce((n, c) => n + c.total, 0);
        return (
          <section key={book.id} className="block">
            <div className="block-head">
              <h2 className="block-title">{book.title}</h2>
              <span className="spacer" />
              <span className="small muted">
                {known} of {total} known
              </span>
            </div>
            <div className="lib-slider" role="list">
              {counts.map(({ set: s, known: k, total: t }) => {
                const ch = chapterOfSetId(s.id)?.chapter;
                return (
                  <Link key={s.id} role="listitem" className="lib-topic lib-chapter-card" to={paths.librarySet(s.id)} aria-label={`${s.name}: ${k} of ${t} known`}>
                    <span className="hanzi lib-topic-zh" aria-hidden>
                      {s.chars.slice(0, 4).join('')}
                    </span>
                    <b>{ch ? `${ch.n}. ${ch.name}` : s.name}</b>
                    <span className="small muted">{k === t ? `all ${t} known` : `${k} of ${t} known`}</span>
                    <span className="tiny muted">{bandSpan(lib, s.chars)}</span>
                    <i className="lib-share" aria-hidden>
                      <i style={{ width: `${Math.round((k / Math.max(1, t)) * 100)}%` }} />
                    </i>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
