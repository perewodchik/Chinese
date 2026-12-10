import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Library } from '../../data/types';
import { charId, type ItemId } from '../../domain/ids';
import { alignPinyin, charLevels as countLevels, paragraphs, stepsAbove, wordBands, type Token } from '../../domain/reading';
import { segment, writerHints } from '../../domain/segment';
import { itemForToken } from '../../domain/words';
import { pictureAbove } from '../../domain/pictures';
import { helpedPassages } from '../../domain/helpReading';
import { InkLayer, type InkSetup } from './Ink';
import { hskLabel, isHanzi, type GeneratedText } from '../../domain/text';
import { useOpenItem } from '../../navigation/itemDrawer';
import { useLevelOf, useWordLevel } from '../shared/levels';
import { useLibrary } from '../shared/library';
import { Comic } from './Comic';
import { ParagraphPicture, type PictureMark } from './ParagraphPicture';
import { SceneView } from './SceneView';
import { StoryChoices, StoryMap } from './StoryPath';
import { useHold } from './useHold';
import type { Peeked } from './WordPeek';
import type { PictureMode, PinyinMode, TranslationMode } from './readerView';
import './stories.css';

/** What the reader has switched on, shared by every passage on the page. */
export interface ReaderView {
  layout: 'paragraph' | 'sentences';
  pinyin: PinyinMode;
  translation: TranslationMode;
  traditional: boolean;
  /** underline the words you do not know yet, and the ones you are learning */
  markUnknown: boolean;
  /** underline words above the band below */
  markAbove: boolean;
  target: number;
  /** a dialogue drawn as speech bubbles from faces */
  comic: boolean;
  /** the pictures above or beside the paragraphs */
  pictures: PictureMode;
  /** each paragraph's new words with their pinyin and meaning, in the margin or under it */
  glosses: boolean;
  /**
   * Read with help, Frank's way (docs/frank-reading.md): each paragraph first
   * with the unknown words glossed in the line, then plain. Only for a text
   * whose lines carry help.
   */
  help?: boolean;
  /** the book's words put aside: never helped */
  skip?: readonly string[];
  /** drawing with the Pencil on a wide page: the layer over each paragraph */
  ink?: InkSetup;
}

/** A word's pinyin and its first sense: the text's own list first, then the syllabus, the writer's notes, the character. */
function glossOf(lib: Library, text: GeneratedText, w: string): { py: string; d: string } | null {
  const own = text.vocab.find((v) => v.w === w);
  const found = own ?? lib.byWord.get(w) ?? text.glosses[w] ?? null;
  if (found) return { py: found.py, d: found.d };
  const c = [...w].length === 1 ? lib.byChar.get(w) : undefined;
  return c ? { py: c.py[0] ?? '', d: c.def } : null;
}
const firstSense = (d: string) => d.split(/;|\/|\s\|\s/)[0]!.trim();

/** Where a word stands for this reader: the marks and the pinyin follow it. */
/** The library's words, indexed once per library rather than once per sentence. */
const bandCache = new WeakMap<Library, Map<string, number>>();
const bandsOf = (lib: Library) => {
  let m = bandCache.get(lib);
  if (!m) bandCache.set(lib, (m = wordBands(lib)));
  return m;
};

/** Opening punctuation, which goes with the word after it rather than the one before. */
const OPENERS = /^[“‘《「『（(【〈]+$/;

/**
 * Whether one of a text's words is done, for its Words part: you know it
 * (Known or Solid, from your answers, or set so in its drawer), or you have
 * put it on the shelf's list to learn. Either way you have dealt with it.
 */
export function useWordDone(study: ReadonlySet<ItemId>): (word: string) => boolean {
  const lib = useLibrary();
  const levelOfWord = useWordLevel();
  return useMemo(() => (w: string) => levelOfWord(w) >= 2 || study.has(itemForToken(lib, w)), [lib, levelOfWord, study]);
}

export { useWordLevel };

const KIND_LABEL: Record<NonNullable<GeneratedText['lines'][number]['kind']>, string> = {
  bubble: 'a speech bubble',
  caption: 'a caption',
  sfx: 'a sound effect',
  sign: 'writing in the picture',
  note: 'a footnote',
};

interface PassageProps {
  text: GeneratedText;
  view: ReaderView;
  /** the line being read aloud, if it is in this passage */
  reading: number | null;
  /** a line just pointed at from elsewhere on the page — a grammar note — lit for a moment */
  flash: number | null;
  /** lines whose translation has been asked for, in "tap a line" */
  revealed: ReadonlySet<number>;
  onReveal: (i: number) => void;
  /** a sentence held down, for its card; without it a hold opens its English under it */
  onHold?: (i: number, el: HTMLElement) => void;
  /** the sentence whose card is open: lit with the highlighter */
  held?: number | null;
  /** a line pointed at on a comic's page photo: found and its English opened */
  onPoint?: (i: number) => void;
  /** this is the easier retelling of a book's text: a comic's page shows its lines */
  retold?: boolean;
  /** the shelf's own list of things being learned */
  study: ReadonlySet<ItemId>;
  /** above the title, when several passages share the page */
  heading?: ReactNode;
  /** the head as a book prints it: 第三章, the name, its English (`chapterHead`) */
  head: { kicker: string | null; zh: string; en: string };
  /** quiet context line under the subtitle when reading one part of a split chapter */
  partNote?: ReactNode;
  /** beside the title, to its right: Listen */
  titleAction?: ReactNode;
  /** a word tapped, for its card; without it a tap opens the word drawer */
  onWord?: (p: Peeked & { key: string }) => void;
  /** the word whose card is open, by `line:token`: lit with the highlighter */
  peekKey?: string | null;
}

/**
 * The text itself: its title, how much of it you can read, and the Chinese.
 *
 * Every word is a button for its drawer. Pinyin goes over the words the
 * reader asked for — by default only the ones not known yet — and the room
 * for it is kept on every line whether it is shown or not, so turning it on
 * and off never moves a line. Punctuation stays with the word before it: a
 * line never begins with a comma.
 */
export function Passage({ text, view, reading, flash, revealed, onReveal, onHold, held, onPoint, retold, heading, head, partNote, titleAction, onWord, peekKey }: PassageProps) {
  const lib = useLibrary();
  const openItem = useOpenItem();

  // A story with choices shows the nodes on the way taken so far, in the order
  // they were reached; a plain passage shows everything.
  const story = text.story ?? null;
  const [path, setPath] = useState<string[]>(() => (story ? [story.start] : []));
  useEffect(() => setPath(story ? [story.start] : []), [text.id, story]);
  const byNode = useMemo(() => {
    const m = new Map<string, number[]>();
    text.lines.forEach((l, i) => {
      if (!l.node) return;
      const list = m.get(l.node);
      if (list) list.push(i);
      else m.set(l.node, [i]);
    });
    return m;
  }, [text.lines]);
  const shownLines = useMemo(
    () => (story ? path.flatMap((n) => byNode.get(n) ?? []) : text.lines.map((_, i) => i)),
    [story, path, byNode, text.lines],
  );
  const paras = useMemo(
    () => (story ? path.map((n) => byNode.get(n) ?? []).filter((p) => p.length) : paragraphs(text)),
    [text, story, path, byNode],
  );
  // Pictures go by the passage's own paragraphs, which a story with choices does not show as such.
  const pictureOf = (n: number) => (story || view.pictures === 'off' ? undefined : pictureAbove(text, n));
  // A comic's page photo is what is being read, not an illustration: always large, with its spots.
  const beside = view.pictures === 'beside' && !text.lines.some((l) => l.box);
  const paraStarts = useMemo(() => new Map(paragraphs(text).map((p, n) => [p[0]!, n])), [text]);
  // A comic's lines, by the page (paragraph) whose photo they are on.
  const marks = useMemo(
    () =>
      paragraphs(text).map((p) =>
        p.flatMap((i): PictureMark[] => {
          const l = text.lines[i]!;
          return l.box ? [{ i, box: l.box, label: `Line ${i + 1}, ${KIND_LABEL[l.kind ?? 'bubble']}`, line: l }] : [];
        }),
      ),
    [text],
  );
  const comic = view.comic && (text.genre === 'dialogue' || text.lines.some((l) => l.who)) && !story;
  const layout = view.layout;
  const showTrad = view.traditional && text.lines.some((l) => l.zht);

  const ownWords = useMemo(() => new Set(text.vocab.map((w) => w.w)), [text.vocab]);
  const levelOfWord = useWordLevel();
  const levelOfId = useLevelOf();
  /** Each sentence cut into words, once per passage. */
  const tokens = useMemo(
    // The writer's own grouping, read out of its pinyin, joins the passage's
    // vocabulary for each sentence: 广州 and 食街 are words there even though
    // no dictionary has them.
    () => text.lines.map((l) => segment(l.zh, lib, new Set([...ownWords, ...writerHints(l.zh, l.py, lib)]), { bySense: true })),
    [text.lines, lib, ownWords],
  );
  const syllables = useMemo(() => text.lines.map((l) => alignPinyin(l, lib)), [text.lines, lib]);
  const bands = bandsOf(lib);

  // The text's characters counted at each level, for its bar.
  const charLevels = useMemo(() => countLevels(text.lines.map((l) => l.zh), (c) => levelOfId(charId(c))), [text.lines, levelOfId]);
  // Its different characters met at least once, by your own answers: the same count as the bar under it.
  const charTotal = charLevels.reduce((a, b) => a + b, 0);
  // Under three in ten of its characters met, nearly everything would be underlined as new, and the red
  // pen would say nothing: nothing is underlined then, and the head says how to fix it (V8).
  const fewKnown = charTotal > 0 && (charTotal - charLevels[0]) / charTotal < 0.3;
  // Each paragraph's new words, each glossed once, where it first comes.
  const glosses = useMemo(() => {
    const seen = new Set<string>();
    return paras.map((p) =>
      p.flatMap((i) =>
        (tokens[i] ?? []).flatMap((t) => {
          if (!t.word || seen.has(t.text) || levelOfWord(t.text) !== 0) return [];
          seen.add(t.text);
          const g = glossOf(lib, text, t.text);
          return g ? [{ w: t.text, py: g.py, d: firstSense(g.d) }] : [];
        }),
      ),
    );
  }, [paras, tokens, levelOfWord, lib, text]);
  const hold = useHold((i, el) => (onHold ? onHold(i, el) : onReveal(i)));

  // Read with help: what this reader knows is taken once, when the chapter opens, so marking a
  // word Known while reading does not pull its gloss out from under the eye (docs/frank-reading.md).
  const knownAtOpen = useRef<{ id: string; knows: (w: string) => boolean } | null>(null);
  if (view.help && knownAtOpen.current?.id !== text.id) knownAtOpen.current = { id: text.id, knows: ((lv) => (w: string) => lv(w) >= 2)(levelOfWord) };
  const skipKey = (view.skip ?? []).join('|');
  const helped = useMemo(
    () => (view.help && knownAtOpen.current ? helpedPassages(text, { knows: knownAtOpen.current.knows, skip: new Set(view.skip ?? []) }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.help, text, skipKey],
  );

  /** A run of Chinese in a helped paragraph, its words tappable as anywhere else. */
  function helpRun(run: string, key: string): ReactNode {
    return segment(run, lib, ownWords, { bySense: true }).map((t, k) =>
      t.word ? (
        <span key={`${key}.${k}`} className="w" role="button" tabIndex={0} onClick={(e) => openWord(t.text, e.currentTarget, `${key}.${k}`)}>
          {t.text}
        </span>
      ) : (
        <Fragment key={`${key}.${k}`}>{t.text}</Fragment>
      ),
    );
  }
  function openWord(w: string, el: HTMLElement, key: string) {
    const id = itemForToken(lib, w);
    if (!onWord) return openItem(id);
    const g = glossOf(lib, text, w);
    onWord({ key: `${text.id}:h:${key}`, word: w, id, el, py: g?.py ?? '', meaning: g ? firstSense(g.d) : '', band: bands.get(w) ?? null });
  }
  // The learner's highlights and notes, by sentence.
  const hl = text.study?.marks;

  /** One sentence, word by word, punctuation held to its word. */
  function sentence(i: number): ReactNode {
    const line = text.lines[i]!;
    if (showTrad && line.zht) return <span className="trad">{line.zht}</span>;
    const py = syllables[i]!;
    let h = 0;
    const out: ReactNode[] = [];
    let opener = '';
    tokens[i]!.forEach((t: Token, k) => {
      if (!t.word) {
        if (OPENERS.test(t.text.trim())) {
          opener += t.text;
          return;
        }
        // Closing punctuation joins the word before it, so it never starts a line.
        const last = out.pop();
        out.push(
          <span key={`p${k}`} className="nb">
            {last}
            {t.text}
          </span>,
        );
        return;
      }
      // How well the word is known now, 0 to 3, from review alone: only what is not known yet is marked and given its pinyin.
      const unknown = levelOfWord(t.text) === 0;
      const said: string[] = [];
      for (const ch of t.text) if (isHanzi(ch)) said.push(py[h++] ?? '');
      const showPy = view.pinyin === 'all' || (view.pinyin === 'new' && unknown);
      const step = view.markAbove ? stepsAbove(t, view.target) : 0;
      const mark = view.markUnknown && unknown && !fewKnown ? 'new' : undefined;
      const id = itemForToken(lib, t.text);
      const band = bands.get(t.text);
      const key = `${text.id}:${i}:${k}`;
      const open = (el: HTMLElement) => {
        if (!onWord) return openItem(id);
        const g = glossOf(lib, text, t.text);
        onWord({ key, word: t.text, id, el, py: g?.py ?? said.join(''), meaning: g ? firstSense(g.d) : '', band: band ?? null });
      };
      const word = (
        <span
          key={k}
          className="w"
          role="button"
          tabIndex={0}
          data-mark={mark}
          data-above={step || undefined}
          data-peek={peekKey === key || undefined}
          title={step && band ? `${t.text} · ${hskLabel(band)}` : undefined}
          onClick={(e) => open(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') open(e.currentTarget);
          }}
        >
          {opener && <span className="opener">{opener}</span>}
          {/* A reading over each character, so a line can break inside a word as a
              printed book's does and no line ends early. Always there, hidden
              when not asked for: switching pinyin on must not move a line. */}
          {[...t.text].map((ch, c, all) => {
            // Read with help, the plain paragraph has no pinyin at all, and no room kept for it.
            if (!isHanzi(ch) || view.help) return <Fragment key={c}>{ch}</Fragment>;
            const at = all.slice(0, c).filter(isHanzi).length;
            return (
              <ruby key={c}>
                {ch}
                <rt data-hidden={!showPy || undefined}>{said[at]}</rt>
              </ruby>
            );
          })}
        </span>
      );
      opener = '';
      out.push(word);
    });
    return out;
  }

  return (
    <article className="rd-passage" lang="zh">
      {/* One drawing over the whole passage, so the Pencil draws anywhere on the page. */}
      {view.ink && !comic && !story && <InkLayer ink={view.ink} helped={!!helped} />}
      <header className="rd-head">
        {heading}
        {head.kicker && <p className="rd-chapter hanzi">{head.kicker}</p>}
        <div className="rd-title-row">
          <h1 className="rd-title hanzi">{head.zh}</h1>
          {titleAction}
        </div>
        {head.en && head.en !== head.zh && <p className="rd-subtitle">{head.en}</p>}
        {partNote}
      </header>

      {story && (
        <div className="story-bar no-print">
          <StoryMap story={story} path={path} endings={text.endings ?? []} />
          <span className="tiny muted">A story with choices: you decide what happens.</span>
        </div>
      )}

      <div
        className="rd-zh"
        data-layout={comic ? 'comic' : layout}
        data-help={helped ? true : undefined}
        data-pinyin={view.pinyin !== 'off' || undefined}
        // The margin beside the paragraphs on a wide page is kept only for what goes in it: the
        // English, the new words, a held line's English. Empty, it squeezed the text to half the page.
        data-margin={(!helped && (view.translation === 'shown' || view.glosses || revealed.size > 0)) || undefined}
      >
        {comic ? (
          <Comic
            lines={shownLines.map((i) => ({ i, line: text.lines[i]! }))}
            reading={reading}
            english={view.translation === 'shown'}
            sentence={(i) => sentence(i)}
          />
        ) : helped ? (
          helped.map((hp, n) => (
            <div key={n} className="rd-helped">
              {/* The paragraph's picture: beside its first lines, as in any text (in the passage with
                  help, the first one read), or large over both passages when the learner chose so. */}
              {pictureOf(n) && !beside && (
                <ParagraphPicture
                  picture={pictureOf(n)!}
                  size="large"
                  marks={marks[n]}
                  onMark={onPoint}
                  retold={retold}
                  drawing={!!view.ink?.mode}
                />
              )}
              {/* The paragraph with help: each unknown word with its pinyin over it and its
                  meaning here after it, read straight through. */}
              {hp.helped && (
                <p className="rd-help">
                  {pictureOf(n) && beside && <ParagraphPicture picture={pictureOf(n)!} size="beside" drawing={!!view.ink?.mode} />}
                  {hp.sentences.map((s) => (
                    <span key={s.line} className="sent" data-held={held === s.line || undefined} {...hold(s.line)}>
                      {s.pieces.map((x, k) =>
                        x.help ? (
                          <span key={k} className="rd-hw">
                            <span className="rd-hw-zh w" role="button" tabIndex={0} onClick={(e) => openWord(x.zh, e.currentTarget, `${s.line}.${k}`)}>
                              {x.zh}
                              <span className="rd-hw-py" aria-hidden>
                                {x.help.py}
                              </span>
                            </span>
                            <span className="rd-hw-en" lang="en">
                              {/* A grammar note is already in brackets: not twice. */}
                              {/^\(.*\)$/.test(x.help.en) ? ` ${x.help.en} ` : ` (${x.help.en}) `}
                            </span>
                          </span>
                        ) : (
                          <Fragment key={k}>{helpRun(x.zh, `${s.line}.${k}`)}</Fragment>
                        ),
                      )}
                    </span>
                  ))}
                </p>
              )}
              {/* The same paragraph plain, as a book's: this one is read aloud and followed. */}
              <p className="rd-para rd-plain">
                {!hp.helped && pictureOf(n) && beside && (
                  <ParagraphPicture picture={pictureOf(n)!} size="beside" drawing={!!view.ink?.mode} />
                )}
                {hp.lines.map((i) => (
                  <span
                    key={i}
                    id={`line-${text.id}-${i}`}
                    className="sent"
                    data-reading={reading === i || undefined}
                    data-flash={flash === i || undefined}
                    data-held={held === i || undefined}
                    data-marked={hl?.[i] && !hl[i]!.off ? true : undefined}
                    data-noted={hl?.[i]?.note && !hl[i]!.off ? true : undefined}
                    {...hold(i)}
                  >
                    {sentence(i)}
                  </span>
                ))}
              </p>
            </div>
          ))
        ) : layout === 'paragraph' ? (
          paras.map((p, n) => (
            <Fragment key={n}>
              {(text.scenes ?? [])
                .filter((sc) => sc.para === n)
                .map((sc, k) => (
                  <SceneView key={`s${k}`} scene={sc} />
                ))}
              {pictureOf(n) && !beside && (
                <ParagraphPicture
                  picture={pictureOf(n)!}
                  size="large"
                  marks={marks[n]}
                  onMark={onPoint}
                  retold={retold}
                  drawing={!!view.ink?.mode}
                />
              )}
              {/* The paragraph, and beside it on a wide page (under it on a
                  narrower one) its English and its new words. */}
              <div className="rd-row" data-pictured={pictureOf(n)?.key ? true : undefined}>
                <p className="rd-para">
                  {/* The picture first, so it stands at the top of the block. */}
                  {pictureOf(n) && beside && <ParagraphPicture picture={pictureOf(n)!} size="beside" drawing={!!view.ink?.mode} />}
                  {p.map((i) => (
                    <span
                      key={i}
                      id={`line-${text.id}-${i}`}
                      className="sent"
                      data-reading={reading === i || undefined}
                      data-flash={flash === i || undefined}
                      data-open={revealed.has(i) || undefined}
                      data-held={held === i || undefined}
                      data-marked={hl?.[i] && !hl[i]!.off ? true : undefined}
                      data-noted={hl?.[i]?.note && !hl[i]!.off ? true : undefined}
                      {...hold(i)}
                    >
                      {sentence(i)}
                    </span>
                  ))}
                </p>
                <aside className="rd-margin">
                  {view.translation === 'shown' ? (
                    <p className="rd-en-para">{p.map((i) => text.lines[i]!.en).filter(Boolean).join(' ')}</p>
                  ) : (
                    p
                      .filter((i) => revealed.has(i) && text.lines[i]!.en)
                      .map((i) => (
                        <button key={i} className="rd-en-held" onClick={() => onReveal(i)} aria-label="Hide this English">
                          {text.lines[i]!.en}
                        </button>
                      ))
                  )}
                  {view.glosses && glosses[n]!.length > 0 && (
                    <ul className="rd-glosses" lang="zh">
                      {glosses[n]!.map((g) => (
                        <li key={g.w}>
                          <span className="hanzi">{g.w}</span>
                          <span>
                            <b>{g.py}</b> <span lang="en">{g.d}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </aside>
              </div>
            </Fragment>
          ))
        ) : (
          <ol className="rd-lines">
            {shownLines.map((i) => {
              const open = view.translation === 'shown' || revealed.has(i);
              const pic = paraStarts.has(i) ? pictureOf(paraStarts.get(i)!) : undefined;
              return (
                <Fragment key={i}>
                  {pic && !beside && (
                    <li className="rd-line-pic">
                      <ParagraphPicture picture={pic} size="large" marks={marks[paraStarts.get(i)!]} onMark={onPoint} retold={retold} drawing={!!view.ink?.mode} />
                    </li>
                  )}
                  <li
                    id={`line-${text.id}-${i}`}
                    className="rd-line"
                    data-reading={reading === i || undefined}
                    data-flash={flash === i || undefined}
                    data-open={open || undefined}
                  >
                    <button
                      className="rd-n"
                      onClick={() => onReveal(i)}
                      aria-label={open ? `Hide the translation of line ${i + 1}` : `Show the translation of line ${i + 1}`}
                      aria-expanded={open}
                      disabled={view.translation === 'shown'}
                    >
                      {i + 1}
                    </button>
                    <div className="rd-line-body">
                      {pic && beside && <ParagraphPicture picture={pic} size="beside" drawing={!!view.ink?.mode} />}
                      <p className="rd-line-zh sent" data-held={held === i || undefined} {...hold(i)}>
                        {sentence(i)}
                      </p>
                      {open && <p className="rd-line-en">{text.lines[i]!.en}</p>}
                    </div>
                  </li>
                </Fragment>
              );
            })}
          </ol>
        )}
      </div>

      {story && (
        <StoryChoices
          textId={text.id}
          story={story}
          path={path}
          endings={text.endings ?? []}
          onChoose={(to) => setPath((p) => [...p, to])}
          onRestart={() => setPath([story.start])}
        />
      )}
    </article>
  );
}

