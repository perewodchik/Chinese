import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { CharacterEntry, Library } from '../../data/types';
import { bookEntryOf, chapterEntries, chapterSetId } from '../../domain/charBook';
import { partTies, sameKey, wordsOf } from '../../domain/charKeys';
import { charId, wordId } from '../../domain/ids';
import { partGloss } from '../../domain/library';
import { useOpenItem } from '../../navigation/itemDrawer';
import { paths } from '../../navigation/paths';
import { Glyph, PALETTE } from '../../ui/Glyph';
import { Say } from '../../ui/Say';
import { WordRow } from '../../ui/WordRow';
import { useWordKnowledge } from '../shared/useWordKnowledge';
import './keys.css';

/**
 * A character drawn in the colours of its parts, with each part beside it in
 * the same colour and what it means; the key — the radical it is filed under —
 * says so. When a book teaches the character, the chapter's other characters
 * with the same key, and those that share another part with it, follow: the
 * ties that turn a chapter into a few families.
 *
 * Nothing for a character of one part: there is nothing to take apart.
 */
export function KeyPicture({ c, lib, layout }: { c: CharacterEntry; lib: Library; layout: string }) {
  const openItem = useOpenItem();
  const found = bookEntryOf(c.c);
  const pile = useMemo(() => (found ? chapterEntries(found.book, found.entry.ch).map((e) => e.c) : []), [found]);
  const kin = useMemo(() => (found ? sameKey(lib, c, pile) : []), [found, lib, c, pile]);
  const ties = useMemo(() => (found ? partTies(lib, c, pile) : []), [found, lib, c, pile]);
  if (c.parts.length < 2) return null;
  const key = c.rad ?? '';
  const tinted = !!lib.strokes[c.c]?.g;
  return (
    <>
      <div className="subtle-rule" />
      <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>
        Built from <span className="tiny muted" style={{ fontWeight: 400 }}>{layout}</span>
      </h2>
      <div className="kp">
        <div className="kp-whole" aria-hidden>
          <Glyph char={c.c} strokes={lib.strokes} size={88} groups />
        </div>
        <ul className="kp-parts">
          {c.parts.map((p, i) => (
            <li key={i}>
              <span className="kp-part" style={tinted ? { color: PALETTE[i % PALETTE.length] } : undefined}>
                <Glyph char={p} strokes={lib.strokes} size={30} fit />
              </span>
              <span className="small">{partGloss(lib.components, c, p) || '—'}</span>
              {p === key && <span className="kp-key tiny">key</span>}
            </li>
          ))}
        </ul>
      </div>
      {found && (kin.length > 0 || ties.length > 0) && (
        <div className="kp-ties">
          {kin.length > 0 && (
            <p className="small">
              <span className="muted">Same key </span>
              <span className="hanzi">{key}</span>
              <span className="muted"> in chapter {found.entry.ch}: </span>
              {kin.map((k) => (
                <button key={k} className="kp-tie hanzi" onClick={() => openItem(charId(k))}>
                  {k}
                </button>
              ))}
            </p>
          )}
          {ties.map((t) => (
            <p key={t.part} className="small">
              <span className="muted">Also with </span>
              <span className="hanzi">{t.part}</span>
              <span className="muted">: </span>
              {t.chars.map((k) => (
                <button key={k} className="kp-tie hanzi" onClick={() => openItem(charId(k))}>
                  {k}
                </button>
              ))}
            </p>
          ))}
          <Link className="small" to={paths.librarySetKeys(chapterSetId(found.book, found.entry.ch))}>
            Chapter {found.entry.ch} by key
          </Link>
        </div>
      )}
    </>
  );
}

const FIRST = 6;

/**
 * A character's words in one short list: the book's first, marked, then the
 * library's common ones it does not have, as the same rows words have
 * everywhere. Six show; the rest on a tap, so the drawer stays short.
 */
export function DrawerWords({ c }: { c: CharacterEntry }) {
  const openItem = useOpenItem();
  const know = useWordKnowledge();
  const [all, setAll] = useState(false);
  const words = useMemo(() => wordsOf(c, bookEntryOf(c.c)?.entry ?? null), [c]);
  if (!words.length) return null;
  const shown = all ? words : words.slice(0, FIRST);
  return (
    <>
      <div className="subtle-rule" />
      <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>Words</h2>
      <ul className="hz-words drawer-words">
        {shown.map((w) => (
          <WordRow
            key={w.w}
            word={w.w}
            py={w.py}
            gloss={w.en}
            id={wordId(w.w)}
            level={know.level(w.w)}
            aside={w.book ? 'in the book' : undefined}
            onOpen={() => openItem(wordId(w.w))}
            actions={<Say text={w.w} />}
          />
        ))}
      </ul>
      {words.length > FIRST && (
        <button type="button" className="btn quiet sm" onClick={() => setAll((a) => !a)}>
          {all ? 'Fewer' : `All ${words.length}`}
        </button>
      )}
    </>
  );
}
