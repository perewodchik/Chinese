import { ask } from '../../ui/dialogs';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import type { CharacterEntry, SyllabusWord } from '../../data/types';
import { nextCollectionName } from '../../domain/collection';
import { charId, itemsLabel, wordId, type ItemId } from '../../domain/ids';
import { collectedItems } from '../../domain/sweep';
import { LEVEL_NAME, type Level } from '../../domain/memory';
import { HanziTile } from '../../ui/HanziTile';
import { WordRow } from '../../ui/WordRow';
import { wordKnowledge } from '../../domain/words';
import { LevelBar, LevelMark } from '../../ui/LevelMark';
import { useLevelOf } from '../shared/levels';
import { setBrowseList, useOpenViewer } from '../../navigation/charViewer';
import { useOpenItem } from '../../navigation/itemDrawer';
import { paths } from '../../navigation/paths';
import { oneOf, useQuery } from '../../navigation/query';
import { createCollection, setLearned } from '../../store/commands';
import { useStore } from '../../store/store';
import { Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { Seg } from '../../ui/Seg';
import { useToast } from '../../ui/toast';
import { useSelectMode } from '../../ui/useRangeSelection';
import { useTitle } from '../../ui/useTitle';
import { useCollect } from '../shared/collect';
import { useLibrary } from '../shared/library';
import { useSetProgress } from './LibraryHome';
import { findSet } from '../shared/sets';
import { bandChoices, bySection, chapterOfSetId } from '../../domain/charBook';
import './home.css';

/** By how well it is known, from review alone: not yet (0), met (1), known (2 or 3). */
type Show = 'all' | 'none' | 'met' | 'known';
type Order = 'order' | 'strokes' | 'freq';
const showOf = (l: Level): Exclude<Show, 'all'> => (l === 0 ? 'none' : l === 1 ? 'met' : 'known');

// No "All" chip: a pressed filter is let go of by tapping it again.
const SHOWS: Array<{ id: Exclude<Show, 'all'>; label: string }> = [
  { id: 'none', label: 'Not known' },
  { id: 'met', label: 'Met' },
  { id: 'known', label: 'Known' },
];
const ORDERS: Array<{ id: Order; label: string }> = [
  { id: 'order', label: 'Teaching order' }, // “The book’s order” on a book's chapter
  { id: 'strokes', label: 'Fewest strokes first' },
  { id: 'freq', label: 'Commonest first' },
];

const itemsCount = (n: number) => `${n} character${n === 1 ? '' : 's'}`;

/** Squares at first, and more on asking: HSK 7–9 is eleven hundred of them. */
const STEP = 300;

/** Past this many, a page of families is a wall: a band has its own radicals page. */
const KEYS_MAX = 400;

/**
 * One set, at /library/:setId — a band, a topic or a list of your own: its
 * characters as squares from the exercise book, its words as rows, and what
 * you have learned of it.
 *
 * The page is for looking. What can be done with the set — print it, sort
 * what you know, look through it full screen, pick some out — is under ⋯, so
 * nothing stands between the title and the characters.
 */
export function SetPage() {
  const { setId = '' } = useParams();
  const lib = useLibrary();
  const navigate = useNavigate();
  const openItem = useOpenItem();
  const openViewer = useOpenViewer();
  const collect = useCollect();
  const toast = useToast();
  const collections = useStore((s) => s.collections);
  const learned = useStore((s) => s.learned);
  const levelOf = useLevelOf();
  const recall = useStore((s) => s.recall);
  const [query, setQuery] = useQuery();
  const [cap, setCap] = useState(STEP);
  const progress = useSetProgress();

  const texts = useStore((s) => s.texts);
  const set = useMemo(() => findSet(lib, collections, setId, texts), [lib, collections, setId, texts]);
  useTitle(set?.name ?? 'Library');
  const know = useMemo(() => wordKnowledge(lib, recall, collectedItems(collections)), [lib, recall, collections]);

  const hasBoth = Boolean(set?.chars.length && set.words.length);
  const tab = oneOf(query.get('tab'), ['chars', 'words'] as const, set && !set.chars.length ? 'words' : 'chars');
  const show = oneOf<Show>(query.get('show'), ['none', 'met', 'known'], 'all');
  const order = oneOf(query.get('order'), ORDERS.map((o) => o.id), 'order');

  // A book's chapter narrows to one HSK band, and shows under the book's own headings.
  const chapter = useMemo(() => chapterOfSetId(setId), [setId]);
  const bands = useMemo(() => (chapter && set ? bandChoices(lib, set.chars) : []), [chapter, set, lib]);
  const hsk = oneOf(query.get('hsk'), ['all', ...bands.map((b) => String(b.band))], 'all');

  const chars = useMemo(() => {
    if (!set) return [];
    const rows = set.chars.map((c) => lib.byChar.get(c)).filter((c): c is CharacterEntry => Boolean(c));
    const shown = rows
      .filter((c) => show === 'all' || showOf(levelOf(charId(c.c))) === show)
      .filter((c) => hsk === 'all' || String(c.hsk || 0) === hsk);
    if (order === 'strokes') return [...shown].sort((a, b) => (a.sc ?? 0) - (b.sc ?? 0) || a.i - b.i);
    if (order === 'freq') return [...shown].sort((a, b) => a.freq - b.freq);
    return shown;
  }, [set, lib, show, hsk, levelOf, order]);

  const words = useMemo(() => {
    if (!set) return [];
    const extra = new Map([...(set.preset?.words ?? []), ...(set.collection?.words ?? []), ...(set.extra ?? [])].map((w) => [w.w, w]));
    return set.words
      .map((w) => lib.byWord.get(w) ?? (extra.get(w) as SyllabusWord | undefined))
      .filter((w): w is SyllabusWord => Boolean(w))
      .filter((w) => show === 'all' || showOf(know.level(w.w)) === show);
  }, [set, lib, show, know]);

  // The full-screen view walks through what this page shows, in its order.
  const glyphs = useMemo(() => (tab === 'chars' ? chars.map((c) => c.c) : words.map((w) => w.w)), [tab, chars, words]);
  const offList = useMemo(() => new Map((set?.preset?.words ?? set?.collection?.words ?? set?.extra ?? []).map((w) => [w.w, w])), [set]);
  useEffect(() => {
    setBrowseList(glyphs, offList);
    return () => setBrowseList([]);
  }, [glyphs, offList]);

  const ordering = useMemo<ItemId[]>(
    () => (tab === 'chars' ? chars.map((c) => charId(c.c)) : words.map((w) => wordId(w.w))),
    [tab, chars, words],
  );
  const selection = useSelectMode(ordering);
  useEffect(() => setCap(STEP), [tab, show, hsk, order]);

  if (!set) return <Navigate to={paths.library()} replace />;
  // Counted over what is listed under it: the characters, or the words. Both at once gave "400 not known" over 248 squares.
  const done = progress(hasBoth ? (tab === 'chars' ? { ...set, words: [] } : { ...set, chars: [] }) : set);
  const band = /^hsk-(\d)$/.exec(set.id)?.[1];

  /** Printing a ready-made set makes it a list of yours, where its sheet is kept. */
  function print() {
    if (!set) return;
    if (set.collection) return navigate(paths.collection(set.collection.id));
    const items = set.chars.length ? set.chars.map(charId) : set.words.map(wordId);
    const c = createCollection({ name: set.name, items, presetId: set.id, words: set.preset?.words ?? set.extra });
    navigate(paths.collection(c.id));
  }

  /**
   * The whole band marked as known at once, for someone who has studied it
   * elsewhere: asked first, said in a toast that can take it back. Only what
   * was not marked already is marked, so Undo leaves the rest as it was.
   */
  async function knowAll() {
    if (!set) return;
    const fresh = [...set.chars.map(charId), ...set.words.map(wordId)].filter((id) => !learned.has(id));
    if (!fresh.length) return toast(`Everything in ${set.name} is marked already`);
    const counted = [set.chars.length && `${set.chars.length.toLocaleString('en')} characters`, set.words.length && `${set.words.length.toLocaleString('en')} words`].filter(Boolean).join(' and ');
    if (!(await ask({ title: `Mark the ${counted} of ${set.name} as learned?`, message: 'Cards will check them again within a few days.', yes: 'Mark them', no: 'Not now' }))) return;
    setLearned(fresh, true);
    toast(`Marked ${itemsLabel(fresh)} as learned`, { label: 'Undo', run: () => setLearned(fresh, false) });
  }

  function mark(value: boolean) {
    const picked = [...selection.selected];
    setLearned(picked, value);
    toast(value ? `Marked ${itemsLabel(picked)} as learned` : `${itemsLabel(picked)} no longer counted as learned`);
    selection.clear();
  }

  function addTo(target: string) {
    const made = collect(target, [...selection.selected], { newName: nextCollectionName(collections) });
    selection.clear();
    if (made && target === 'new') navigate(paths.collection(made.id, 'items'));
  }

  const tile = (c: CharacterEntry) => {
    const id = charId(c.c);
    return (
      <HanziTile
        key={c.c}
        text={c.c}
        py={c.py[0] ?? ''}
        gloss={c.def}
        level={levelOf(id)}
        picked={selection.on ? selection.selected.has(id) : undefined}
        onOpen={(shift) => (selection.on ? selection.toggle(id, shift) : openItem(id))}
      />
    );
  };

  const shown = tab === 'chars' ? chars : words;
  const isLearned = (id: ItemId) => (id.startsWith('w') ? know.status(id.slice(1)) === 'known' : learned.has(id));
  const others = collections.filter((c) => c.id !== set.collection?.id).slice(-3);

  return (
    <div className="set-page">
      <header className="page-head">
        <Link className="back-link" to={paths.library()}>
          <Icon name="back" />
          Library
        </Link>
        <span className="spacer" />
        <Menu label={<Icon name="more" size={22} />} title="What to do with it" className="icon-btn">
          {(close) => (
            <>
              <button role="menuitem" className="btn ghost sm" onClick={() => (close(), print())}>
                Print
                <span className="tiny muted">{set.collection ? 'its sheets, as you designed them' : 'it becomes one of your lists'}</span>
              </button>
              {glyphs.length > 0 && (
                <button role="menuitem" className="btn ghost sm" onClick={() => (close(), openViewer(glyphs[0]!))}>
                  Full screen
                  <span className="tiny muted">one {tab === 'chars' ? 'character' : 'word'} at a time, stroke by stroke</span>
                </button>
              )}
              {band && (
                <button role="menuitem" className="btn ghost sm" onClick={() => (close(), knowAll())}>
                  I know all of these
                  <span className="tiny muted">every character and word of {set.name}, at once</span>
                </button>
              )}
              {band && Number(band) <= 4 && (
                <button role="menuitem" className="btn ghost sm" onClick={() => (close(), navigate(paths.sweep(Number(band))))}>
                  Check them one by one
                  <span className="tiny muted">known, not sure or new, word by word</span>
                </button>
              )}
              <button role="menuitem" className="btn ghost sm" onClick={() => (close(), selection.toggleMode())}>
                {selection.on ? 'Stop picking' : 'Pick some out'}
                <span className="tiny muted">to mark them learned or put them in a list</span>
              </button>
              {set.collection && set.group === 'mine' && (
                <button role="menuitem" className="btn ghost sm" onClick={() => (close(), navigate(paths.collection(set.collection!.id, 'items')))}>
                  Change what is in it
                </button>
              )}
              {tab === 'chars' && (
                <div className="menu-group" role="group" aria-label="Order">
                  {ORDERS.map((o) => (
                    <button
                      key={o.id}
                      role="menuitemradio"
                      aria-checked={order === o.id}
                      className="btn ghost sm"
                      onClick={() => (close(), setQuery('order', o.id, 'order'))}
                    >
                      {o.id === 'order' && chapter ? 'The book’s order' : o.label}
                      {order === o.id && <Icon name="check" size={16} />}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </Menu>
      </header>

      <h1 className="set-title">{set.name}</h1>
      {set.blurb && <p className="set-blurb">{set.blurb}</p>}
      {set.chars.length > 1 && set.chars.length <= KEYS_MAX && (
        <div className="set-study">
          <Link className="btn tonal sm" to={paths.librarySetStudy(set.id)}>
            Study
          </Link>
          <Link className="btn quiet sm" to={paths.librarySetKeys(set.id)}>
            By key
          </Link>
        </div>
      )}
      {set.missing && set.missing.length > 0 && (
        <p className="small muted">
          Not shown: <span className="hanzi">{set.missing.join(' ')}</span>, which this site’s dictionary does not have yet.
        </p>
      )}

      <div className="set-done">
        <span className="small set-levels">
          {([3, 2, 1, 0] as const).map((l) => (
            <span key={l} className="set-level">
              <LevelMark level={l} /> <b>{done.levels[l]}</b> {LEVEL_NAME[l].toLowerCase()}
            </span>
          ))}
        </span>
        <LevelBar levels={done.levels} />
      </div>

      <div className="set-filter">
        {hasBoth && (
          <Seg
            label="Show"
            value={tab}
            options={[
              { id: 'chars', label: `Characters ${set.chars.length.toLocaleString('en')}` },
              { id: 'words', label: `Words ${set.words.length.toLocaleString('en')}` },
            ]}
            onChange={(t) => setQuery('tab', t, set.chars.length ? 'chars' : 'words')}
          />
        )}
        <div className="chips">
          {SHOWS.map((s) => {
            const on = show === s.id;
            return (
              <button key={s.id} className="chip" aria-pressed={on} onClick={() => setQuery('show', on ? 'all' : s.id, 'all')}>
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
      {bands.length > 1 && (
        <div className="chips set-bands" role="group" aria-label="HSK level" data-wraps>
          <span className="small muted" aria-hidden>
            HSK
          </span>
          {bands.map((b) => {
            const on = hsk === String(b.band);
            return (
              <button key={b.band} className="chip" aria-pressed={on} aria-label={`HSK ${b.label}, ${itemsCount(b.n)}`} onClick={() => setQuery('hsk', on ? 'all' : String(b.band), 'all')}>
                {b.label} <span className="count">{b.n}</span>
              </button>
            );
          })}
        </div>
      )}

      {selection.on && (
        <div className="set-picking">
          <span className="small">
            {selection.selected.size ? `${selection.selected.size} picked` : 'Tap the ones you want'}
          </span>
          <span className="spacer" />
          {selection.selected.size > 0 && (
            <button className="btn quiet sm" onClick={selection.clear}>
              Clear
            </button>
          )}
          <button className="btn quiet sm" onClick={selection.toggleMode}>
            Done
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="muted set-empty">Nothing here with that filter.</p>
      ) : tab === 'chars' ? (
        chapter && order === 'order' ? (
          bySection(chapter.book, chapter.chapter.n, chars.slice(0, cap).map((c) => c.c)).map(({ section, page, chars: own }) => (
            <section key={section?.id ?? 'opening'} className="set-section">
              <h2 className="block-title">
                {section?.name ?? 'Opening page'} {section && <span className="hanzi">{section.zh}</span>}
                <span className="small muted">page {page}</span>
              </h2>
              <div className="hz-tiles">{own.map((c) => tile(lib.byChar.get(c)!))}</div>
            </section>
          ))
        ) : (
          <div className="hz-tiles">{chars.slice(0, cap).map(tile)}</div>
        )
      ) : (
        <ul className="hz-words" data-cols="2">
          {words.slice(0, cap).map((w) => {
            const id = wordId(w.w);
            return (
              <WordRow
                key={w.w}
                word={w.w}
                py={w.py}
                gloss={w.d}
                id={id}
                level={know.level(w.w)}
                picked={selection.on ? selection.selected.has(id) : undefined}
                onOpen={(shift) => (selection.on ? selection.toggle(id, shift) : openItem(id))}
              />
            );
          })}
        </ul>
      )}

      {shown.length > cap && (
        <div className="page-foot" style={{ justifyItems: 'center' }}>
          <button className="btn tonal" onClick={() => setCap((c) => c + STEP)}>
            Show {Math.min(STEP, shown.length - cap)} more
          </button>
        </div>
      )}

      {selection.selected.size > 0 && (
        <div className="tray set-tray">
          <span className="spacer" />
          <Menu label="Add to a list" className="btn sm" title="Add to a list" up>
            {(close) => (
              <>
                {others.map((c) => (
                  <button key={c.id} role="menuitem" className="btn ghost sm" onClick={() => (close(), addTo(c.id))}>
                    {c.name}
                  </button>
                ))}
                <button role="menuitem" className="btn ghost sm" onClick={() => (close(), addTo('new'))}>
                  A new list
                </button>
              </>
            )}
          </Menu>
          {/* Learned when they all are already; otherwise the way to make them so. */}
          {[...selection.selected].every((id) => isLearned(id)) ? (
            <button className="btn sm" onClick={() => mark(false)}>
              Not learned
            </button>
          ) : (
            <button className="btn sm tonal" onClick={() => mark(true)}>
              Mark learned
            </button>
          )}
        </div>
      )}
    </div>
  );
}
