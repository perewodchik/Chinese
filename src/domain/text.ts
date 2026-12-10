import type { ItemId } from './ids';
import type { TextPicture } from './pictures';
import { mergeDrawings, type InkRecord } from './ink';
import type { Scene, Story } from './story';
/**
 * Reading passages, and the plan that produces them.
 *
 * The point is not to have something to read — there is plenty to read. It is
 * that a text built out of what you know, reaching a little past it, is the one
 * place where knowing three hundred characters *feels* like three hundred
 * characters, and the one place where the three hundred and first arrives
 * inside a sentence instead of on a flashcard.
 *
 * Nothing here talks to an API. A plan turns into a prompt you paste into
 * Claude yourself, and Claude's answer is pasted back; the app's job is to
 * decide what to ask for, and to be very good at reading what comes back.
 */

export type TextLength = 'short' | 'medium' | 'long';

export const LENGTHS: Array<{
  id: TextLength;
  label: string;
  sentences: string;
  /** what the prompt asks for */
  range: [number, number];
}> = [
  { id: 'short', label: 'Short', sentences: '4–6 sentences', range: [4, 6] },
  { id: 'medium', label: 'Medium', sentences: '8–12 sentences', range: [8, 12] },
  { id: 'long', label: 'Long', sentences: '14–20 sentences', range: [14, 20] },
];

/**
 * How far out of the comfort zone a passage goes.
 *
 * One dial, not two. "How hard are the sentences" and "how rare is the
 * vocabulary" are the same question asked twice: a passage that reaches for
 * HSK 5 words is not going to say them in five-character sentences. So the
 * level says how far past what I can already read this one should go, and the
 * writer decides what that means for both.
 */
export type Level = 'comfort' | 'edge' | 'stretch' | 'beyond';

export const LEVELS: Array<{
  id: Level;
  label: string;
  blurb: string;
  /** the instruction the prompt carries */
  brief: string;
}> = [
  {
    id: 'comfort',
    label: 'Comfortable',
    blurb: 'Inside what I know, plainly said.',
    brief:
      'Stay close to home. Sentences of 4 to 10 characters, one idea each, no subordinate clauses, everyday words only. Anything new should be among the most common characters I have not met yet — the ones I would run into next anyway. The kind of passage I can read aloud on the first try.',
  },
  {
    id: 'edge',
    label: 'A step past',
    blurb: 'Everyday Chinese, a little further.',
    brief:
      'Ordinary written Chinese. Sentences of 6 to 14 characters, joined with 和 / 也 / 但是 / 因为 and the like. Anything new can be a common everyday character just past my list, and the words built from it should be ones I would actually use this month.',
  },
  {
    id: 'stretch',
    label: 'Stretch',
    blurb: 'Longer sentences, less common words.',
    brief:
      'Make me work a little. Sentences of 8 to 20 characters, with 的 modifying clauses, 了 / 过 / 着 used properly, and time and place stated the Chinese way rather than the English way. Reach further for vocabulary where the topic wants it — less common characters, up to the stretch ceiling.',
  },
  {
    id: 'beyond',
    label: 'Well beyond',
    blurb: 'Whatever the subject really needs.',
    brief:
      'Natural adult Chinese: multi-clause sentences, 把 / 被 where they belong, set phrases and a rhythm a native reader would not correct. Take whatever vocabulary the topic really needs, up to the stretch ceiling, including words I have no chance of guessing — you are going to gloss them for me anyway.',
  },
];

/** What the passage is, as a piece of writing. */
export type Genre =
  | 'story'
  | 'dialogue'
  | 'diary'
  | 'letter'
  | 'description'
  | 'news'
  | 'howto'
  | 'legend'
  | 'branching';

export const GENRES: Array<{ id: Genre; label: string; brief: string }> = [
  { id: 'story', label: 'Story', brief: 'a small story with a beginning and an end' },
  {
    id: 'dialogue',
    label: 'Dialogue',
    brief: 'a conversation between two people, one turn per line',
  },
  { id: 'diary', label: 'Diary', brief: 'a diary entry written in the first person' },
  { id: 'letter', label: 'Letter', brief: 'a short letter or message to a friend' },
  {
    id: 'description',
    label: 'Description',
    brief: 'a description of a place, a person or a routine',
  },
  { id: 'news', label: 'News', brief: 'a short plain news item, told factually' },
  { id: 'howto', label: 'How-to', brief: 'simple instructions, step by step' },
  { id: 'legend', label: 'Legend', brief: 'a folk tale or legend, retold simply' },
  {
    id: 'branching',
    label: 'Choose a path',
    brief: 'a short story where I choose what happens, two or three times, with an ending for each way',
  },
];

export const LINE_KINDS = ['bubble', 'caption', 'sfx', 'sign', 'note'] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export interface TextLine {
  zh: string;
  py: string;
  en: string;
  /** the same sentence in traditional characters, when it was asked for */
  zht?: string;
  /** this sentence starts a new paragraph */
  p?: boolean;
  /** for a comprehension question: the answer the writer had in mind */
  a?: string;
  /** in a dialogue: who says it */
  who?: string;
  /** in a comic: what on the page the line is — a speech bubble, a caption, a
   *  sound effect or a sign drawn into the picture, or the book's footnote */
  kind?: LineKind;
  /** in a comic: where it is on its page's photo, in % of the photo — left,
   *  top, width, height — so a tap there finds the line */
  box?: [number, number, number, number];
  /** in a story with choices: the node it belongs to */
  node?: string;
  /**
   * In a book read with help (docs/frank-reading.md): the line cut into
   * pieces, in order, covering it whole, each with its meaning in this
   * sentence. Function words and punctuation have an empty meaning.
   */
  help?: HelpPiece[];
  /** in a book read with help: the sentence word for word, in the Chinese order */
  lit?: string;
}

/** What a piece of a helped line is: a word, a phrase that means more than its words, a name, or a grammar point. */
export type HelpKind = 'word' | 'phrase' | 'name' | 'grammar';

/** One piece of a line read with help, and what it means where it stands. */
export interface HelpPiece {
  zh: string;
  py: string;
  /** its meaning in this sentence, a few words; empty for a function word or punctuation */
  en: string;
  kind: HelpKind;
}

export interface TextWord {
  w: string;
  py: string;
  d: string;
  /** built from one of this text's new characters */
  isNew?: boolean;
}

/** A grammar point the passage was written to show. */
export interface GrammarNote {
  point: string;
  /** the sentence from the passage that shows it */
  zh: string;
  en: string;
}

/* ------------------------------------------------------------- HSK bands */

/**
 * The bands a passage can be pitched at. HSK 3.0 has nine, but 7 to 9 is one
 * exam and one syllabus band in the library, so it is one choice here too.
 */
export const HSK_BANDS: Array<{ id: number; label: string }> = [
  { id: 1, label: 'HSK 1' },
  { id: 2, label: 'HSK 2' },
  { id: 3, label: 'HSK 3' },
  { id: 4, label: 'HSK 4' },
  { id: 5, label: 'HSK 5' },
  { id: 6, label: 'HSK 6' },
  { id: 7, label: 'HSK 7–9' },
];

export const hskLabel = (band: number) =>
  HSK_BANDS.find((b) => b.id === band)?.label ?? `HSK ${band}`;

export const clampBand = (n: number) => Math.min(7, Math.max(1, Math.round(n) || 1));

/**
 * How a passage is put together.
 *
 * `flow` is prose that runs on — paragraphs, sentences leaning on the one
 * before. `units` is the textbook shape: short self-contained exchanges or
 * steps, each readable on its own.
 */
export type Structure = 'flow' | 'units';

export const STRUCTURES: Array<{ id: Structure; label: string; brief: string }> = [
  {
    id: 'flow',
    label: 'Flowing',
    brief:
      'Continuous prose in one to three paragraphs. Let sentences lean on each other — pronouns, 就 / 还 / 所以, a time phrase carried over — the way a real paragraph does. Do not write one isolated fact per line.',
  },
  {
    id: 'units',
    label: 'In parts',
    brief:
      'Short self-contained units — dialogue exchanges, steps or small scenes — each readable on its own. Start a new paragraph for each unit.',
  },
];

/**
 * What the new-character number means.
 *
 * `soft`: roughly this many, the writer chooses. `strict`: the words and
 * characters in the spec's include list must all appear, and the number is
 * whatever they come to plus a little.
 */
export type VocabMode = 'soft' | 'strict';

export const VOCAB_MODES: Array<{ id: VocabMode; label: string; blurb: string }> = [
  { id: 'soft', label: 'About this many', blurb: 'A target — Claude picks what the topic needs' },
  { id: 'strict', label: 'Must include', blurb: 'Every word on your list appears in the passage' },
];

/** Which script the passage is written in, beside the simplified it is always checked against. */
export type Script = 'simplified' | 'both';

/* --------------------------------------------------------------- the plan */

/**
 * One passage, as it is asked for.
 *
 * `newCount` is a budget, not a list. Which characters get taught is the
 * writer's decision — asking for "about six new ones" and letting the passage
 * choose them is what lets it be *about* something, instead of being six
 * characters with a story wrapped round them. The app finds out what was new
 * when the answer comes back, which is early enough to print it.
 */
export interface TextSpec {
  /** t1, t2 … — how a passage in the answer is matched back to its brief */
  id: string;
  topic: string;
  length: TextLength;
  level: Level;
  genre: Genre;
  /**
   * Roughly how many characters it should introduce — a density target, not a
   * cap. Characters inside words at or under the HSK band are part of the
   * level; they count towards this, but the passage is not twisted to avoid
   * them.
   */
  newCount: number;
  questions: boolean;
  /** the band the vocabulary is pitched at */
  hsk: number;
  /** the highest band a stretch word may come from */
  ceiling: number;
  structure: Structure;
  vocabMode: VocabMode;
  /** words or characters to work in — required under `strict`, suggestions under `soft` */
  include: string;
  /** draw scenes beside the paragraphs, out of the app's word photos */
  pictures?: boolean;
}

export type PlanStep = 'plan' | 'prompt' | 'paste';

export const PLAN_STEPS: Array<{ id: PlanStep; label: string; hint: string }> = [
  { id: 'plan', label: 'Plan', hint: 'What to write, and what to teach' },
  { id: 'prompt', label: 'Prompt', hint: 'Copy it into Claude' },
  { id: 'paste', label: 'Paste back', hint: 'Bring the answer home' },
];

/**
 * A writing session, kept between visits.
 *
 * This survives a reload on purpose: the whole workflow involves leaving the
 * app, pasting a prompt into Claude, and coming back some minutes later. A
 * plan that evaporated while you were away would make the feature unusable.
 */
export interface TextPlan {
  id: string;
  name: string;
  createdAt: number;
  /** an existing set to add to, or null to start a new one */
  setId: string | null;
  /** the characters counted as known — what has been marked learned, and nothing else */
  basis: string[];
  /** how many of them were asked for; the basis is the commonest that many */
  basisCount: number;
  /** characters earlier texts already taught: fair to reuse, not new */
  met: string[];
  /**
   * Characters the writer may use as though known, beyond the learned list —
   * a collection being studied this week, say. Counted as known when the
   * answer comes back, so they are never reported as new.
   */
  supplement: string;
  /** simplified only, or simplified with a traditional version of every line */
  script: Script;
  specs: TextSpec[];
  /** what you pasted back, kept so a reload does not lose Claude's answer */
  response: string;
  step: PlanStep;
  /** when the prompt was last copied, for the "waiting for you" line */
  copiedAt?: number;
}

/* -------------------------------------------------------------- the texts */

/** A named session of texts — the collection a batch lands in. */
export interface TextSet {
  id: string;
  name: string;
  createdAt: number;
  note?: string;
  /**
   * What was chosen to learn from this shelf's texts — a word tapped and
   * "Learn this word", by item id — in the order chosen. A shelf is its own
   * word list: nothing has to be gathered into a collection to be studied.
   */
  study?: ItemId[];
  /**
   * Words put aside in this book — a name, a place, a word only the story
   * needs — as written: not counted among its words to learn, not offered for
   * the list, shown apart under the chapters where they can be taken back.
   */
  skip?: string[];
  /**
   * The reading order, by text id, once somebody has rearranged it. Texts not
   * listed (added since) follow in the order they were written.
   */
  order?: string[];
  /** the shelf it stands on in Read, when it has been put on one; else its kind decides (domain/bookshelf) */
  shelf?: string;
  /**
   * The book of the shared catalogue this is (T1), and the version it was
   * taken at: taken from the library by a learner, or published from here by
   * an admin, whose next publish then makes a new version of the same book.
   */
  catalog?: { id: string; version: number };
  /**
   * How the book is read: 'help' for Ilya Frank's way, each paragraph first
   * with the unknown words glossed, then plain (docs/frank-reading.md). Set
   * when the book is made; absent for every other book.
   */
  reading?: 'help';
}

export interface GeneratedText {
  id: string;
  /** the session it belongs to */
  setId?: string;
  /** English title */
  title: string;
  /** the same title in Chinese */
  titleZh: string;
  topic: string;
  length: TextLength;
  level: Level;
  genre: Genre;
  /** the band and stretch ceiling it was written for, when the brief said */
  hsk?: number;
  ceiling?: number;
  /** the writer's own count of distinct characters per band, kept to compare with ours */
  hskReported?: Record<string, number>;
  createdAt: number;
  model: string;
  lines: TextLine[];
  /** words worth knowing, the new ones flagged */
  vocab: TextWord[];
  /** comprehension questions, if they were asked for */
  questions: TextLine[];
  /** what the passage was written to demonstrate */
  grammar: GrammarNote[];
  /** a line from the teacher: what to watch for here */
  note: string;
  /** every character in it that was new to you, in order of appearance */
  teach: string[];
  /** what the writer said about those, for the ones the library cannot gloss */
  glosses: Record<string, { py: string; d: string }>;
  /** the characters the writer was allowed to assume you could already read */
  basis: string[];
  /** a story with choices: which lines belong to which node, and where each choice leads */
  story?: Story;
  /** the endings of that story reached so far, by node id */
  endings?: string[];
  /** scenes drawn beside the paragraphs */
  scenes?: Scene[];
  /** pictures above the paragraphs, drawn from the writer's descriptions */
  pictures?: TextPicture[];
  /** true once you have read it */
  read: boolean;
  /**
   * How many times it has been read, and when last.
   *
   * A passage read once is a passage you decoded; a passage read three times
   * over a fortnight is a passage you can read. Re-reading the same text is one
   * of the few interventions that reliably moves reading *speed* rather than
   * vocabulary, and it costs nothing to write down.
   */
  reads?: number;
  lastReadAt?: number;
  /** when its lines or title were last changed by hand or by an explanation (T4, T7): the newer edit wins between devices */
  editedAt?: number;
  /** what has been done with it besides reading: see `TextStudy` */
  study?: TextStudy;
}

/**
 * The parts of a text that leave a trace, so the page can show how far each
 * has got and the shelf can say which texts are mastered rather than only
 * opened. Not steps: any part can be done in any order, and none is required.
 * The words part has no record of its own here — it is read off the memory,
 * which already knows which of the text's words are being learned.
 */
export interface TextStudy {
  /** when it was last heard to the end */
  heard?: number;
  /** how far into it the furthest listening got, in sentences */
  listened?: number;
  /** how many times it has been heard to the end */
  listens?: number;
  /** when the translation was last opened, line by line or whole */
  translated?: number;
  /** the characters written out in the Write part */
  written?: string[];
  /** the questions answered, by index */
  answered?: number[];
  /** what was written as the answer, by the question's index */
  answers?: Record<string, string>;
  /** how many of its characters have been copied out, in order, in Write */
  copied?: number;
  /** how many of its sentences have been written from dictation, in order, in Write */
  dictated?: number;
  /** 0-based paragraph indices read to the end, for a long chapter read in parts */
  parasRead?: number[];
  /**
   * Sentences highlighted, and notes on them, by the sentence's index. Taking
   * a highlight off keeps the record with `off`, so a device that still has
   * it does not bring it back: of two records, the later `at` wins.
   */
  marks?: Record<string, SentenceMark>;
  /** what was drawn on the page with the Pencil, by paragraph (`ink.ts`) */
  drawings?: Record<string, InkRecord>;
}

/** A sentence highlighted, with the learner's note on it if they wrote one. */
export interface SentenceMark {
  at: number;
  note?: string;
  off?: true;
}

/** The sentences marked now, by index: highlighted and not taken off. */
export function liveMarks(study: TextStudy | undefined): Array<{ line: number; note?: string; at: number }> {
  return Object.entries(study?.marks ?? {})
    .filter(([, m]) => !m.off)
    .map(([k, m]) => ({ line: Number(k), at: m.at, ...(m.note ? { note: m.note } : {}) }))
    .sort((a, b) => a.line - b.line);
}

/** Two devices' marks: each sentence's later record. */
function mergeMarks(a?: Record<string, SentenceMark>, b?: Record<string, SentenceMark>): Record<string, SentenceMark> | undefined {
  if (!a) return b;
  if (!b) return a;
  const out = { ...a };
  for (const [k, m] of Object.entries(b)) if (!out[k] || m.at >= out[k]!.at) out[k] = m;
  return out;
}

/** Two records of the same text from two devices, keeping everything either did. */
export function mergeStudy(a: TextStudy | undefined, b: TextStudy | undefined): TextStudy | undefined {
  if (!a) return b;
  if (!b) return a;
  const max = (x?: number, y?: number) => (x === undefined ? y : y === undefined ? x : Math.max(x, y));
  const union = <T,>(x?: T[], y?: T[]) => (x || y ? [...new Set([...(x ?? []), ...(y ?? [])])] : undefined);
  return {
    ...optionalField('heard', max(a.heard, b.heard)),
    ...optionalField('listened', max(a.listened, b.listened)),
    ...optionalField('listens', max(a.listens, b.listens)),
    ...optionalField('translated', max(a.translated, b.translated)),
    ...optionalField('written', union(a.written, b.written)),
    ...optionalField('answered', union(a.answered, b.answered)),
    // The later edit is the one passed second; a question answered on both
    // devices keeps that one.
    ...optionalField('answers', a.answers || b.answers ? { ...a.answers, ...b.answers } : undefined),
    ...optionalField('copied', max(a.copied, b.copied)),
    ...optionalField('dictated', max(a.dictated, b.dictated)),
    ...optionalField('parasRead', union(a.parasRead, b.parasRead)),
    ...optionalField('marks', mergeMarks(a.marks, b.marks)),
    ...optionalField('drawings', mergeDrawings(a.drawings, b.drawings)),
  };
}

const optionalField = <K extends string, V>(k: K, v: V | undefined) => (v === undefined ? {} : ({ [k]: v } as Record<K, V>));

/**
 * The easier retelling of a book's passage: written by Claude for this
 * learner, put on the shelf just before the book's own (see /add-text).
 */
export const isRetelling = (t: Pick<GeneratedText, 'model' | 'title'>) =>
  / adapted from /.test(t.model) || /\(easier\)\s*$/.test(t.title);

/** A title without the "(easier)" a retelling's English title ends with. */
export const plainTitle = (title: string) => title.replace(/\s*\(easier\)\s*$/, '');

/**
 * A shelf's texts as the reader meets them: a retelling and the book's own
 * passage with the same Chinese title are one entry with two versions, read
 * through the 简 / 原 switch rather than as two texts in a row.
 */
export interface ShelfEntry {
  /** the version the entry opens on: the original when there is one */
  main: GeneratedText;
  easier: GeneratedText | null;
  original: GeneratedText | null;
}

export function shelfEntries(list: GeneratedText[]): ShelfEntry[] {
  const out: ShelfEntry[] = [];
  const byTitle = new Map<string, ShelfEntry>();
  for (const t of list) {
    const key = t.titleZh.trim();
    const easy = isRetelling(t);
    const had = key ? byTitle.get(key) : undefined;
    if (had && (easy ? !had.easier : !had.original)) {
      if (easy) had.easier = t;
      else {
        had.original = t;
        had.main = t;
      }
      continue;
    }
    const entry: ShelfEntry = { main: t, easier: easy ? t : null, original: easy ? null : t };
    out.push(entry);
    if (key) byTitle.set(key, entry);
  }
  return out;
}

/**
 * The texts a shelf teaches from, one an entry: of a book's passage with a
 * retelling, the retelling — what the learner reads. The book's passage, read
 * after it, brings far more new characters than anyone is meant to learn from
 * it; they are explained where it is read, not added to the shelf's lists.
 */
export const taughtTexts = (list: GeneratedText[]): GeneratedText[] => shelfEntries(list).map((e) => e.easier ?? e.main);

/** The other version of a text on the same shelf, if it has one. */
export function otherVersion(t: GeneratedText, list: GeneratedText[]): GeneratedText | null {
  const entry = shelfEntries(list).find((e) => e.easier?.id === t.id || e.original?.id === t.id);
  if (!entry) return null;
  return entry.easier?.id === t.id ? entry.original : entry.easier;
}

/**
 * What `model` says on a passage typed in from a book rather than written by
 * Claude: `Book · 十万个为什么`. Kept in `model` because a document is read
 * back field by field, and that field already travels.
 */
export const BOOK = 'Book';

export const bookModel = (source: string) => (source ? `${BOOK} · ${source}` : BOOK);

export const fromBook = (t: Pick<GeneratedText, 'model'>) =>
  t.model === BOOK || t.model.startsWith(`${BOOK} · `);

export const TOPICS = [
  'A day at home',
  'Ordering in a restaurant',
  'Meeting a new neighbour',
  'Taking the train',
  'Talking about the weather',
  'At the market',
  'My family',
  'Learning Chinese',
  'A phone call with a friend',
  'Going to the doctor',
  'Renting a flat',
  'A weekend in the mountains',
  'Buying clothes',
  'Work and study',
  'Cooking dinner',
  'Losing something on the bus',
  'A cat that will not come inside',
  'The first day of a new job',
  'Tea, and how to make it badly',
  'A river and what lives beside it',
];

/**
 * A topic nobody in this session has taken yet.
 *
 * Two passages about the market in one evening is not variety, and it is what
 * a plain random pick gives you roughly one time in five.
 */
export function pickTopic(used: ReadonlySet<string>): string {
  const free = TOPICS.filter((t) => !used.has(t));
  const pool = free.length ? free : TOPICS;
  return pool[Math.floor(Math.random() * pool.length)];
}

const HANZI = /[一-鿿]/;

export const isHanzi = (c: string) => HANZI.test(c);

/** Every distinct hanzi in a string, in order of first appearance. */
export function hanziIn(s: string): string[] {
  const seen = new Set<string>();
  for (const ch of s) if (HANZI.test(ch)) seen.add(ch);
  return [...seen];
}

export interface Coverage {
  /** distinct characters in the text */
  total: number;
  /** ...that were in the basis */
  known: number;
  /** ...that were not, in order of appearance: everything new */
  fresh: string[];
  /** 0-1 */
  ratio: number;
}

/**
 * How much of a text you could already read, and what the rest was.
 *
 * Worth computing rather than taking on trust. The writer says which
 * characters it set out to teach; this counts what it actually used, which is
 * the number that decides whether the passage is readable — and the list that
 * decides what goes on the practice sheets.
 */
export function coverageOf(
  text: Pick<GeneratedText, 'lines' | 'questions'>,
  known: ReadonlySet<string>,
): Coverage {
  const seen = new Set<string>();
  const fresh: string[] = [];
  const scan = (s: string) => {
    for (const ch of s) {
      if (!HANZI.test(ch) || seen.has(ch)) continue;
      seen.add(ch);
      if (!known.has(ch)) fresh.push(ch);
    }
  };
  text.lines.forEach((l) => scan(l.zh));
  text.questions.forEach((q) => scan(q.zh));

  const total = seen.size || 1;
  return {
    total: seen.size,
    known: seen.size - fresh.length,
    fresh,
    ratio: (seen.size - fresh.length) / total,
  };
}

export const textCharCount = (t: Pick<GeneratedText, 'lines'>) =>
  t.lines.reduce((n, l) => n + [...l.zh].filter((c) => HANZI.test(c)).length, 0);

export const sentenceRange = (l: TextLength): [number, number] =>
  LENGTHS.find((x) => x.id === l)?.range ?? [8, 12];

export const lengthLabel = (l: TextLength) =>
  LENGTHS.find((x) => x.id === l)?.label ?? 'Medium';

export const levelLabel = (l: Level) => LEVELS.find((x) => x.id === l)?.label ?? 'A step past';

export const genreLabel = (g: Genre) => GENRES.find((x) => x.id === g)?.label ?? 'Story';

export interface Shelf {
  /** each session's texts, by set id, in reading order */
  bySet: Map<string, GeneratedText[]>;
  /** texts with no session that still exists, newest first */
  loose: GeneratedText[];
}

/**
 * Texts as the shelf shows them. Inside a session, reading order: the passage
 * written first is the one to read first. Texts outside any session stay
 * newest first, which is how a shelf works.
 */
export function shelve(texts: GeneratedText[], sets: TextSet[]): Shelf {
  const known = new Set(sets.map((s) => s.id));
  const bySet = new Map<string, GeneratedText[]>();
  const loose: GeneratedText[] = [];
  for (const t of texts) {
    if (t.setId && known.has(t.setId)) {
      const list = bySet.get(t.setId);
      if (list) list.push(t);
      else bySet.set(t.setId, [t]);
    } else {
      loose.push(t);
    }
  }
  const orders = new Map(sets.map((s) => [s.id, s.order ?? []]));
  for (const [id, list] of bySet) {
    const rank = new Map((orders.get(id) ?? []).map((t, i) => [t, i]));
    list.sort((a, b) => {
      const ra = rank.get(a.id) ?? Infinity;
      const rb = rank.get(b.id) ?? Infinity;
      return ra !== rb ? ra - rb : a.createdAt - b.createdAt;
    });
  }
  return { bySet, loose };
}

/**
 * The first chapter not read yet, book by book in the shelves' order: what
 * an empty deck of cards offers to open, since cards come from reading.
 * Null when everything on the shelves is read, or there is nothing.
 */
export function firstUnread(texts: GeneratedText[], sets: TextSet[]): { set: TextSet; page: number; text: GeneratedText } | null {
  const shelf = shelve(texts, sets);
  for (const set of sets) {
    const entries = shelfEntries(shelf.bySet.get(set.id) ?? []);
    const at = entries.findIndex((e) => !e.main.read && !(e.easier?.read ?? false));
    if (at >= 0) return { set, page: at + 1, text: entries[at]!.main };
  }
  return null;
}
