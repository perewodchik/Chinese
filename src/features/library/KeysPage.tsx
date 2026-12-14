import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { CharacterEntry, Library } from '../../data/types';
import { ensureStrokes } from '../../data/load';
import { keyMap, partTies } from '../../domain/charKeys';
import { charId } from '../../domain/ids';
import { firstSense } from '../../domain/library';
import { useOpenItem } from '../../navigation/itemDrawer';
import { paths } from '../../navigation/paths';
import { useStore } from '../../store/store';
import { Glyph } from '../../ui/Glyph';
import { Icon } from '../../ui/Icon';
import { LevelMark } from '../../ui/LevelMark';
import { useTitle } from '../../ui/useTitle';
import { useLibrary } from '../shared/library';
import { useLevelOf } from '../shared/levels';
import { findSet } from '../shared/sets';
import './keys.css';

/**
 * A set's characters by key, at /library/:setId/keys: a book's chapter, a
 * topic or a list of one's own drawn as the families it is made of.
 *
 * Each key is a block: the key itself, what it means, and its characters,
 * each drawn in the colours of its parts — so the key shows as the same
 * colour-coded piece in every one of them. Under a block, the other parts
 * its characters share with the rest of the set: the ties between families.
 * A character alone with its key goes in the last block, its key beside it.
 *
 * States: a set with no characters (back to the set); characters the library
 * lacks (named at the end); every key used once (only the last block).
 */
export function KeysPage() {
  const { setId = '' } = useParams();
  const lib = useLibrary();
  const collections = useStore((s) => s.collections);
  const texts = useStore((s) => s.texts);
  const set = useMemo(() => findSet(lib, collections, setId, texts), [lib, collections, setId, texts]);
  useTitle(set ? `${set.name} by key` : 'Library');
  const pile = set?.chars ?? [];
  const map = useMemo(() => keyMap(lib, pile), [lib, pile]);

  // Outlines beyond the first bands come in a second file; until they do, the font stands in.
  const [, loaded] = useState(0);
  useEffect(() => {
    let live = true;
    void ensureStrokes(lib, [...pile, ...map.groups.map((g) => g.key)]).then(() => live && loaded((n) => n + 1));
    return () => {
      live = false;
    };
  }, [lib, pile, map]);

  if (!set) return <Navigate to={paths.library()} replace />;
  if (!set.chars.length) return <Navigate to={paths.librarySet(set.id)} replace />;
  const keys = map.groups.length + map.loners.length;

  return (
    <div className="set-page keys-page">
      <header className="page-head">
        <Link className="back-link" to={paths.librarySet(set.id)}>
          <Icon name="back" />
          {set.name}
        </Link>
        <span className="spacer" />
        <Link className="btn tonal sm" to={paths.librarySetStudy(set.id)}>
          Study
        </Link>
      </header>
      <h1 className="set-title">By key</h1>
      <p className="set-blurb">
        {set.chars.length} characters under {keys} keys. Each is drawn in the colours of its parts; the key is the part it
        is filed under.
      </p>

      {map.groups.map((g) => (
        <section key={g.key} className="block kg">
          <div className="kg-head">
            <span className="kg-key" aria-hidden>
              <Glyph char={g.key} strokes={lib.strokes} size={44} fit />
            </span>
            <span className="grow">
              <b>
                <span className="hanzi">{g.key}</span> {g.gloss}
              </b>
              <span className="small muted">{g.chars.length} characters</span>
            </span>
          </div>
          <KeyTiles lib={lib} chars={g.chars} />
          <Ties lib={lib} chars={g.chars} pile={pile} />
        </section>
      ))}

      {map.loners.length > 0 && (
        <section className="block kg">
          <h2 className="block-title">{map.groups.length ? 'One of a kind' : 'Every key once'}</h2>
          <KeyTiles lib={lib} chars={map.loners} showKey />
          <Ties lib={lib} chars={map.loners} pile={pile} />
        </section>
      )}

      {map.unknown.length > 0 && (
        <p className="small muted">
          Not shown: <span className="hanzi">{map.unknown.join(' ')}</span>, which this site’s dictionary does not have yet.
        </p>
      )}
    </div>
  );
}

function KeyTiles({ lib, chars, showKey }: { lib: Library; chars: readonly CharacterEntry[]; showKey?: boolean }) {
  const openItem = useOpenItem();
  const levelOf = useLevelOf();
  return (
    <div className="kg-tiles">
      {chars.map((c) => (
        <button key={c.c} type="button" className="kg-tile" onClick={() => openItem(charId(c.c))} aria-label={`${c.c}, ${c.py[0] ?? ''}: ${firstSense(c.def)}`}>
          <span className="kg-sq" aria-hidden>
            <Glyph char={c.c} strokes={lib.strokes} size={56} groups />
          </span>
          <span className="kg-py small">{c.py[0] ?? ''}</span>
          <span className="kg-en tiny muted">{showKey && c.rad ? `${c.rad} · ` : ''}{firstSense(c.def)}</span>
          <LevelMark level={levelOf(charId(c.c))} />
        </button>
      ))}
    </div>
  );
}

/** The parts other than the key that these characters share with others in the set, a line a part. */
function Ties({ lib, chars, pile }: { lib: Library; chars: readonly CharacterEntry[]; pile: readonly string[] }) {
  const openItem = useOpenItem();
  const ties = useMemo(() => {
    const byPart = new Map<string, Set<string>>();
    for (const c of chars) {
      for (const t of partTies(lib, c, pile)) {
        const s = byPart.get(t.part) ?? new Set<string>();
        s.add(c.c);
        for (const o of t.chars) s.add(o);
        byPart.set(t.part, s);
      }
    }
    return [...byPart].map(([part, s]) => ({ part, chars: [...s] }));
  }, [lib, chars, pile]);
  if (!ties.length) return null;
  return (
    <div className="kg-ties">
      {ties.map((t) => (
        <p key={t.part} className="small">
          <span className="muted">Shared </span>
          <span className="hanzi kg-part">{t.part}</span>
          <span className="muted"> {lib.components[t.part]?.def ? firstSense(lib.components[t.part]!.def) : ''}: </span>
          {t.chars.map((k) => (
            <button key={k} type="button" className="kp-tie hanzi" onClick={() => openItem(charId(k))}>
              {k}
            </button>
          ))}
        </p>
      ))}
    </div>
  );
}
