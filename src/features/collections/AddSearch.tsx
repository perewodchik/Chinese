import { useMemo, useState } from 'react';
import type { Collection } from '../../domain/collection';
import { itemsLabel, type ItemId } from '../../domain/ids';
import { poolFor, wordPoolFor } from '../../domain/library';
import { searchItems } from '../shared/itemSearch';
import { addItems, removeItems } from '../../store/commands';
import { ItemCard } from '../../ui/ItemCard';
import { useToast } from '../../ui/toast';
import { useLibrary } from '../shared/library';

interface Props {
  c: Collection;
  /** ids already sitting in some other collection */
  taken: ReadonlySet<ItemId>;
}

const LIMIT = 24;

/**
 * Adding by name.
 *
 * What was here before was a button that took the next N characters in
 * teaching order — fine for working through a band, useless for "I keep
 * getting 慢 wrong, put it in". Searching is the same thing done deliberately:
 * type a character, a reading or a meaning, click what you meant.
 *
 * Words are searched too — 东西, dongxi, "thing" — and marked 词 among the
 * characters, so the word 好 and the character 好 can both be found and told
 * apart.
 */
export function AddSearch({ c, taken }: Props) {
  const lib = useLibrary();
  const toast = useToast();
  const [q, setQ] = useState('');
  const pool = useMemo(() => [...poolFor(lib), ...wordPoolFor(lib)], [lib]);
  const inside = useMemo(() => new Set(c.items), [c.items]);

  const results = useMemo(() => searchItems(lib, pool, q, LIMIT), [q, pool, lib]);

  function toggle(id: ItemId, glyph: string) {
    if (inside.has(id)) {
      removeItems(c.id, [id]);
      return;
    }
    addItems(c.id, [id]);
    toast(`Added ${glyph}`);
  }

  return (
    <div className="add-search">
      <div className="row" style={{ gap: 8 }}>
        <input
          type="search"
          className="grow"
          value={q}
          aria-label="Add a character or a word"
          placeholder="Add — search 好, 东西, hao, good…"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) toggle(results[0].id, results[0].glyph);
            if (e.key === 'Escape') setQ('');
          }}
        />
        {q && (
          <button className="btn ghost sm" onClick={() => setQ('')}>
            Clear
          </button>
        )}
      </div>

      {q.trim() !== '' && (
        <div className="results">
          {results.length === 0 ? (
            <p className="small muted" style={{ margin: '10px 2px' }}>
              Nothing among the characters or the syllabus words matches “{q.trim()}”.
            </p>
          ) : (
            <>
              <p className="tiny muted" style={{ margin: '10px 2px 8px' }}>
                {itemsLabel(results.map((f) => f.id))} — click to put one in, click again to take it out.
                Enter adds the first.
              </p>
              <div className="grid results-grid">
                {results.map((f) => (
                  <ItemCard
                    key={f.id}
                    glyph={f.glyph}
                    py={f.py}
                    gloss={f.gloss}
                    strokes={lib.strokes}
                    size={38}
                    word={f.kind === 'word'}
                    index={inside.has(f.id) ? '✓' : undefined}
                    selected={inside.has(f.id)}
                    claimed={taken.has(f.id)}
                    title={
                      inside.has(f.id)
                        ? 'Already in this collection — click to take it out'
                        : taken.has(f.id)
                          ? 'In another collection'
                          : 'Click to add'
                    }
                    onClick={() => toggle(f.id, f.glyph)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
