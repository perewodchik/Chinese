import { hasPicture } from '../data/pictures';
import { picturesOf, type TextPicture } from './pictures';
import { scenesOf, storyOf, type Scene, type Story } from './story';
import {
  coverageOf,
  hanziIn,
  isHanzi,
  LINE_KINDS,
  type GeneratedText,
  type GrammarNote,
  type HelpKind,
  type HelpPiece,
  type LineKind,
  type TextLine,
  type TextPlan,
  type TextSpec,
  type TextWord,
} from './text';

/**
 * Reading Claude's reply.
 *
 * This is the part of the feature that has to be forgiving, because it is the
 * part a person operates by hand. What arrives on the clipboard might be a
 * clean JSON block; it might also have a sentence of preamble, a trailing
 * "hope this helps", smart quotes, a trailing comma, a comment, a literal
 * newline inside a string, or a reply that ran out of room halfway through the
 * fourth passage. All of those are recoverable, and refusing them would send
 * the reader back to the chat window for no good reason.
 *
 * The order of attack is: parse the code block, parse the whole thing, repair
 * and retry, and finally go looking for individual passage objects wherever
 * they are. Only then does it give up.
 */

export type Route = 'clean' | 'repaired' | 'salvaged' | 'none';

/** A character the writer says it introduced, with its own gloss. */
export interface TaughtChar {
  c: string;
  py: string;
  d: string;
}

export interface DraftText {
  /** the brief this answers, if it said */
  specId: string | null;
  title: string;
  titleZh: string;
  /** what the writer says it taught */
  teach: TaughtChar[];
  lines: TextLine[];
  vocab: TextWord[];
  questions: TextLine[];
  grammar: GrammarNote[];
  note: string;
  /** the writer's own count of distinct characters per HSK band */
  hsk?: Record<string, number>;
  /** a story with choices, when the passage is one */
  story?: Story;
  scenes?: Scene[];
  /** what to draw above each paragraph */
  pictures?: TextPicture[];
}

export interface ParseResult {
  drafts: DraftText[];
  route: Route;
  problems: string[];
}

/* ----------------------------------------------------------- json finding */

/** Every fenced block in the reply, closed or not. */
export function fences(raw: string): string[] {
  const out: string[] = [];
  const re = /```[a-zA-Z]*\s*\n([\s\S]*?)(?:```|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) if (m[1].trim()) out.push(m[1]);
  return out;
}

/**
 * One pass over the text that fixes the four things models actually get wrong
 * in JSON: comments, trailing commas, raw control characters inside strings,
 * and curly quotes standing in for the straight ones around a key or value.
 *
 * It is string-aware, so a comma inside a sentence and a `//` inside a URL are
 * left alone — and Chinese curly quotes inside a string, which are ordinary
 * punctuation here, are never touched.
 */
function repair(src: string): string {
  const s = src.replace(/[\uFEFF\u200B-\u200D]/g, '').replace(/\u00A0/g, ' ');
  // Built as pieces rather than one growing string: the trailing-comma fix has
  // to reach backwards, and doing that to a 50KB string at every closing brace
  // is how reading a paste starts taking a visible second.
  const out: string[] = [];
  let inString = false;
  let escape = false;

  /** Index of the last piece that is not whitespace, or -1. */
  const lastSolid = () => {
    let k = out.length - 1;
    while (k >= 0 && (out[k] === '' || /^\s*$/.test(out[k]))) k--;
    return k;
  };

  for (let i = 0; i < s.length; i++) {
    const c = s[i];

    if (inString) {
      if (escape) {
        out.push(c);
        escape = false;
        continue;
      }
      if (c === '\\') {
        out.push(c);
        escape = true;
        continue;
      }
      if (c === '"') {
        inString = false;
        out.push(c);
        continue;
      }
      // A literal newline inside a string is invalid JSON, and a very common
      // way for a long English sentence to come back wrapped.
      if (c === '\n') {
        out.push('\\n');
        continue;
      }
      if (c === '\r') continue;
      if (c === '\t') {
        out.push('\\t');
        continue;
      }
      out.push(c);
      continue;
    }

    // Outside a string.
    if (c === '"') {
      inString = true;
      out.push(c);
      continue;
    }
    // A curly quote where a straight one belongs — but only where a string can
    // legally start, so the ones inside Chinese dialogue are never touched.
    if (c === '“' || c === '”') {
      const k = lastSolid();
      const prev = k < 0 ? '' : out[k];
      if (prev === '' || '{[:,'.includes(prev)) {
        inString = true;
        out.push('"');
        continue;
      }
    }
    if (c === '/' && s[i + 1] === '/') {
      while (i < s.length && s[i] !== '\n') i++;
      out.push('\n');
      continue;
    }
    if (c === '/' && s[i + 1] === '*') {
      i += 2;
      while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++;
      i++;
      continue;
    }
    if (c === '}' || c === ']') {
      const k = lastSolid();
      if (k >= 0 && out[k] === ',') out[k] = '';
      out.push(c);
      continue;
    }
    out.push(c);
  }

  // A reply that stopped mid-sentence: close what is still open, so at least
  // the passages before the cut survive.
  if (inString) out.push('"');
  return out.join('');
}

export function tryParse(text: string): { value: unknown; repaired: boolean } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return { value: JSON.parse(trimmed), repaired: false };
  } catch {
    /* fall through to the repair pass */
  }
  try {
    return { value: JSON.parse(repair(trimmed)), repaired: true };
  } catch {
    return null;
  }
}

/** Walks from `start` to the brace that closes it, ignoring braces in strings. */
export function balancedEnd(s: string, start: number): number {
  const open = s[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return i;
  }
  return -1;
}

/** The outermost JSON-looking spans in a blob of prose. */
export function spans(raw: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] !== '{' && raw[i] !== '[') continue;
    const end = balancedEnd(raw, i);
    if (end < 0) {
      out.push(raw.slice(i));
      break;
    }
    out.push(raw.slice(i, end + 1));
    i = end;
  }
  return out;
}

/**
 * Last resort: pull individual passage objects out of the text, wherever they
 * are, ignoring whatever container was meant to hold them. This is what saves
 * a reply that was cut off — the finished passages parse, the half-written one
 * does not, and nothing else is lost.
 */
function salvage(raw: string): unknown[] {
  const out: unknown[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] !== '{') continue;
    const peek = raw.slice(i, i + 400);
    if (!/"(lines|zh|title|titleZh|id)"\s*:/.test(peek)) continue;
    const end = balancedEnd(raw, i);
    const body = end < 0 ? raw.slice(i) : raw.slice(i, end + 1);
    const parsed = tryParse(body);
    if (parsed && asText(parsed.value)) {
      out.push(parsed.value);
      if (end < 0) break;
      i = end;
    }
  }
  return out;
}

/* ------------------------------------------------------------ normalising */

export type Bag = Record<string, unknown>;

export const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export const pick = (o: Bag, ...keys: string[]): string => {
  for (const k of keys) {
    const v = str(o[k]);
    if (v) return v;
  }
  return '';
};

export const arrayOf = (o: Bag, ...keys: string[]): unknown[] => {
  for (const k of keys) if (Array.isArray(o[k])) return o[k] as unknown[];
  return [];
};

export function asLine(v: unknown): TextLine | null {
  if (typeof v === 'string') {
    return hanziIn(v).length ? { zh: v.trim(), py: '', en: '' } : null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Bag;
  const zh = pick(o, 'zh', 'hanzi', 'chinese', 'cn', 'text', 'sentence', 'q');
  if (!zh || !hanziIn(zh).length) return null;
  const line: TextLine = {
    zh,
    py: pick(o, 'py', 'pinyin', 'reading'),
    en: pick(o, 'en', 'english', 'translation', 'tr', 'meaning'),
  };
  const zht = pick(o, 'zht', 'traditional', 'trad', 'zhTrad');
  if (zht && hanziIn(zht).length) line.zht = zht;
  // `p` was once a pinyin key; now it marks a paragraph. A string there is the
  // old meaning, and only fills the pinyin if nothing else did.
  if (o.p === true || o.para === true || o.paragraph === true) line.p = true;
  else if (!line.py && typeof o.p === 'string') line.py = o.p.trim();
  const a = pick(o, 'a', 'answer', 'modelAnswer');
  if (a) line.a = a;
  const who = pick(o, 'who', 'speaker', 'name');
  if (who) line.who = who.slice(0, 12);
  const kind = pick(o, 'kind');
  if ((LINE_KINDS as readonly string[]).includes(kind)) line.kind = kind as LineKind;
  const box = asBox(o.box);
  if (box) line.box = box;
  const help = asHelp(o.help);
  if (help) line.help = help;
  const lit = pick(o, 'lit', 'literal', 'wordForWord');
  if (lit) line.lit = lit;
  return line;
}

const HELP_KINDS: readonly HelpKind[] = ['word', 'phrase', 'name', 'grammar'];

/** A line's help pieces, for a book read with help; anything that is not a list of pieces is none. */
function asHelp(v: unknown): HelpPiece[] | undefined {
  if (!Array.isArray(v) || !v.length) return undefined;
  const out: HelpPiece[] = [];
  for (const p of v) {
    if (!p || typeof p !== 'object') return undefined;
    const o = p as Bag;
    const zh = typeof o.zh === 'string' ? o.zh : '';
    if (!zh) return undefined;
    const kind = HELP_KINDS.includes(o.kind as HelpKind) ? (o.kind as HelpKind) : 'word';
    out.push({ zh, py: typeof o.py === 'string' ? o.py.trim() : '', en: typeof o.en === 'string' ? o.en.trim() : '', kind });
  }
  return out;
}

/** Where a comic's line is on its page, in % of the photo; anything off the photo is no place at all. */
function asBox(v: unknown): TextLine['box'] | undefined {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return undefined;
  const [x, y, w, h] = v as number[];
  if (x! < 0 || y! < 0 || w! <= 0 || h! <= 0 || x! + w! > 100.5 || y! + h! > 100.5) return undefined;
  return [x!, y!, w!, h!].map((n) => Math.round(n * 10) / 10) as TextLine['box'];
}

function asCounts(v: unknown): Record<string, number> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Bag)) {
    if (typeof n === 'number' && Number.isFinite(n) && /^\d$/.test(k.replace(/\D/g, ''))) {
      out[k.replace(/\D/g, '')] = n;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function asWord(v: unknown): TextWord | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Bag;
  const w = pick(o, 'w', 'word', 'hanzi', 'zh', 'term');
  if (!w) return null;
  return {
    w,
    py: pick(o, 'py', 'pinyin', 'p', 'reading'),
    d: pick(o, 'd', 'def', 'definition', 'meaning', 'en', 'english'),
    isNew: o.new === true || o.isNew === true,
  };
}

function asGrammar(v: unknown): GrammarNote | null {
  if (typeof v === 'string') return v.trim() ? { point: v.trim(), zh: '', en: '' } : null;
  if (!v || typeof v !== 'object') return null;
  const o = v as Bag;
  const point = pick(o, 'point', 'name', 'title', 'grammar', 'pattern', 'note');
  if (!point) return null;
  return {
    point,
    zh: pick(o, 'zh', 'example', 'hanzi', 'sentence'),
    en: pick(o, 'en', 'english', 'translation', 'explanation'),
  };
}

function asTaught(v: unknown): TaughtChar | null {
  if (typeof v === 'string') {
    const c = [...v].find(isHanzi);
    return c ? { c, py: '', d: '' } : null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Bag;
  const raw = pick(o, 'c', 'char', 'character', 'hanzi', 'zh', 'w');
  const c = [...raw].find(isHanzi);
  if (!c) return null;
  return {
    c,
    py: pick(o, 'py', 'pinyin', 'p', 'reading'),
    d: pick(o, 'd', 'def', 'definition', 'meaning', 'en', 'english', 'gloss'),
  };
}

function asText(v: unknown): DraftText | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Bag;
  // A story with choices keeps its sentences in its nodes; they become the
  // passage's lines, each tagged with its node (see domain/story).
  const told = storyOf(o.story ?? (o.nodes ? o : null), asLine);
  const lines = told
    ? told.lines
    : arrayOf(o, 'lines', 'passage', 'sentences', 'text', 'body')
        .map(asLine)
        .filter((l): l is TextLine => l !== null);
  if (!lines.length) return null;
  const scenes = scenesOf(o.scenes, hasPicture);
  // Only described here: a key arrives when the picture is drawn, never with the text.
  const pictures = picturesOf(o.pictures).map(({ para, prompt }) => ({ para, prompt }));

  const id = pick(o, 'id', 'specId', 'ref', 'key');
  return {
    specId: id || null,
    title: pick(o, 'title', 'titleEn', 'englishTitle') || 'Untitled',
    titleZh: pick(o, 'titleZh', 'title_zh', 'chineseTitle', 'zhTitle'),
    teach: arrayOf(o, 'teach', 'newCharacters', 'new', 'taught', 'characters')
      .map(asTaught)
      .filter((t): t is TaughtChar => t !== null),
    lines,
    vocab: arrayOf(o, 'vocab', 'words', 'vocabulary', 'newWords')
      .map(asWord)
      .filter((w): w is TextWord => w !== null),
    questions: arrayOf(o, 'questions', 'qs', 'comprehension')
      .map(asLine)
      .filter((l): l is TextLine => l !== null),
    grammar: arrayOf(o, 'grammar', 'grammarNotes', 'points', 'notes')
      .map(asGrammar)
      .filter((g): g is GrammarNote => g !== null),
    note: pick(o, 'note', 'teacherNote', 'advice', 'comment', 'tip'),
    hsk: asCounts(o.hsk ?? o.hskDistribution),
    ...(told ? { story: told.story } : {}),
    ...(scenes.length ? { scenes } : {}),
    ...(pictures.length ? { pictures } : {}),
  };
}

/** Pulls every passage out of one parsed value, whatever it is wrapped in. */
function harvest(v: unknown, out: DraftText[], seen: Set<string>) {
  if (Array.isArray(v)) {
    v.forEach((x) => harvest(x, out, seen));
    return;
  }
  if (!v || typeof v !== 'object') return;
  const o = v as Bag;
  const nested = ['texts', 'passages', 'items', 'results', 'output', 'data'].find((k) =>
    Array.isArray(o[k]),
  );
  if (nested) {
    harvest(o[nested], out, seen);
    return;
  }
  const t = asText(o);
  if (!t) {
    // Not a passage: look inside. Whatever container the model reached for —
    // `{"result": {"texts": …}}`, one object per passage keyed by its id — the
    // passages are somewhere in there, and finding them costs one walk.
    for (const child of Object.values(o)) {
      if (child && typeof child === 'object') harvest(child, out, seen);
    }
    return;
  }
  const key = `${t.specId ?? ''}|${t.titleZh || t.title}|${t.lines[0]?.zh ?? ''}`;
  if (seen.has(key)) return;
  seen.add(key);
  out.push(t);
}

/* ---------------------------------------------------------------- parsing */

/**
 * Why nothing could be read out of a paste, said so it can be put right
 * (K21): the prompt pasted back instead of the answer, an answer cut off
 * part-way, an answer with no JSON in it at all, or JSON that holds nothing
 * of the kind asked for. `what` names what was looked for: "passages",
 * "words".
 */
/** Words only the prompts say ("One JSON code block and nothing else", "What to send back") — never an answer. */
export const looksLikePrompt = (raw: string) =>
  /Reply with one ```json block|One JSON code block and nothing else|A single JSON object, in one json code block|## What to send back/i.test(raw);

export function whyNothing(raw: string, what: string): string {
  const text = raw.trim();
  if (looksLikePrompt(text))
    return `This looks like the prompt, not Claude’s answer. Send the prompt in Claude, then copy what Claude writes back — the copy button under its reply — and paste that here.`;
  const opened = (text.match(/```/g) ?? []).length;
  const braces = [...text].reduce((n, c) => n + (c === '{' ? 1 : c === '}' ? -1 : 0), 0);
  if (opened % 2 === 1 || braces > 0)
    return `The answer stops part-way — Claude was cut off. In Claude, write “continue”, then paste both parts here, one after the other.`;
  if (!/[{[]/.test(text))
    return `There is no JSON in this. Ask Claude: “Please send it again as one json code block”, then copy the whole reply.`;
  return `No ${what} found. Paste Claude’s whole reply, including the \`\`\`json block — or ask it to send the JSON again.`;
}


export function parseResponse(raw: string): ParseResult {
  const problems: string[] = [];
  if (!raw.trim()) return { drafts: [], route: 'none', problems: [] };
  // The prompt pasted back holds an example of the answer: read as one, it would make a text of the example.
  if (looksLikePrompt(raw)) return { drafts: [], route: 'none', problems: [whyNothing(raw, 'passages')] };

  const drafts: DraftText[] = [];
  const seen = new Set<string>();
  let route: Route = 'none';

  // Every fenced block, not just the first: a long answer often arrives as two
  // messages, and pasting both one after the other should simply work.
  for (const c of fences(raw)) {
    const parsed = tryParse(c);
    if (!parsed) continue;
    const before = drafts.length;
    harvest(parsed.value, drafts, seen);
    if (drafts.length > before && route !== 'repaired') {
      route = parsed.repaired ? 'repaired' : 'clean';
    }
  }

  if (!drafts.length) {
    for (const c of [raw, ...spans(raw)]) {
      const parsed = tryParse(c);
      if (!parsed) continue;
      harvest(parsed.value, drafts, seen);
      if (drafts.length) {
        route = parsed.repaired ? 'repaired' : 'clean';
        break;
      }
    }
  }

  if (!drafts.length) {
    for (const v of salvage(raw)) harvest(v, drafts, seen);
    if (drafts.length) {
      route = 'salvaged';
      problems.push(
        'The reply was not valid JSON end to end, so the passages were read out of it one at a time. Check each one below before saving.',
      );
    }
  }

  if (!drafts.length) {
    problems.push(whyNothing(raw, 'passages'));
  }

  return { drafts, route, problems };
}

/* --------------------------------------------------------------- matching */

const normId = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export interface Match {
  draft: DraftText;
  /** the brief it answers, when one could be found */
  spec: TextSpec | null;
}

/**
 * Ties each passage back to the brief it was written for.
 *
 * By id first, because that is what the prompt asked for, then by position for
 * the ones that lost their id on the way. Position is a fair guess: the prompt
 * lists the briefs in order and models answer in order.
 */
export function matchToSpecs(drafts: DraftText[], specs: TextSpec[]): Match[] {
  const byId = new Map(specs.map((s) => [normId(s.id), s]));
  const used = new Set<string>();
  const out: Match[] = drafts.map((draft) => {
    const spec = draft.specId ? byId.get(normId(draft.specId)) : undefined;
    if (spec && !used.has(spec.id)) {
      used.add(spec.id);
      return { draft, spec };
    }
    return { draft, spec: null };
  });

  const spare = specs.filter((s) => !used.has(s.id));
  for (const m of out) {
    if (m.spec) continue;
    const next = spare.shift();
    if (next) {
      m.spec = next;
      used.add(next.id);
    }
  }
  return out;
}

/**
 * Turns a matched passage into the text the app stores.
 *
 * What counts as new is decided here, not taken on trust: every character in
 * the passage that was in neither the inventory nor the "already met" list is
 * new, in the order the passage introduces it. The writer's own list is used
 * for its glosses — it knows what it meant by a character the library has
 * never heard of — but it does not get to leave one out.
 */
export function toText(
  match: Match,
  plan: Pick<TextPlan, 'basis' | 'met' | 'supplement'>,
  model: string,
): Omit<GeneratedText, 'id' | 'createdAt' | 'read'> {
  const { draft, spec } = match;
  const basis = [...new Set([...plan.basis, ...plan.met, ...hanziIn(plan.supplement ?? '')])];
  const known = new Set(basis);
  const cover = coverageOf(draft, known);
  const teach = cover.fresh;
  const fresh = new Set(teach);

  const glosses: Record<string, { py: string; d: string }> = {};
  for (const t of draft.teach) {
    if (fresh.has(t.c) && (t.py || t.d)) glosses[t.c] = { py: t.py, d: t.d };
  }

  return {
    setId: undefined,
    title: draft.title,
    titleZh: draft.titleZh || draft.title,
    topic: spec?.topic.trim() || draft.title,
    length: spec?.length ?? 'medium',
    level: spec?.level ?? 'edge',
    genre: spec?.genre ?? 'story',
    hsk: spec?.hsk,
    ceiling: spec?.ceiling,
    hskReported: draft.hsk,
    model,
    lines: draft.lines,
    vocab: draft.vocab.map((w) => ({
      ...w,
      // Trust the flag, but check it: a word is new if it is built from a
      // character that was new in this passage.
      isNew: w.isNew || [...w.w].some((c) => fresh.has(c)),
    })),
    questions: draft.questions,
    grammar: draft.grammar,
    note: draft.note,
    teach,
    glosses,
    basis,
    ...(draft.story ? { story: draft.story } : {}),
    ...(draft.scenes ? { scenes: draft.scenes } : {}),
    ...(draft.pictures ? { pictures: draft.pictures } : {}),
  };
}
