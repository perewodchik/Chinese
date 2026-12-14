import { useEffect, useMemo, useState } from 'react';
import { isWordId, type ItemId, idValue } from '../domain/ids';
import { factsOf, poolFor, wordPoolFor } from '../domain/library';
import { itemForToken } from '../domain/words';
import { useOpenItem } from '../navigation/itemDrawer';
import { noteLooked, useLooked } from '../navigation/wordDock';
import { DockPin } from '../features/shared/DockPin';
import { Icon } from '../ui/Icon';
import { WordRow } from '../ui/WordRow';
import { useLevelOf } from '../features/shared/levels';
import { useWordKnowledge } from '../features/shared/useWordKnowledge';
import { ItemDrawer } from '../features/library/ItemDrawer';
import { searchItems } from '../features/shared/itemSearch';
import { useLibrary } from '../features/shared/library';
import { useReadingShelf } from '../features/shared/readingShelf';
import { WordDrawer } from '../features/words/WordDrawer';

const flatten = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s1-5]/g, '');

interface Found {
  id: ItemId;
  glyph: string;
  py: string;
  gloss: string;
}

/**
 * The word panel pinned to the right of the page on a wide screen: search
 * at its top, always there; under it the word or character tapped last, as
 * the drawer shows it, or what was found, or the words looked at lately.
 * Nothing here covers the page: the middle column narrows instead.
 */
export function WordSide({ item, onClose }: { item: ItemId | null; onClose: () => void }) {
  const lib = useLibrary();
  const openItem = useOpenItem();
  const shelf = useReadingShelf();
  const looked = useLooked();
  const [q, setQ] = useState('');

  // A word tapped on the page takes the panel, whatever was being searched.
  useEffect(() => {
    if (!item) return;
    noteLooked(item);
    setQ('');
  }, [item]);

  const pool = useMemo(() => [...poolFor(lib), ...wordPoolFor(lib)], [lib]);
  const found = useMemo(() => {
    const query = q.trim();
    if (!query) return null;
    const key = flatten(query);
    const lower = query.toLowerCase();
    const inBook: Found[] = [];
    const seen = new Set<string>();
    for (const t of shelf?.texts ?? []) {
      for (const v of t.vocab) {
        if (seen.has(v.w)) continue;
        if (v.w.includes(query) || (key && flatten(v.py).startsWith(key)) || v.d.toLowerCase().includes(lower)) {
          seen.add(v.w);
          inBook.push({ id: itemForToken(lib, v.w), glyph: v.w, py: v.py, gloss: v.d });
        }
      }
    }
    // 山 the character and 山 the word are one line here: the panel shows whichever opens.
    const dictionary = searchItems(lib, pool, query, 40)
      .filter((f) => !seen.has(f.glyph) && (seen.add(f.glyph), true))
      .slice(0, 20)
      .map((f) => ({ id: f.id, glyph: f.glyph, py: f.py, gloss: f.gloss }));
    return { inBook: inBook.slice(0, 6), dictionary };
  }, [q, shelf, lib, pool]);

  const pick = (id: ItemId) => {
    setQ('');
    openItem(id);
  };
  const lately = looked.filter((id) => id !== item).slice(0, 6);

  return (
    <aside className="word-side" aria-label="Words">
      <div className="word-side-head">
        <label className="search word-side-search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A word, pinyin or meaning" aria-label="Look up a word or a character" />
        </label>
        <DockPin />
      </div>
      <div className="word-side-body">
        {found ? (
          <div className="word-side-found">
            {found.inBook.length > 0 && <Rows title={`In ${shelf?.set.name ?? 'this book'}`} rows={found.inBook} onPick={pick} />}
            {found.dictionary.length > 0 && <Rows title="In the dictionary" rows={found.dictionary} onPick={pick} />}
            {found.inBook.length + found.dictionary.length === 0 && (
              <p className="small muted word-side-note">Nothing found. Try the character itself, its pinyin without tones, or an English word.</p>
            )}
          </div>
        ) : item ? (
          isWordId(item) ? (
            <WordDrawer key={item} id={item} onClose={onClose} docked />
          ) : (
            <ItemDrawer key={item} id={item} onClose={onClose} docked />
          )
        ) : (
          <p className="small muted word-side-note">Tap a word on the page to see it here, or look one up: 好, hao or good.</p>
        )}
        {!found && lately.length > 0 && (
          <section className="word-side-lately">
            <h2 className="word-h2">Looked at lately</h2>
            <span className="pill-list">
              {lately.map((id) => (
                <button key={id} className="pill as-button hanzi" onClick={() => pick(id)} title={factsOf(lib, id)?.gloss}>
                  {idValue(id)}
                </button>
              ))}
            </span>
          </section>
        )}
      </div>
    </aside>
  );
}

function Rows({ title, rows, onPick }: { title: string; rows: Found[]; onPick: (id: ItemId) => void }) {
  const levelOf = useLevelOf();
  const know = useWordKnowledge();
  return (
    <section>
      <h2 className="word-side-title">{title}</h2>
      <ul className="hz-words word-side-rows">
        {rows.map((r) => (
          <WordRow
            key={r.id}
            word={r.glyph}
            py={r.py}
            gloss={r.gloss}
            id={r.id}
            level={isWordId(r.id) ? know.level(idValue(r.id)) : levelOf(r.id)}
            onOpen={() => onPick(r.id)}
          />
        ))}
      </ul>
    </section>
  );
}
