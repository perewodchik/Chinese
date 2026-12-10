import { useEffect, useMemo, useState } from 'react';
import { LEVEL_NAME, type Level } from '../../domain/memory';
import { wordId } from '../../domain/ids';
import type { SyllabusWord } from '../../data/types';
import { useOpenItem } from '../../navigation/itemDrawer';
import { oneOf, useQuery } from '../../navigation/query';
import { stored } from '../../platform/storage';
import { setLevel } from '../../store/commands';
import { Icon } from '../../ui/Icon';
import { LevelMark } from '../../ui/LevelMark';
import { useToast } from '../../ui/toast';
import { useWordKnowledge } from '../shared/useWordKnowledge';
import './wordlist.css';

/** A word on a list: the 1000 commonest (numbered), a book's, a topic's. */
export interface ListWord {
  w: string;
  py: string;
  d: string;
  /** its place among the commonest words, shown before it */
  n?: number;
  /** how much it is needed now, 0–10 (domain/wordNeed), shown before it in place of `n` */
  need?: number;
  /** its band's name under the score: HSK 3, Other, Name */
  band?: string;
  ex?: SyllabusWord['ex'];
}

const SHOWS = ['all', 'new', 'met', 'known'] as const;
type Show = (typeof SHOWS)[number];
const SHOW_LABEL: Record<Show, string> = { all: 'All', new: 'Not known', met: 'Met', known: 'Known' };
const inShow = (show: Show, level: Level) =>
  show === 'all' || (show === 'new' && level === 0) || (show === 'met' && level === 1) || (show === 'known' && level >= 2);

const EXAMPLES_KEY = 'hanzi.library.examples';
const STEP = 40;

/**
 * Words to work through, one row each: the word, its reading and meaning,
 * how well it is known (a tap steps it, 0 → 1 → 2 → 3 → 0), and, under it,
 * the sentences that use it. A tap on the word opens its drawer.
 *
 * Above them, what to show, as four counts that are the filter: All, Not
 * known, Met, Known, each with how many there are, and a line saying what is
 * shown. Select chooses many at once for Known or Not known, which a toast
 * can take back.
 *
 * States: nothing in the filter (a line says why); examples on or off (kept
 * on the device); choosing, with none or some chosen; more than a screenful
 * (Show more). A word stepped to another level stays where it is until the
 * filter changes, so nothing moves under the thumb.
 */
export function WordList({ words, where, resetKey }: { words: ListWord[]; where: string; resetKey: string }) {
  const scored = words.some((x) => x.need !== undefined);
  const know = useWordKnowledge();
  const openItem = useOpenItem();
  const toast = useToast();
  const [query, setQuery] = useQuery();
  const show = oneOf(query.get('show'), SHOWS, 'all');
  const [examples, setExamples] = useState(() => {
    try {
      return stored.get(EXAMPLES_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [cap, setCap] = useState(STEP);

  // The filter is applied when it changes, not on every step of a level: a row marked known stays in sight.
  const [kept, setKept] = useState<string[] | null>(null);
  useEffect(() => {
    setKept(null);
    setPicked(new Set());
    setCap(STEP);
  }, [show, resetKey]);
  const counts = useMemo(() => {
    const c: Record<Show, number> = { all: words.length, new: 0, met: 0, known: 0 };
    for (const x of words) {
      const l = know.level(x.w);
      if (l === 0) c.new += 1;
      else if (l === 1) c.met += 1;
      else c.known += 1;
    }
    return c;
  }, [words, know]);
  const matching = useMemo(() => words.filter((x) => inShow(show, know.level(x.w))).map((x) => x.w), [words, show, know]);
  useEffect(() => {
    if (kept === null) setKept(matching);
  }, [kept, matching]);
  const byW = useMemo(() => new Map(words.map((x) => [x.w, x])), [words]);
  const shown = (kept ?? matching).map((w) => byW.get(w)).filter((x): x is ListWord => Boolean(x));

  function toggleExamples() {
    setExamples((on) => {
      try {
        stored.set(EXAMPLES_KEY, on ? 'off' : 'on');
      } catch {
        // private browsing: it holds for this visit
      }
      return !on;
    });
  }

  /** Every chosen word to one level, with a toast that puts each back where it was. */
  function markChosen(level: Level) {
    const ws = [...picked];
    if (!ws.length) return;
    const before = new Map<Level, string[]>();
    for (const w of ws) {
      const l = know.level(w);
      before.set(l, [...(before.get(l) ?? []), w]);
    }
    setLevel(ws.map(wordId), level);
    setPicked(new Set());
    setChoosing(false);
    toast(`${ws.length} marked ${LEVEL_NAME[level].toLowerCase()}.`, {
      label: 'Undo',
      run: () => {
        for (const [l, list] of before) setLevel(list.map(wordId), l);
      },
    });
  }

  const allPicked = shown.length > 0 && shown.every((x) => picked.has(x.w));
  const said =
    show === 'all'
      ? `${words.length} word${words.length === 1 ? '' : 's'}, ${where}`
      : `${shown.length} of the ${words.length} ${show === 'known' ? 'are known' : show === 'met' ? 'are only met' : 'are not known yet'}, ${where}`;
  const empty =
    show === 'new'
      ? `Nothing new here: you have met every word, ${where}.`
      : show === 'met'
        ? 'No word here is only met.'
        : show === 'known'
          ? 'None known here yet. Tap the bars beside a word you know.'
          : 'No words here.';

  return (
    <div className="wl" data-choosing={choosing || undefined} data-scored={scored || undefined}>
      <div className="seg wl-show" role="group" aria-label="Show">
        {SHOWS.map((s) => (
          <button key={s} aria-pressed={show === s} onClick={() => setQuery('show', s, 'all')}>
            <span>{SHOW_LABEL[s]}</span>
            <small>{counts[s]}</small>
          </button>
        ))}
      </div>
      <div className="wl-tools">
        <button className="chip" aria-pressed={examples} onClick={toggleExamples}>
          Examples
        </button>
        <button className="chip wl-choose" aria-pressed={choosing} onClick={() => (setChoosing((c) => !c), setPicked(new Set()))}>
          {choosing ? 'Done' : 'Select'}
        </button>
        <span className="spacer" />
        {/* There from the start, unseen until choosing, so the row keeps its height. */}
        <button
          className="btn quiet sm wl-all"
          hidden={!choosing}
          onClick={() => setPicked(allPicked ? new Set() : new Set(shown.map((x) => x.w)))}
        >
          {allPicked ? 'Select none' : `Select all ${shown.length}`}
        </button>
      </div>
      <p className="small muted wl-said">{said}</p>

      {shown.length === 0 ? (
        <div className="empty compact">
          <span className="big">无</span>
          <p>{empty}</p>
        </div>
      ) : (
        <ol className="wl-rows">
          {shown.slice(0, cap).map((x) => {
            const level = know.level(x.w);
            const on = picked.has(x.w);
            const next = ((level + 1) % 4) as Level;
            return (
              <li key={x.w} className="wl-row">
                <div className="wl-line">
                  <button
                    className="wl-open"
                    aria-pressed={choosing ? on : undefined}
                    onClick={() =>
                      choosing
                        ? setPicked((p) => {
                            const n = new Set(p);
                            if (n.has(x.w)) n.delete(x.w);
                            else n.add(x.w);
                            return n;
                          })
                        : openItem(wordId(x.w))
                    }
                  >
                    <span className="wl-n" aria-hidden>
                      {choosing ? (
                        <span className="wl-tick" data-on={on || undefined}>
                          {on && <Icon name="check" size={14} />}
                        </span>
                      ) : x.need !== undefined ? (
                        <span className="wl-need">
                          <b>{x.need.toFixed(1)}</b>
                          <small>{x.band}</small>
                        </span>
                      ) : (
                        x.n
                      )}
                    </span>
                    <span className="hanzi wl-zh" lang="zh">
                      {x.w}
                    </span>
                    <span className="wl-said-it">
                      <span className="wl-py">{x.py}</span>
                      <span className="wl-d">{x.d}</span>
                    </span>
                  </button>
                  <button
                    className="wl-level"
                    data-level={level}
                    onClick={() => setLevel([wordId(x.w)], next)}
                    title={`${LEVEL_NAME[level]}. Tap for ${LEVEL_NAME[next]}`}
                    aria-label={`${x.w}: ${LEVEL_NAME[level]}. Tap for ${LEVEL_NAME[next]}`}
                  >
                    <LevelMark level={level} />
                    <span>{LEVEL_NAME[level]}</span>
                  </button>
                </div>
                {examples && x.ex && x.ex.length > 0 && (
                  <ul className="wl-ex">
                    {x.ex.map((e) => (
                      <li key={e.zh}>
                        <span className="hanzi" lang="zh">
                          {e.zh}
                        </span>
                        <span className="wl-ex-py">{e.py}</span>
                        <span className="wl-ex-en">{e.en}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {shown.length > cap && (
        <div className="wl-more">
          <button className="btn tonal" onClick={() => setCap((c) => c + STEP)}>
            Show {Math.min(STEP, shown.length - cap)} more
          </button>
        </div>
      )}

      {choosing && (
        <div className="tray wl-bar no-print" role="toolbar" aria-label="The chosen words">
          <span className="wl-bar-count">{picked.size ? `${picked.size} chosen` : 'Tap words to choose them'}</span>
          <button className="btn tonal sm" disabled={!picked.size} onClick={() => markChosen(0)}>
            Not known
          </button>
          <button className="btn primary sm" disabled={!picked.size} onClick={() => markChosen(2)}>
            Known
          </button>
        </div>
      )}
    </div>
  );
}
