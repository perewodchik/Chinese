import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { CharacterEntry, Library } from '../../data/types';
import { ensureStrokes } from '../../data/load';
import { bookEntryOf } from '../../domain/charBook';
import { buildRounds, builtRight, flipOrder, keyRounds, seeded, type BuildRound, type KeyRound } from '../../domain/charDrills';
import { keyGloss } from '../../domain/charKeys';
import { charId, itemsLabel } from '../../domain/ids';
import { firstSense } from '../../domain/library';
import { paths } from '../../navigation/paths';
import { oneOf, useQuery } from '../../navigation/query';
import { setLearned } from '../../store/commands';
import { useStore } from '../../store/store';
import { Glyph } from '../../ui/Glyph';
import { Icon } from '../../ui/Icon';
import { Say } from '../../ui/Say';
import { Seg } from '../../ui/Seg';
import { useToast } from '../../ui/toast';
import { useTitle } from '../../ui/useTitle';
import { useLevelOf } from '../shared/levels';
import { useLibrary } from '../shared/library';
import { findSet } from '../shared/sets';
import './keys.css';
import './study.css';

type Mode = 'flip' | 'key' | 'build';
const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'flip', label: 'Flip' },
  { id: 'key', label: 'Which key' },
  { id: 'build', label: 'Build it' },
];

/**
 * Study a set's characters, at /library/:setId/study: a book's chapter, a
 * topic or a list of one's own, in three small drills (domain/charDrills).
 *
 * Flip shows a character and asks you to recall it, what is not known yet
 * first; at the end the ones you knew can be marked learned, with an Undo.
 * Which key and Build it are quizzes on the parts: one try each, the answer
 * shown in the colours of its parts either way. None of them reaches the
 * review schedule: help is free and a round is only practice.
 *
 * States: a set of no characters (back to the set); a set with too few
 * characters of parts for a quiz (said so); the end of a round.
 */
export function StudyPage() {
  const { setId = '' } = useParams();
  const lib = useLibrary();
  const collections = useStore((s) => s.collections);
  const texts = useStore((s) => s.texts);
  const set = useMemo(() => findSet(lib, collections, setId, texts), [lib, collections, setId, texts]);
  useTitle(set ? `Study ${set.name}` : 'Library');
  const [query, setQuery] = useQuery();
  const mode = oneOf<Mode>(query.get('mode'), ['flip', 'key', 'build'], 'flip');
  const [seed, setSeed] = useState(() => Date.now() % 1_000_000);
  const pile = useMemo(() => set?.chars ?? [], [set]);
  const keyR = useMemo(() => keyRounds(lib, pile, seeded(seed)), [lib, pile, seed]);
  const buildR = useMemo(() => buildRounds(lib, pile, seeded(seed)), [lib, pile, seed]);

  const [, loaded] = useState(0);
  useEffect(() => {
    let live = true;
    const parts = pile.flatMap((c) => lib.byChar.get(c)?.parts ?? []);
    void ensureStrokes(lib, [...pile, ...parts]).then(() => live && loaded((n) => n + 1));
    return () => {
      live = false;
    };
  }, [lib, pile]);

  if (!set) return <Navigate to={paths.library()} replace />;
  if (!set.chars.length) return <Navigate to={paths.librarySet(set.id)} replace />;
  const again = () => setSeed((s) => s + 1);

  return (
    <div className="set-page study-page">
      <header className="page-head">
        <Link className="back-link" to={paths.librarySet(set.id)}>
          <Icon name="back" />
          {set.name}
        </Link>
        <span className="spacer" />
        <Link className="btn quiet sm" to={paths.librarySetKeys(set.id)}>
          By key
        </Link>
      </header>
      <Seg label="Drill" value={mode} options={MODES} onChange={(m) => (setQuery('mode', m, 'flip'), again())} />
      {mode === 'flip' && <Flip key={`f${seed}`} lib={lib} pile={pile} seed={seed} onAgain={again} />}
      {mode === 'key' && <WhichKey key={`k${seed}`} lib={lib} rounds={keyR} onAgain={again} />}
      {mode === 'build' && <Build key={`b${seed}`} lib={lib} rounds={buildR} onAgain={again} />}
    </div>
  );
}

/** What there is to say of a character once it is shown: the book's hint, else the dictionary's story. */
function hintOf(c: CharacterEntry): string {
  return bookEntryOf(c.c)?.entry.hint ?? c.ety?.hint ?? '';
}

/** The character in a 田字格 square, in ink or in its parts' colours. */
function Square({ lib, c, coloured, size = 132 }: { lib: Library; c: string; coloured: boolean; size?: number }) {
  return (
    <span className="st-square" style={{ width: size + 16, height: size + 16 }}>
      <Glyph char={c} strokes={lib.strokes} size={size} groups={coloured} guide />
    </span>
  );
}

function Count({ at, of }: { at: number; of: number }) {
  return (
    <p className="st-count small muted">
      {Math.min(at + 1, of)} of {of}
    </p>
  );
}

/** The answer side: reading, meaning, the hint, and a word or two. */
function Answer({ lib, c }: { lib: Library; c: CharacterEntry }) {
  const words = bookEntryOf(c.c)?.entry.words ?? c.words.map((w) => ({ w: w.w, py: w.p, en: w.d }));
  const hint = hintOf(c);
  return (
    <div className="st-answer">
      <p className="st-reading">
        <span className="st-py">{c.py[0]}</span>
        <Say text={c.c} />
        <span className="st-en">{firstSense(c.def)}</span>
      </p>
      {c.parts.length > 1 && (
        <p className="st-parts small">
          {c.parts.map((p, i) => (
            <span key={i}>
              {i > 0 && <span className="muted"> + </span>}
              <span className="hanzi">{p}</span> <span className="muted">{lib.components[p]?.def ? firstSense(lib.components[p]!.def) : ''}</span>
            </span>
          ))}
        </p>
      )}
      {hint && <p className="hint st-hint">{hint}</p>}
      {words.length > 0 && (
        <p className="small st-words">
          {words.slice(0, 2).map((w, i) => (
            <span key={w.w}>
              {i > 0 && ', '}
              <span className="hanzi">{w.w}</span> <span className="st-py-sm">{w.py}</span> {firstSense(w.en)}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function Flip({ lib, pile, seed, onAgain }: { lib: Library; pile: readonly string[]; seed: number; onAgain: () => void }) {
  const levelOf = useLevelOf();
  const toast = useToast();
  const order = useMemo(
    () => flipOrder(pile.filter((c) => lib.byChar.has(c)), (c) => levelOf(charId(c)) >= 2, seeded(seed)),
    // the order is fixed for the round, even as marks come in
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lib, pile, seed],
  );
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const [knew, setKnew] = useState<string[]>([]);
  const [marked, setMarked] = useState(false);
  const c = lib.byChar.get(order[at] ?? '');

  if (!c) {
    const fresh = knew.filter((k) => levelOf(charId(k)) < 2);
    const ids = fresh.map(charId);
    return (
      <div className="st-stage st-end">
        <p className="st-big">
          You knew {knew.length} of {order.length}
        </p>
        {knew.length > 0 && (
          <p className="hanzi st-knew" lang="zh">
            {knew.join(' ')}
          </p>
        )}
        <div className="st-actions">
          {ids.length > 0 && !marked && (
            <button
              className="btn primary"
              onClick={() => {
                setLearned(ids, true);
                setMarked(true);
                toast(`Marked ${itemsLabel(ids)} as learned`, { label: 'Undo', run: () => (setLearned(ids, false), setMarked(false)) });
              }}
            >
              Mark {ids.length} as learned
            </button>
          )}
          <button className={ids.length > 0 && !marked ? 'btn tonal' : 'btn primary'} onClick={onAgain}>
            Go again
          </button>
        </div>
      </div>
    );
  }

  const next = (got: boolean) => {
    if (got) setKnew((k) => [...k, c.c]);
    setShown(false);
    setAt((a) => a + 1);
  };

  return (
    <div className="st-stage">
      <Count at={at} of={order.length} />
      <button type="button" className="st-card" onClick={() => setShown(true)} aria-label={shown ? c.c : 'Show the answer'}>
        <Square lib={lib} c={c.c} coloured={shown} />
      </button>
      <div className="st-below">
        {shown ? <Answer lib={lib} c={c} /> : <p className="small muted st-ask">Say it, and what it means, then tap the square.</p>}
      </div>
      <div className="st-actions">
        {shown ? (
          <>
            <button className="btn tonal" onClick={() => next(false)}>
              Not yet
            </button>
            <button className="btn primary" onClick={() => next(true)}>
              I knew it
            </button>
          </>
        ) : (
          <button className="btn primary" onClick={() => setShown(true)}>
            Show
          </button>
        )}
      </div>
    </div>
  );
}

function QuizEnd({ right, of, onAgain }: { right: number; of: number; onAgain: () => void }) {
  return (
    <div className="st-stage st-end">
      <p className="st-big">
        {right} of {of} right
      </p>
      <div className="st-actions">
        <button className="btn primary" onClick={onAgain}>
          Go again
        </button>
      </div>
    </div>
  );
}

function TooFew() {
  return <p className="small muted st-few">Too few characters built from parts here for this one. Flip works for any set.</p>;
}

function WhichKey({ lib, rounds, onAgain }: { lib: Library; rounds: KeyRound[]; onAgain: () => void }) {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  if (!rounds.length) return <TooFew />;
  const r = rounds[at];
  if (!r) return <QuizEnd right={right} of={rounds.length} onAgain={onAgain} />;
  const done = picked !== null;
  const pick = (k: string) => {
    if (done) return;
    setPicked(k);
    if (k === r.answer) setRight((n) => n + 1);
  };
  return (
    <div className="st-stage">
      <Count at={at} of={rounds.length} />
      <Square lib={lib} c={r.c.c} coloured={done} />
      <p className="small muted st-ask">Which key is it filed under?</p>
      <div className="st-options st-options-4">
        {r.options.map((k) => (
          <button
            key={k}
            type="button"
            className="st-option"
            data-state={done ? (k === r.answer ? 'right' : k === picked ? 'wrong' : undefined) : undefined}
            onClick={() => pick(k)}
          >
            <Glyph char={k} strokes={lib.strokes} size={40} fit />
            <span className="tiny muted">{keyGloss(lib, k)}</span>
          </button>
        ))}
      </div>
      <div className="st-below">{done && <Answer lib={lib} c={r.c} />}</div>
      <div className="st-actions">
        <button className="btn primary" disabled={!done} onClick={() => (setPicked(null), setAt((a) => a + 1))}>
          Next
        </button>
      </div>
    </div>
  );
}

function Build({ lib, rounds, onAgain }: { lib: Library; rounds: BuildRound[]; onAgain: () => void }) {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [right, setRight] = useState(0);
  if (!rounds.length) return <TooFew />;
  const r = rounds[at];
  if (!r) return <QuizEnd right={right} of={rounds.length} onAgain={onAgain} />;
  const done = picked.length === r.answer.length;
  const ok = done && builtRight(r, picked);
  const toggle = (p: string) => {
    if (done) return;
    const next = picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p];
    setPicked(next);
    if (next.length === r.answer.length && builtRight(r, next)) setRight((n) => n + 1);
  };
  return (
    <div className="st-stage">
      <Count at={at} of={rounds.length} />
      <div className="st-card st-build">
        {done ? (
          <Square lib={lib} c={r.c.c} coloured />
        ) : (
          <span className="st-square st-empty" style={{ width: 148, height: 148 }}>
            <span className="st-py">{r.c.py[0]}</span>
            <span className="small">{firstSense(r.c.def)}</span>
          </span>
        )}
      </div>
      <p className="small muted st-ask">
        Pick its {r.answer.length} parts{done ? (ok ? ': right' : ': not quite') : ''}
      </p>
      <div className="st-options st-options-6">
        {r.options.map((p) => (
          <button
            key={p}
            type="button"
            className="st-option"
            aria-pressed={picked.includes(p)}
            data-state={done ? (r.answer.includes(p) ? 'right' : picked.includes(p) ? 'wrong' : undefined) : undefined}
            onClick={() => toggle(p)}
          >
            <Glyph char={p} strokes={lib.strokes} size={40} fit />
            <span className="tiny muted">{lib.components[p]?.def ? firstSense(lib.components[p]!.def) : ''}</span>
          </button>
        ))}
      </div>
      <div className="st-below">{done && <Answer lib={lib} c={r.c} />}</div>
      <div className="st-actions">
        {!done && picked.length > 0 && (
          <button className="btn tonal" onClick={() => setPicked([])}>
            Clear
          </button>
        )}
        <button className="btn primary" disabled={!done} onClick={() => (setPicked([]), setAt((a) => a + 1))}>
          Next
        </button>
      </div>
    </div>
  );
}
