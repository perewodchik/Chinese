import { hasPicture } from '../data/pictures';
import { scenesOf, storyFrom } from '../domain/story';
import { picturesOf } from '../domain/pictures';
import { playFrom } from '../domain/play';
import { activityFrom } from '../domain/activity';
import { CARD_SKILLS, type CardSkill } from '../domain/cards';
import { videoFrom, type Video } from '../domain/video';
import { DEFAULT_SCOPE, type Collection, type CollectionWord } from '../domain/collection';
import { isCharId, isItemId, wordId, type ItemId } from '../domain/ids';
import {
  learnedFrom,
  spreadAsserted,
  SKILLS,
  type PrintedSheet,
  type Recall,
  type RecallBook,
  type SkillBook,
} from '../domain/memory';
import { DEFAULT_SHEET, LAYOUT_IDS, layoutFor, type LayoutId, type PaletteId, type SheetChoice } from '../domain/sheet';
import { clampBand, type GeneratedText, type TextLine, type TextPlan, type TextSet, type TextSpec, type TextStudy, type SentenceMark } from '../domain/text';
import { emptyListPlan, LIST_STEPS, type WordListPlan } from '../domain/wordlist';
import {
  isRadicalId,
  mergeRadicals,
  radicalsFrom,
  radicalsFromLegacy,
} from './radicalState';
import { drawingsFrom } from '../domain/ink';
import {
  DEFAULT_SETTINGS,
  emptyState,
  type AppSettings,
  type AppState,
  type PersistedState,
} from './state';

/**
 * Reading a stored workspace back, whichever version of the app wrote it.
 *
 * A document reaches this from the server, or from this browser's storage the
 * first time an account opens where the app used to keep everything locally.
 * Either way it may have been written by any build since the first one, so it
 * is read field by field and brought up to date rather than trusted.
 */

/* ------------------------------------------------------------ version 1 */

/**
 * What the app used to store: a flat list of templates, each one a fixed sheet,
 * with a `collection` string tying the parts of a ready-made set together.
 */
interface LegacyTemplate {
  id: string;
  name: string;
  kind: 'char' | 'radical';
  items: ItemId[];
  options: Record<string, unknown>;
  createdAt?: number;
  updatedAt?: number;
  collection?: string;
  note?: string;
}

interface LegacyState {
  version?: number;
  templates?: LegacyTemplate[];
  learned?: ItemId[];
  settings?: Record<string, unknown>;
}

const PALETTE_IDS: PaletteId[] = ['cinnabar', 'indigo', 'pine', 'plum', 'graphite'];

/**
 * Reads whatever a stored sheet has, and keeps only what a sheet still is.
 *
 * A sheet used to be eight settings; it is a layout and an optional colour
 * now. Two or fewer a page was the full sheet and becomes Study, three or four
 * becomes Drill. Cinnabar was everybody's colour by default rather than by
 * choice, so it becomes "the one in Settings"; any other colour was picked on
 * purpose and stays with the collection.
 */
function sheetFrom(o: unknown): SheetChoice {
  const p = (o ?? {}) as Loose;
  const layout = LAYOUT_IDS.includes(p.layout as LayoutId)
    ? (p.layout as LayoutId)
    : typeof p.perPage === 'number'
      ? layoutFor(p.perPage)
      : DEFAULT_SHEET.layout;
  const palette =
    PALETTE_IDS.includes(p.palette as PaletteId) && !(p.palette === 'cinnabar' && !('layout' in p))
      ? (p.palette as PaletteId)
      : null;
  return { layout, palette };
}

/**
 * Fifteen "HSK 1 — Part n" templates become one HSK 1 collection.
 *
 * Order matters and the old parts carry it only in their names, so they are
 * stitched back together by creation time and then by name, which puts Part 2
 * after Part 1 without parsing the number out of a string the user may have
 * edited.
 */
function migrate(p: LegacyState): AppState {
  const templates = p.templates ?? [];
  const groups = new Map<string, LegacyTemplate[]>();
  for (const t of templates) {
    const key = t.collection ?? ` ${t.id}`;
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }

  const collections: Collection[] = [];
  const radicalCollections: unknown[] = [];
  for (const [key, parts] of groups) {
    parts.sort(
      (a, b) =>
        (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.name.localeCompare(b.name),
    );
    const head = parts[0];
    const name = key.startsWith(' ') ? head.name : key;
    const seen = new Set<ItemId>();
    const items: ItemId[] = [];
    for (const part of parts) {
      for (const id of part.items) {
        if (!seen.has(id)) {
          seen.add(id);
          items.push(id);
        }
      }
    }
    if (head.kind === 'radical') {
      radicalCollections.push({ ...head, name, items });
      continue;
    }
    collections.push({
      id: head.id,
      name,
      items: items.filter(isCharId),
      sheet: sheetFrom(head.options),
      scope: { ...DEFAULT_SCOPE },
      createdAt: head.createdAt ?? Date.now(),
      updatedAt: head.updatedAt ?? Date.now(),
      note: head.note,
    });
  }

  const now = Date.now();
  const learned = p.learned ?? [];
  const recall = spreadIntoBook(learned.filter(isCharId), now);
  return {
    ...emptyState(),
    collections,
    recall,
    learned: learnedFrom(recall),
    radicals: radicalsFromLegacy(
      {
        collections: radicalCollections,
        known: learned.filter(isRadicalId).map((id) => ({ id, at: now })),
        limit: (p.settings as Loose | undefined)?.radicalLimit,
      },
      now,
    ),
    settings: settingsFrom(p.settings, 0),
  };
}

/* ------------------------------------------------------------- version 2 */

type Loose = Record<string, unknown>;

const strOr = (v: unknown, fallback: string) =>
  typeof v === 'string' && v ? v : fallback;

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** The four old difficulty names, in the one dial that replaced them. */
const LEVEL_FROM_DIFFICULTY: Record<string, GeneratedText['level']> = {
  gentle: 'comfort',
  steady: 'edge',
  stretch: 'stretch',
  hard: 'beyond',
};

const levelOf = (v: Loose): GeneratedText['level'] =>
  (v.level as GeneratedText['level']) ??
  LEVEL_FROM_DIFFICULTY[String(v.difficulty)] ??
  'edge';

/**
 * A stored text, brought up to date.
 *
 * Texts written before the app taught anything have no `teach`, no grammar
 * notes and no difficulty. They are still perfectly good reading, so they are
 * filled in rather than dropped — an old text simply teaches nothing, which is
 * exactly what it did.
 */
/** A field only when it has something in it, so plain passages stay as they were stored. */
function optional<K extends string, V>(key: K, v: V | undefined): Partial<Record<K, V>> {
  if (v === undefined || (Array.isArray(v) && v.length === 0)) return {};
  return { [key]: v } as Record<K, V>;
}

function textFrom(v: unknown): GeneratedText | null {
  if (!v || typeof v !== 'object') return null;
  const t = v as Loose;
  const lines = arr<{ zh: string; py: string; en: string }>(t.lines);
  if (!lines.length || typeof t.id !== 'string') return null;
  return {
    id: t.id,
    setId: typeof t.setId === 'string' ? t.setId : undefined,
    title: strOr(t.title, 'Untitled'),
    titleZh: strOr(t.titleZh, strOr(t.title, '')),
    topic: strOr(t.topic, ''),
    length: (t.length as GeneratedText['length']) ?? 'medium',
    level: levelOf(t),
    genre: (t.genre as GeneratedText['genre']) ?? 'story',
    hsk: typeof t.hsk === 'number' ? t.hsk : undefined,
    ceiling: typeof t.ceiling === 'number' ? t.ceiling : undefined,
    hskReported:
      t.hskReported && typeof t.hskReported === 'object'
        ? (t.hskReported as GeneratedText['hskReported'])
        : undefined,
    createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
    model: strOr(t.model, 'Claude'),
    lines,
    vocab: arr(t.vocab),
    questions: arr(t.questions),
    grammar: arr(t.grammar),
    note: strOr(t.note, ''),
    teach: arr<string>(t.teach).filter((c) => typeof c === 'string'),
    glosses:
      t.glosses && typeof t.glosses === 'object'
        ? (t.glosses as GeneratedText['glosses'])
        : {},
    basis: arr<string>(t.basis).filter((c) => typeof c === 'string'),
    read: t.read === true,
    // Texts stored before re-reading was counted have read it once, if at all.
    reads: typeof t.reads === 'number' ? t.reads : t.read === true ? 1 : 0,
    lastReadAt: typeof t.lastReadAt === 'number' ? t.lastReadAt : undefined,
    ...optional('editedAt', typeof t.editedAt === 'number' ? t.editedAt : undefined),
    ...optional('story', storyFrom(t.story)),
    ...optional('endings', arr<string>(t.endings).filter((e) => typeof e === 'string')),
    ...optional('scenes', scenesOf(t.scenes, hasPicture)),
    ...optional('pictures', picturesOf(t.pictures)),
    ...optional('study', studyFrom(t.study)),
  };
}

function setFrom(v: unknown): TextSet | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Loose;
  if (typeof s.id !== 'string') return null;
  return {
    id: s.id,
    name: strOr(s.name, 'Session'),
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
    note: typeof s.note === 'string' ? s.note : undefined,
    order: Array.isArray(s.order) ? s.order.filter((x): x is string => typeof x === 'string') : undefined,
    ...optional('shelf', typeof s.shelf === 'string' && s.shelf.trim() ? s.shelf.trim().slice(0, 40) : undefined),
    ...optional('study', arr<string>(s.study).filter((x): x is ItemId => typeof x === 'string' && x.length > 1)),
    ...optional('skip', arr<string>(s.skip).filter((x): x is string => typeof x === 'string' && x.length > 0)),
    ...optional('catalog', catalogFrom(s.catalog)),
    ...optional('reading', s.reading === 'help' ? ('help' as const) : undefined),
  };
}

/** Which catalogue book a shelf is, and at what version; anything else is no book. */
function catalogFrom(v: unknown): TextSet['catalog'] {
  if (!v || typeof v !== 'object') return undefined;
  const c = v as Loose;
  return typeof c.id === 'string' && c.id && typeof c.version === 'number' && Number.isInteger(c.version) && c.version > 0
    ? { id: c.id.slice(0, 80), version: c.version }
    : undefined;
}

/** What has been done with a text besides reading it; anything malformed is simply not there. */
function studyFrom(v: unknown): TextStudy | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const s = v as Loose;
  const when = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  const out: TextStudy = {
    ...optional('heard', when(s.heard)),
    ...optional('listened', typeof s.listened === 'number' && Number.isInteger(s.listened) && s.listened > 0 ? s.listened : undefined),
    ...optional('listens', typeof s.listens === 'number' && Number.isInteger(s.listens) && s.listens > 0 ? s.listens : undefined),
    ...optional('translated', when(s.translated)),
    ...optional('written', arr<string>(s.written).filter((c) => typeof c === 'string')),
    ...optional('answered', arr<number>(s.answered).filter((n) => Number.isInteger(n) && n >= 0)),
    ...optional('answers', answersFrom(s.answers)),
    ...optional('copied', typeof s.copied === 'number' && Number.isInteger(s.copied) && s.copied > 0 ? s.copied : undefined),
    ...optional('dictated', typeof s.dictated === 'number' && Number.isInteger(s.dictated) && s.dictated > 0 ? s.dictated : undefined),
    ...optional('parasRead', arr<number>(s.parasRead).filter((n) => Number.isInteger(n) && n >= 0)),
    ...optional('marks', marksFrom(s.marks)),
    ...optional('drawings', drawingsFrom(s.drawings)),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Highlights and notes, by a sentence's index: a time, a note no longer than a page, and `off` once taken off. */
function marksFrom(v: unknown): Record<string, SentenceMark> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, SentenceMark> = {};
  for (const [k, raw] of Object.entries(v as Loose)) {
    if (!/^\d{1,4}$/.test(k) || !raw || typeof raw !== 'object') continue;
    const m = raw as Loose;
    if (typeof m.at !== 'number' || !Number.isFinite(m.at)) continue;
    out[k] = {
      at: m.at,
      ...(typeof m.note === 'string' && m.note.trim() ? { note: m.note.trim().slice(0, 2000) } : {}),
      ...(m.off === true ? { off: true as const } : {}),
    };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Answers to a text's questions: a question's index to the text written, nothing longer than a page. */
function answersFrom(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, a] of Object.entries(v as Loose)) {
    if (/^\d{1,3}$/.test(k) && typeof a === 'string' && a.trim()) out[k] = a.trim().slice(0, 2000);
  }
  return Object.keys(out).length ? out : undefined;
}

/** The session in progress. Anything malformed simply means no session. */
function planFrom(v: unknown): TextPlan | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Loose;
  const specs = arr<Loose>(p.specs)
    .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
    // Field by field: a plan stored before the rarity dial was folded into the
    // level would otherwise carry two dead keys around forever.
    .map(
      (s): TextSpec => ({
        id: String(s.id),
        topic: strOr(s.topic, ''),
        length: (s.length as TextSpec['length']) ?? 'medium',
        level: levelOf(s),
        genre: (s.genre as TextSpec['genre']) ?? 'story',
        newCount: typeof s.newCount === 'number' ? s.newCount : 5,
        questions: s.questions !== false,
        // Plans stored before the band existed were pitched by level alone.
        hsk: clampBand(typeof s.hsk === 'number' ? s.hsk : 2),
        ceiling: clampBand(typeof s.ceiling === 'number' ? s.ceiling : 3),
        structure: s.structure === 'units' ? 'units' : 'flow',
        vocabMode: s.vocabMode === 'strict' ? 'strict' : 'soft',
        include: strOr(s.include, ''),
        pictures: s.pictures === true || undefined,
      }),
    );
  if (!specs.length) return null;
  return {
    id: strOr(p.id, 'plan'),
    name: strOr(p.name, 'Writing session'),
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
    setId: typeof p.setId === 'string' ? p.setId : null,
    basis: arr<string>(p.basis),
    basisCount: typeof p.basisCount === 'number' ? p.basisCount : 150,
    met: arr<string>(p.met),
    supplement: strOr(p.supplement, ''),
    script: p.script === 'both' ? 'both' : 'simplified',
    specs,
    response: strOr(p.response, ''),
    step: (p.step as TextPlan['step']) ?? 'plan',
    copiedAt: typeof p.copiedAt === 'number' ? p.copiedAt : undefined,
  };
}

/** A collection's explained words, with anything that is not one dropped. */
function wordsFrom(v: unknown): CollectionWord[] | undefined {
  const words = arr<Loose>(v)
    .filter((w) => w && typeof w === 'object' && typeof w.w === 'string' && w.w)
    .map(
      (w): CollectionWord => ({
        w: String(w.w),
        py: strOr(w.py, ''),
        d: strOr(w.d, ''),
        hsk: typeof w.hsk === 'number' ? w.hsk : null,
        explain: strOr(w.explain, ''),
        examples: arr<Loose>(w.examples)
          .filter((l) => l && typeof l === 'object' && typeof l.zh === 'string')
          .map((l): TextLine => ({ zh: String(l.zh), py: strOr(l.py, ''), en: strOr(l.en, '') })),
      }),
    );
  return words.length ? words : undefined;
}

/** The word list in progress. Anything malformed simply means none. */
function listPlanFrom(v: unknown): WordListPlan | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Loose;
  if (typeof p.id !== 'string') return null;
  const base = emptyListPlan(p.id, finite(p.createdAt, Date.now()));
  const step = LIST_STEPS.find((s) => s.id === p.step)?.id ?? base.step;
  return {
    ...base,
    name: strOr(p.name, base.name),
    request: strOr(p.request, ''),
    size: finite(p.size, base.size),
    ceiling: finite(p.ceiling, base.ceiling),
    phrases: p.phrases !== false,
    lang: p.lang === 'ru' ? 'ru' : 'en',
    response: strOr(p.response, ''),
    step,
    copiedAt: typeof p.copiedAt === 'number' ? p.copiedAt : undefined,
  };
}

/**
 * Settings, field by field.
 *
 * Spreading whatever was stored would keep dead keys alive forever — the
 * Anthropic API key the reader used to need, for one, which should not linger
 * anywhere now that nothing sends it anywhere.
 */
function settingsFrom(v: unknown, version: number): AppSettings {
  const s = (v ?? {}) as Loose;
  const num = (x: unknown, fallback: number) =>
    typeof x === 'number' && Number.isFinite(x) ? x : fallback;
  return {
    theme: (s.theme as AppSettings['theme']) ?? DEFAULT_SETTINGS.theme,
    hskBand: num(s.hskBand, DEFAULT_SETTINGS.hskBand),
    footerNote: strOr(s.footerNote, DEFAULT_SETTINGS.footerNote),
    // The texts' colour was the only colour Settings had; it is every sheet's now.
    printPalette: PALETTE_IDS.includes((s.printPalette ?? s.readerPalette) as PaletteId)
      ? ((s.printPalette ?? s.readerPalette) as PaletteId)
      : DEFAULT_SETTINGS.printPalette,
    readerPractice: s.readerPractice !== false,
    basisCount: num(s.basisCount, DEFAULT_SETTINGS.basisCount),
    modelName: strOr(s.modelName, DEFAULT_SETTINGS.modelName),
    pitchChart: s.pitchChart !== false,
    // Kept inside what the page offers: a document written by hand, or by an
    // older build that knew nothing of either, still opens.
    guidedPace: clamp(num(s.guidedPace, DEFAULT_SETTINGS.guidedPace), 0.4, 1),
    silenceStop: clamp(num(s.silenceStop, DEFAULT_SETTINGS.silenceStop), 0, 15),
    // Chen was three takes for a day (chen-steady, chen-tutor), and then
    // took Jun's voice; whichever of them was kept, it is the one Chen now.
    talkVoices: Array.isArray(s.talkVoices)
      ? [
          ...new Set(
            s.talkVoices
              .filter((v): v is string => typeof v === 'string')
              .map((v) => (v.startsWith('chen-') || v === 'jun' ? 'chen' : v)),
          ),
        ].slice(0, 20)
      : DEFAULT_SETTINGS.talkVoices,
    readerLayout: s.readerLayout === 'sentences' ? 'sentences' : 'paragraph',
    markNew: s.markNew !== false,
    // Before words could be learned, a word's band was all a passage could
    // mark it by. It marks the words you do not know now, and the bands are
    // turned off — once, for a document from before words; after that they
    // stay however they were left.
    markAbove: version < 7 ? false : s.markAbove !== false,
    markUnknown: s.markUnknown !== false,
    // 0 once meant "work it out"; the level is chosen in Settings now, from HSK 1.
    targetHsk: clamp(Math.round(num(s.targetHsk, DEFAULT_SETTINGS.targetHsk)), 1, 7),
    readerTraditional: s.readerTraditional === true,
    readerScale: clamp(num(s.readerScale, DEFAULT_SETTINGS.readerScale), 0.8, 1.6),
    newPerDay: clamp(Math.round(num(s.newPerDay, DEFAULT_SETTINGS.newPerDay)), 1, 20),
    cardsPerDay: clamp(Math.round(num(s.cardsPerDay, DEFAULT_SETTINGS.cardsPerDay)), 5, 100),
    cardSkills: cardSkillsFrom(s.cardSkills),
    dailyGoal: s.dailyGoal === 'minutes' ? 'minutes' : 'plan',
    goalMinutes: clamp(Math.round(num(s.goalMinutes, DEFAULT_SETTINGS.goalMinutes)), 5, 120),
    restDays: s.restDays !== false,
    videoWordsTo: strOr(s.videoWordsTo, DEFAULT_SETTINGS.videoWordsTo),
    videoCharsTo: strOr(s.videoCharsTo, DEFAULT_SETTINGS.videoCharsTo),
    speakV2: s.speakV2 === true,
  };
}

const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));

/** The kinds of card asked, in their own order; never none, which would be a deck that asks nothing. */
function cardSkillsFrom(v: unknown): CardSkill[] {
  const asked = Array.isArray(v) ? CARD_SKILLS.filter((k) => v.includes(k)) : [];
  return asked.length ? asked : [...DEFAULT_SETTINGS.cardSkills];
}

/* ------------------------------------------------------------- version 3 */

const finite = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** One scheduling record, field by field, with anything unreadable dropped. */
function recallFrom(v: unknown, now: number): Recall | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Loose;
  const s = finite(r.s, 0);
  if (s <= 0) return null;
  return {
    s,
    d: Math.min(10, Math.max(1, finite(r.d, 5))),
    last: finite(r.last, now),
    // Records written before the app kept the date only know when they were
    // last answered. That is the best available answer to "since when", and
    // for something ticked once and never reviewed it is the right one.
    since: finite(r.since, finite(r.last, now)),
    due: finite(r.due, now),
    reps: Math.max(0, Math.round(finite(r.reps, 1))),
    lapses: Math.max(0, Math.round(finite(r.lapses, 0))),
    ...(r.claim === true ? { claim: true as const } : {}),
    ...(r.set === 0 || r.set === 1 || r.set === 2 || r.set === 3 ? { set: r.set } : {}),
  };
}

/**
 * The memory, from whatever was stored.
 *
 * Before version 4 there was no memory — there was a list of items you had
 * ticked. Those are not evidence of anything, so they are not treated as
 * evidence: each becomes a record marked believed-but-unverified, falling due
 * over the next three weeks rather than all at once, oldest tick first. The
 * first few review sessions after this migration are therefore an audit of
 * what you had claimed, which is the honest place to start.
 */
function memoryFrom(raw: unknown, learned: ItemId[], now: number): RecallBook {
  const stored = raw && typeof raw === 'object' ? (raw as Loose) : null;
  if (!stored) return spreadIntoBook(learned, now);

  const book: RecallBook = {};
  for (const id in stored) {
    // Radicals had records here when a tick was the only thing a radical could
    // have. They are known-or-not now, and their own slice keeps that. Words
    // have records of their own since version 7.
    if (!isItemId(id)) continue;
    const entry = stored[id];
    if (!entry || typeof entry !== 'object') continue;
    const sk: SkillBook = {};
    for (const skill of SKILLS) {
      const r = recallFrom((entry as Loose)[skill], now);
      if (r) sk[skill] = r;
    }
    if (Object.keys(sk).length) book[id] = sk;
  }

  // A document written here, then ticked in an older build: anything on the
  // list with no record of its own still counts.
  const missing = learned.filter((id) => !book[id]?.recognise);
  if (missing.length) {
    const seeded = spreadAsserted(missing, now);
    for (const id in seeded) book[id] = { ...book[id], recognise: seeded[id] };
  }
  return book;
}

function spreadIntoBook(learned: ItemId[], now: number): RecallBook {
  const seeded = spreadAsserted(learned, now);
  const book: RecallBook = {};
  for (const id in seeded) book[id] = { recognise: seeded[id] };
  return book;
}

/**
 * Recall sheets that were printed and never marked.
 *
 * Dropped rather than repaired if anything is missing: an unmarked sheet is a
 * reminder, and a reminder you cannot act on is worse than none.
 */
function printedSheetFrom(v: unknown): PrintedSheet | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Loose;
  const items = arr<ItemId>(p.items).filter((i) => typeof i === 'string');
  if (typeof p.id !== 'string' || !items.length) return null;
  return {
    id: p.id,
    name: strOr(p.name, 'Recall sheet'),
    items,
    printedAt: finite(p.printedAt, Date.now()),
    gradedAt: typeof p.gradedAt === 'number' ? p.gradedAt : null,
  };
}

/* ------------------------------------------------------------------- io */

/**
 * Radicals a document written before they had a slice of their own is carrying
 * among the characters: a tick in the learned list, or the record that ticking
 * one made in the review book.
 */
function legacyKnownRadicals(raw: unknown, learned: unknown[], now: number) {
  const out: Array<{ id: string; at: number }> = [];
  const stored = raw && typeof raw === 'object' ? (raw as Loose) : {};
  for (const id in stored) {
    if (!isRadicalId(id)) continue;
    const claim = recallFrom((stored[id] as Loose | undefined)?.recognise, now);
    if (claim) out.push({ id, at: claim.last });
  }
  for (const id of learned) if (isRadicalId(id)) out.push({ id, at: now });
  return out;
}

/** Any stored workspace, of any version, as the state the app works with. Never throws. */
export function hydrate(raw: unknown): AppState {
  const p = raw as PersistedState & LegacyState;
  if (!p || typeof p !== 'object') return emptyState();
  if (!Array.isArray(p.collections)) return migrate(p);

  const now = Date.now();
  const learned = arr<ItemId>(p.learned);
  const recall = memoryFrom(p.recall, learned.filter(isItemId), now);
  const stored = p.collections as Array<Collection & { kind?: string }>;

  // Before version 6 a radical collection was a collection like any other, and
  // a radical you had ticked sat in the learned list beside the characters.
  // Both move into the radical slice, and nothing here reads them again.
  const legacy = radicalsFromLegacy(
    {
      collections: stored.filter((c) => c?.kind === 'radical'),
      known: legacyKnownRadicals(p.recall, learned, now),
      limit: (p.settings as Loose | undefined)?.radicalLimit,
    },
    now,
  );

  return {
    collections: stored
      .filter((c) => c && typeof c === 'object' && c.kind !== 'radical')
      .map((c) => ({
        id: c.id,
        name: c.name,
        items: withListWords(arr<ItemId>(c.items).filter(isItemId), c.words, finite(p.version, 0)),
        sheet: sheetFrom(c.sheet),
        scope: { ...DEFAULT_SCOPE, ...(c.scope ?? {}) },
        createdAt: finite(c.createdAt, now),
        updatedAt: finite(c.updatedAt, now),
        presetId: c.presetId,
        note: c.note,
        words: wordsFrom(c.words),
        brief: typeof c.brief === 'string' && c.brief ? c.brief : undefined,
      })),
    recall,
    sheets: arr<unknown>(p.sheets)
      .map(printedSheetFrom)
      .filter((x): x is PrintedSheet => x !== null),
    learned: learnedFrom(recall),
    texts: arr<unknown>(p.texts)
      .map(textFrom)
      .filter((t): t is GeneratedText => t !== null),
    sets: arr<unknown>(p.sets)
      .map(setFrom)
      .filter((s): s is TextSet => s !== null),
    plan: planFrom(p.plan),
    listPlan: listPlanFrom(p.listPlan),
    radicals: p.radicals ? mergeRadicals(radicalsFrom(p.radicals, now), legacy) : legacy,
    settings: settingsFrom(p.settings, typeof p.version === 'number' ? p.version : 0),
    activity: activityFrom(p.activity),
    play: playFrom(p.play),
    videos: arr<unknown>(p.videos)
      .map(videoFrom)
      .filter((v): v is Video => v !== null),
  };
}

/**
 * A list Claude wrote was made of words, but until version 7 only its
 * characters could be items — the words rode along, explained but never
 * asked about. They join the collection once, after its characters and in
 * the list's order, so the words the list was for are learned as words.
 */
function withListWords(items: ItemId[], words: unknown, version: number): ItemId[] {
  if (version >= 7 || !Array.isArray(words)) return items;
  const have = new Set(items);
  const out = [...items];
  for (const w of words) {
    const text = w && typeof w === 'object' ? (w as Loose).w : null;
    // A set phrase with an ellipsis in it (我想要…) is an example, not a word.
    if (typeof text !== 'string' || !/^[\u4e00-\u9fff]{1,8}$/.test(text)) continue;
    const id = wordId(text);
    if (!have.has(id)) {
      have.add(id);
      out.push(id);
    }
  }
  return out;
}

export function serialise(s: AppState): PersistedState {
  return {
    version: 11,
    collections: s.collections,
    recall: s.recall,
    sheets: s.sheets,
    // Written out as well as the memory it comes from, so a document written
    // here still opens in a build that has never heard of scheduling.
    learned: [...s.learned],
    texts: s.texts,
    sets: s.sets,
    plan: s.plan,
    listPlan: s.listPlan,
    radicals: s.radicals,
    settings: s.settings,
    activity: s.activity,
    play: s.play,
    videos: s.videos,
  };
}
