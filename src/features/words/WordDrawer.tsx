import { useFocusTrap } from '../../ui/useFocusTrap';
import { DockPin } from '../shared/DockPin';
import { useEffect, useMemo, useRef } from 'react';
import { Link, useMatch } from 'react-router';
import { useReadingShelf } from '../shared/readingShelf';
import { nextCollectionName } from '../../domain/collection';
import { charId, idValue, type ItemId } from '../../domain/ids';
import { firstSense } from '../../domain/library';
import { DAY } from '../../domain/memory';
import { hskLabel } from '../../domain/text';
import { listedParts } from '../../domain/wordlist';
import { wordInfo, wordsFromTexts } from '../../domain/words';
import { useOpenViewer } from '../../navigation/charViewer';
import { useOpenItem } from '../../navigation/itemDrawer';
import { paths } from '../../navigation/paths';
import { setShelfStudy } from '../../store/commands';
import { useStore } from '../../store/store';
import { Glyph } from '../../ui/Glyph';
import { Icon } from '../../ui/Icon';
import { LevelPicker } from '../../ui/LevelPicker';
import { useWordLevel } from '../shared/levels';
import { Say } from '../../ui/Say';
import { useSheetDrag } from '../../ui/useSheetDrag';
import { CollectionPicker, useCollect } from '../shared/collect';
import { WordPicture } from './WordPicture';
import { useLibrary } from '../shared/library';
import './words.css';

interface Props {
  id: ItemId;
  onClose: () => void;
  /** in the panel pinned beside the page rather than over it (navigation/wordDock) */
  docked?: boolean;
}

/**
 * One word, in a drawer over the page it was tapped on — at `?item=w东西`,
 * the way a character is at `?item=c东`.
 *
 * It is the answer to the question a passage raises: not what 东 means and
 * what 西 means, but what 东西 means, how it is read, what it is counted
 * with, and where you have met it. Its characters are one tap away, for when
 * the question is the other one.
 */
export function WordDrawer({ id, onClose, docked = false }: Props) {
  const lib = useLibrary();
  const collect = useCollect();
  const openItem = useOpenItem();
  const openViewer = useOpenViewer();
  const recall = useStore((s) => s.recall);
  const collections = useStore((s) => s.collections);
  const texts = useStore((s) => s.texts);
  const learned = useStore((s) => s.learned.has(id));
  const match = useMatch('/library/lists/:collectionId/*');
  const sheet = useSheetDrag(onClose);
  const { close } = sheet;

  useEffect(() => {
    // Beside the page it is part of the page: Escape is for what floats.
    if (docked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, docked]);

  const w = idValue(id);
  const shelfForGloss = useReadingShelf();
  // A word the dictionary lacks may still be glossed by a text: the one on
  // this shelf first, then any other — 热汤 is explained in every text it
  // turns up in, not only the one that glossed it.
  const fromText = useMemo(
    () =>
      shelfForGloss?.texts.flatMap((t) => t.vocab).find((v) => v.w === w && v.d) ??
      wordsFromTexts(lib, texts).find((v) => v.w === w) ??
      null,
    [shelfForGloss, w, lib, texts],
  );
  const info = wordInfo(lib, w);
  const chars = [...w];
  // A chunk the lists do not have is still the list words it is made of.
  const parts = info?.listed ? null : listedParts(lib, w);
  const partsBand = parts ? Math.max(...parts.map((p) => lib.byWord.get(p)?.hsk ?? 0)) : 0;
  // As the passage it was tapped in counts it: its own level, or its weakest character's.
  const level = useWordLevel()(w);
  const r = recall[id]?.recognise;
  const inCollections = collections.filter((c) => c.items.includes(id));
  // A text with an easier version is one text here too.
  const seenIn = useMemo(() => {
    const seen = new Set<string>();
    return texts
      .filter((t) => t.lines.some((l) => l.zh.includes(w)))
      .filter((t) => {
        const key = `${t.setId ?? ''}|${t.titleZh}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 5);
  }, [texts, w]);

  // A list Claude wrote to order explains its words for the situation it was
  // written for — worth more than a gloss where there is one.
  const explained = useMemo(
    () => collections.flatMap((c) => (c.words ?? []).filter((x) => x.w === w).map((cw) => ({ c, cw }))).slice(0, 2),
    [collections, w],
  );
  const fromList = explained[0]?.cw;

  const current = collections.find((x) => x.id === match?.params.collectionId) ?? null;
  // Opened from a text or a shelf: learning it means putting it on that shelf's list.
  const shelf = useReadingShelf();
  const onShelf = shelf?.set.study?.includes(id) ?? false;
  const line = useMemo(() => {
    for (const t of shelf?.texts ?? []) {
      const l = t.lines.find((x) => x.zh.includes(w));
      if (l) return l;
    }
    return null;
  }, [shelf, w]);
  const addTo = (target: string) => collect(target, [id], { newName: nextCollectionName(collections) });

  // R18: Tab goes round the drawer, not off into the page under it.
  const trapped = useRef<HTMLDivElement>(null);
  const loose = useRef<HTMLDivElement>(null);
  useFocusTrap(docked ? loose : trapped);

  return (
    <div className={docked ? 'drawer docked' : 'drawer'} data-leaving={sheet.leaving || undefined} onClick={docked ? undefined : close}>
      <div />
      <div
        ref={trapped}
        className="sheet"
        role={docked ? 'region' : 'dialog'}
        aria-modal={docked ? undefined : true}
        aria-label={w}
        onClick={(e) => e.stopPropagation()}
        {...sheet.sheetProps}
      >
        <div className="sheet-head">
          <div className="grip" {...sheet.gripProps} aria-hidden="true">
            <span />
          </div>
          <div className="row sheet-top" style={{ justifyContent: 'space-between' }}>
            <span className="row sheet-top-start">
              <button className="btn ghost sm close" onClick={close} aria-label={docked ? 'Clear the word' : 'Close'}>
                <Icon name="close" />
              </button>
              {!docked && <DockPin />}
            </span>
            <div className="row">
              {shelf ? (
                <button
                  className={`btn sm ${onShelf || docked ? 'tonal' : 'primary'}`}
                  onClick={() => setShelfStudy(shelf.set.id, [id], !onShelf)}
                  title={onShelf ? `On the ${shelf.set.name} list: tap to take it off` : `Add it to the ${shelf.set.name} list and to your cards`}
                >
                  {onShelf ? (
                    <>
                      <Icon name="check" /> On your list
                    </>
                  ) : (
                    <>
                      <Icon name="plus" /> Learn this word
                    </>
                  )}
                </button>
              ) : current ? (
                <button
                  className={docked ? 'btn sm tonal' : 'btn sm primary'}
                  disabled={current.items.includes(id)}
                  onClick={() => addTo(current.id)}
                >
                  {current.items.includes(id) ? `In ${current.name}` : `Add to ${current.name}`}
                </button>
              ) : (
                <CollectionPicker
                  placeholder="Learn it in…"
                  onPick={addTo}
                  style={{ width: 'auto', maxWidth: 190 }}
                />
              )}
            </div>
          </div>
        </div>

        <div className="word-hero">
          <span className="word-han hanzi" lang="zh-CN" data-len={Math.min(5, chars.length)}>
            {w}
          </span>
          <div className="word-said">
            <div className="row" style={{ gap: 8 }}>
              {(info ?? fromList ?? fromText) && <span className="word-py">{info?.py ?? fromList?.py ?? fromText?.py}</span>}
              <Say text={w} size="lg" />
              <button className="icon-btn word-full" onClick={() => openViewer(w, { from: 'item' })} aria-label="Full screen, stroke by stroke">
                <Icon name="expand" size={18} />
              </button>
            </div>
            <h1 className="word-meaning">
              {/* Off the lists, the sense a text or a list gave it beats the dictionary's first one. */}
              {(info?.listed ? info.d : null) ?? fromList?.d ?? fromText?.d ?? info?.d ?? 'Not in the dictionary'}
            </h1>
            <p className="tiny muted" style={{ margin: 0 }}>
              {info?.listed
                ? hskLabel(info.hsk)
                : parts
                  ? `${parts.join(' + ')} · ${hskLabel(partsBand)}`
                  : 'Off the HSK lists'}
              {info?.cl?.length ? ` · counted with ${info.cl.join('、')}` : ''}
            </p>
          </div>
        </div>

        {line && (
          <div className="word-here">
            <p className="hanzi word-here-zh" lang="zh-CN">
              {line.zh.split(w).flatMap((part, i) => (i ? [<mark key={i}>{w}</mark>, part] : [part]))}
            </p>
            {line.en && <p className="word-here-en">{line.en}</p>}
          </div>
        )}

        <WordPicture word={w} />

        {info?.alt?.length ? (
          <p className="small muted word-alt">
            {info.alt.map((a, i) => (
              <span key={a.py}>
                {i ? '; ' : 'Also read '}
                <span style={{ color: 'var(--accent)' }}>{a.py}</span> — {a.d}
              </span>
            ))}
          </p>
        ) : null}

        <div className="subtle-rule" />

        <dl className="kv">
          <dt>You</dt>
          <dd>
            <LevelPicker id={id} level={level} />
            {r && <span className="tiny muted level-next">{nextCheck(r.due, Date.now())}</span>}
          </dd>
          {r && (
            <>
              {/* The day it was first marked or first answered for — a renewed
                  claim keeps it, so it is when the word came into your life,
                  not when you last touched the button. */}
              <dt>{learned ? 'Learned' : 'Started'}</dt>
              <dd>{dateOf(r.since ?? r.last)}</dd>
            </>
          )}
          <dt>Collections</dt>
          <dd>
            {inCollections.length ? (
              <span className="pill-list">
                {inCollections.map((t) => (
                  <Link key={t.id} className="pill as-button" to={paths.collection(t.id, 'items')}>
                    {t.name}
                  </Link>
                ))}
              </span>
            ) : (
              <span className="muted">Not in any collection yet</span>
            )}
          </dd>
        </dl>

        <div className="subtle-rule" />
        <h2 className="word-h2">
          {chars.length > 1 ? 'Its characters' : 'The character'}{' '}
          <span className="tiny muted" style={{ fontWeight: 400 }}>
            · tap one for everything about it
          </span>
        </h2>
        <div className="word-chars">
          {chars.map((ch, i) => {
            const e = lib.byChar.get(ch);
            return (
              <button
                key={i}
                type="button"
                className="word-char"
                disabled={!e}
                onClick={() => openItem(charId(ch))}
              >
                <Glyph char={ch} strokes={lib.strokes} size={34} />
                <span className="meta">
                  <span className="py">{e?.py[0] ?? ''}</span>
                  <span className="d">{e ? firstSense(e.def) : 'not in the library'}</span>
                </span>
              </button>
            );
          })}
        </div>

        {explained.map(({ c, cw }) => (
          <div key={c.id}>
            <div className="subtle-rule" />
            <h2 className="word-h2">
              From “{c.name}”
            </h2>
            {cw.explain && (
              <p className="small" style={{ margin: '0 0 8px' }}>
                {cw.explain}
              </p>
            )}
            {cw.examples.map((x) => (
              <p key={x.zh} className="word-ex">
                <span className="hanzi zh" lang="zh-CN">
                  {x.zh}
                </span>
                <Say text={x.zh} />
                <span className="py">{x.py}</span>
                <span className="small muted">{x.en}</span>
              </p>
            ))}
          </div>
        ))}

        {info?.ex?.length ? (
          <>
            <div className="subtle-rule" />
            <h2 className="word-h2">In a sentence</h2>
            {info.ex.map((x) => (
              <p key={x.zh} className="word-ex">
                <span className="hanzi zh" lang="zh-CN">
                  {x.zh}
                </span>
                <Say text={x.zh} />
                <span className="py">{x.py}</span>
                <span className="small muted">{x.en}</span>
              </p>
            ))}
          </>
        ) : null}

        {seenIn.length > 0 && (
          <>
            <div className="subtle-rule" />
            <h2 className="word-h2">In your texts</h2>
            <span className="pill-list">
              {seenIn.map((t) => (
                <Link key={t.id} className="pill as-button" to={paths.text(t.id)}>
                  {t.titleZh || t.title}
                </Link>
              ))}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/** A day, short enough to sit in a table. */
const dateOf = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** When the word comes up in review next, said the way a person would. */
function nextCheck(due: number, now: number): string {
  if (due <= now) return 'asked about next time you review';
  const days = Math.round((due - now) / DAY);
  if (days <= 1) return 'asked about again tomorrow';
  return days < 31 ? `asked about again in ${days} days` : 'asked about again in a month or more';
}
