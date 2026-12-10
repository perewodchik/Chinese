import type { Explanation } from '../domain/explainText';
import { DEFAULT_SCOPE, type Collection, type CollectionWord, type PrintScope } from '../domain/collection';
import type { ItemId } from '../domain/ids';
import type { Level, PrintedSheet, Rating, Skill } from '../domain/memory';
import { defaultSheet, type SheetChoice } from '../domain/sheet';
import { shelve, type GeneratedText, type TextPlan, type TextSet, type TextStudy } from '../domain/text';
import { emptyListPlan, type WordListPlan } from '../domain/wordlist';
import { newId } from '../platform/ids';
import { serialise } from './migrations';
import type { AppSettings, AppState } from './state';
import { dispatch, getState } from './store';

/**
 * Everything a screen can do to what an account has saved.
 *
 * A command turns an intention into an action. Ids are minted and the clock is
 * read here, so that the action itself is plain data — data that means the
 * same thing when it is replayed later on top of another device's work.
 */

const now = () => Date.now();

const findCollection = (id: string) => getState().collections.find((c) => c.id === id) ?? null;

/* ------------------------------------------------------------ collections */

export function createCollection(opts: {
  name: string;
  items?: ItemId[];
  sheet?: Partial<SheetChoice>;
  presetId?: string;
  note?: string;
  words?: CollectionWord[];
  brief?: string;
}): Collection {
  const at = now();
  const collection: Collection = {
    id: newId(),
    name: opts.name.trim() || 'Untitled',
    items: [...new Set(opts.items ?? [])],
    sheet: { ...defaultSheet(), ...opts.sheet },
    scope: { ...DEFAULT_SCOPE },
    createdAt: at,
    updatedAt: at,
    presetId: opts.presetId,
    note: opts.note || undefined,
    words: opts.words?.length ? opts.words : undefined,
    brief: opts.brief || undefined,
  };
  dispatch({ type: 'collection/create', collection });
  return collection;
}

export const renameCollection = (id: string, name: string) =>
  dispatch({ type: 'collection/update', id, patch: { name }, at: now() });

export const setSheet = (id: string, sheet: Partial<SheetChoice>) =>
  dispatch({ type: 'collection/update', id, patch: { sheet }, at: now() });

export const setScope = (id: string, scope: Partial<PrintScope>) =>
  dispatch({ type: 'collection/update', id, patch: { scope }, at: now() });

export const setWords = (id: string, words: CollectionWord[]) =>
  dispatch({ type: 'collection/update', id, patch: { words }, at: now() });

export const deleteCollection = (id: string) => dispatch({ type: 'collection/delete', id });

export function duplicateCollection(id: string): Collection | null {
  const copyId = newId();
  dispatch({ type: 'collection/duplicate', id, copyId, at: now() });
  return findCollection(copyId);
}

/** Adds items at the end, skipping any already there. Returns how many were new. */
export function addItems(id: string, items: ItemId[]): number {
  const before = findCollection(id)?.items.length ?? 0;
  dispatch({ type: 'collection/addItems', id, items, at: now() });
  return (findCollection(id)?.items.length ?? 0) - before;
}

export const removeItems = (id: string, items: ItemId[]) =>
  dispatch({ type: 'collection/removeItems', id, items, at: now() });

export const reorderItems = (id: string, items: ItemId[]) =>
  dispatch({ type: 'collection/reorder', id, items, at: now() });

/* ----------------------------------------------------------------- memory */

/** One answer to one question, folded into what was already known. */
/**
 * Something done out loud, counted on today's tally — the Speaking section's
 * tries are kept on the device, but the day they happened belongs to the
 * account, so the streak is the same everywhere.
 */
export const logSpoken = (n = 1) => dispatch({ type: 'activity/log', at: now(), add: { spoken: n } });

/** A game played to the end: its score, and the words and characters it showed. */
export const finishGame = (game: string, firstTry: number, rounds: number, items: ItemId[]) =>
  dispatch({ type: 'play/finish', game: { game, at: now(), firstTry, rounds, items: [...new Set(items)] } });

export const gradeItem = (id: ItemId, skill: Skill, rating: Rating, weight?: number) =>
  dispatch({
    type: 'recall/grade',
    results: [weight === undefined ? { id, skill, rating } : { id, skill, rating, weight }],
    at: now(),
  });

/** Several answers at once — a lesson run again for items that keep slipping, say. */
export const gradeItems = (results: Array<{ id: ItemId; skill: Skill; rating: Rating }>) =>
  dispatch({ type: 'recall/grade', results, at: now() });

/** The day's lesson, picked — or, if one is already going today, left as it is. */
export const startLesson = (ids: ItemId[]) => dispatch({ type: 'lesson/start', at: now(), ids });

/** The day's lesson, finished: every item's first real grade at once. */
export const finishLesson = (results: Array<{ id: ItemId; skill: Skill; rating: Rating }>) =>
  dispatch({ type: 'lesson/finish', at: now(), results });

/**
 * Ticking the box by hand, which is still worth having — you have just read the
 * character in a sentence and you do know it. It is recorded as an assertion
 * rather than as a result, so it comes back to be checked within a few days
 * instead of being believed forever. Unticking removes the claim and leaves
 * anything actually earned — a writing record, say — where it is.
 */
export function setLearned(ids: ItemId[], value: boolean) {
  if (ids.length) dispatch({ type: 'recall/setLearned', ids, value, at: now() });
}

/** Setting how well something is known, 0 to 3, by hand — from a drawer. The next answer about it takes over. */
export function setLevel(ids: ItemId[], level: Level) {
  if (ids.length) dispatch({ type: 'recall/setLevel', ids, level, at: now() });
}

export const toggleLearned = (id: ItemId) => setLearned([id], !getState().learned.has(id));

/* ------------------------------------------------------------ paper tests */

/**
 * Remembers that a recall sheet went to the printer.
 *
 * Without this the app would print a test and then have no idea it had done
 * so — and an unmarked test teaches nothing. The sheet sits in Review asking
 * to be marked until it is, or until it is thrown away.
 */
export function recordSheet(name: string, items: ItemId[]): PrintedSheet {
  const sheet: PrintedSheet = { id: newId(), name, items: [...items], printedAt: now(), gradedAt: null };
  dispatch({ type: 'sheet/record', sheet });
  return sheet;
}

/** Marking a printed sheet: one grade per line, all in one change. */
export const gradeSheet = (id: string, results: Array<{ id: ItemId; rating: Rating }>) =>
  dispatch({ type: 'sheet/grade', id, results, at: now() });

export const discardSheet = (id: string) => dispatch({ type: 'sheet/discard', id });

/* ------------------------------------------------------------------ texts */

export type NewText = Omit<GeneratedText, 'id' | 'createdAt' | 'read'>;

/**
 * A whole session's worth of texts at once, into a set made for them if it
 * does not exist yet. One change, so no screen ever shows half an import.
 */
export function addTexts(
  list: NewText[],
  target: { setId: string | null; name: string },
): { set: TextSet; texts: GeneratedText[] } {
  const at = now();
  const existing = target.setId ? getState().sets.find((s) => s.id === target.setId) : undefined;
  const set: TextSet = existing ?? {
    id: newId(),
    name: target.name.trim() || 'Writing session',
    createdAt: at,
  };
  const texts: GeneratedText[] = list.map((t, i) => ({
    ...t,
    setId: set.id,
    id: newId(),
    // A millisecond apart, so "newest first" keeps the order they were
    // written in rather than reversing it.
    createdAt: at + i,
    read: false,
  }));
  dispatch({ type: 'text/add', texts, newSet: existing ? null : set });
  return { set, texts };
}

export const deleteText = (id: string) => dispatch({ type: 'text/delete', id });

export const setTextRead = (id: string, read: boolean, paras?: number[]) => dispatch({ type: 'text/setRead', id, read, ...(paras ? { paras } : {}) });

/**
 * Another time through the same passage.
 *
 * Kept apart from `setTextRead`, which is a checkbox you can untick. This is an
 * event: it happened, and the count only goes up.
 */
export const markRead = (id: string) => dispatch({ type: 'text/markRead', id, at: now() });

/** Something done with a text: heard to the end, translation opened, a character written, a question answered. */
export const studyText = (id: string, study: TextStudy) => dispatch({ type: 'text/study', id, study });

/** A pasted text explained: its lines' English and the rest, laid over it (T4). */
export const explainText = (id: string, patch: Explanation) => dispatch({ type: 'text/explain', id, patch, at: now() });

/** A text's lines and title, changed by hand (T7). */
export const editText = (id: string, patch: Pick<GeneratedText, 'lines' | 'title' | 'titleZh'>) => dispatch({ type: 'text/edit', id, patch, at: now() });

/** Items chosen to learn from a shelf's texts, or taken off its list. */
export const setShelfStudy = (setId: string, items: ItemId[], add: boolean) =>
  dispatch({ type: 'set/study', id: setId, items, add });

/** Words put aside in a book (names and the like, nothing to learn), or taken back. */
export const setShelfSkip = (setId: string, words: string[], skip: boolean) => dispatch({ type: 'set/skip', id: setId, words, skip });

/**
 * A story with choices read through to one of its endings: the ending is
 * kept, and the passage counts as read once more — every way through is a
 * reading of it.
 */
export function reachEnding(id: string, node: string) {
  dispatch({ type: 'text/ending', id, node });
  markRead(id);
}

export const renameSet = (id: string, name: string) => dispatch({ type: 'set/rename', id, name });

/** Puts a book on a shelf of Read; null takes it back to where its kind puts it. */
export const shelveBook = (id: string, shelf: string | null) => dispatch({ type: 'set/shelf', id, shelf });

/** The shelf was published to the shared catalogue as that book, at that version. */
export const markPublished = (id: string, catalog: { id: string; version: number }) => dispatch({ type: 'set/catalog', id, catalog });

/**
 * A book of the shared catalogue taken onto the shelf: a new book of its
 * own, its texts copied in reading order with nothing read yet, and the
 * catalogue book it came from, so the library does not offer it again.
 */
export function addCatalogBook(book: { id: string; version: number; title: string; textList: Array<Record<string, unknown>> }): TextSet {
  const at = now();
  const set: TextSet = { id: newId(), name: book.title.trim() || 'From the library', createdAt: at, catalog: { id: book.id, version: book.version } };
  const texts = book.textList.map((t, i): GeneratedText => {
    const { id: _id, setId: _setId, read: _read, reads: _reads, lastReadAt: _last, study: _study, endings: _endings, ...text } = t;
    // The server held it to the catalogue's schema; the workspace's own
    // loading checks it again as it would any text (store/migrations.ts).
    return { ...(text as unknown as Omit<GeneratedText, 'id' | 'createdAt' | 'read'>), id: newId(), setId: set.id, createdAt: at + i, read: false };
  });
  dispatch({ type: 'text/add', texts, newSet: set });
  return set;
}

/** Removes a set and everything in it — the texts have nowhere else to live. */
export const deleteSet = (id: string) => dispatch({ type: 'set/delete', id });

/**
 * Gathers texts — loose ones, or whole sets — into one set.
 *
 * Into an existing set by id, or a new one by name. The texts keep the order
 * they were read in: the target's own first, then the rest in the order
 * given. Any set this empties is removed, which is what merging two sets
 * means.
 */
export function collectTexts(
  textIds: string[],
  target: { setId: string } | { name: string },
): TextSet | null {
  const state = getState();
  const ids = [...new Set(textIds)].filter((id) => state.texts.some((t) => t.id === id));
  if (!ids.length) return null;
  const existing = 'setId' in target ? state.sets.find((s) => s.id === target.setId) : undefined;
  if ('setId' in target && !existing) return null;
  const base: TextSet = existing ?? {
    id: newId(),
    name: ('name' in target && target.name.trim()) || 'Collection',
    createdAt: now(),
  };
  const mine = existing ? (shelve(state.texts, state.sets).bySet.get(existing.id) ?? []).map((t) => t.id) : [];
  const moving = new Set(ids);
  const order = [...mine.filter((id) => !moving.has(id)), ...ids];
  const set: TextSet = { ...base, order };
  dispatch({ type: 'texts/collect', textIds: ids, set });
  return set;
}

export const reorderSet = (id: string, order: string[]) => dispatch({ type: 'set/reorder', id, order });

/* ------------------------------------------------------------ the session */

export const startPlan = (plan: TextPlan) => dispatch({ type: 'plan/start', plan });

export function patchPlan(patch: Partial<TextPlan>) {
  const plan = getState().plan;
  if (plan) dispatch({ type: 'plan/patch', planId: plan.id, patch });
}

export function discardPlan() {
  const plan = getState().plan;
  if (plan) dispatch({ type: 'plan/discard', planId: plan.id });
}

/* ---------------------------------------------------------- the word list */

/** A new word list to write with Claude, replacing any left half-done. */
export function startListPlan(): WordListPlan {
  const plan = emptyListPlan(newId(), now());
  dispatch({ type: 'listPlan/start', plan });
  return plan;
}

export function patchListPlan(patch: Partial<WordListPlan>) {
  const plan = getState().listPlan;
  if (plan) dispatch({ type: 'listPlan/patch', planId: plan.id, patch });
}

export function discardListPlan() {
  const plan = getState().listPlan;
  if (plan) dispatch({ type: 'listPlan/discard', planId: plan.id });
}

/* --------------------------------------------------------------- settings */

export const setSettings = (patch: Partial<AppSettings>) => dispatch({ type: 'settings/patch', patch });

/* -------------------------------------------------------------- workspace */

/** Everything the account has saved, gone — from every device, as each next checks in. */
export const resetWorkspace = () => dispatch({ type: 'workspace/reset' });

/** Work from elsewhere becomes the whole of the account's workspace. For an account with nothing yet. */
export const replaceWorkspace = (incoming: AppState) =>
  dispatch({ type: 'workspace/replace', document: serialise(incoming) });

/** Work from elsewhere added to what the account already has, keeping both. */
export const mergeIntoWorkspace = (incoming: AppState) =>
  dispatch({ type: 'workspace/merge', document: serialise(incoming) });
