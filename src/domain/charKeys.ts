import type { CharacterEntry, Library } from '../data/types';
import type { BookEntry } from './charBook';

/**
 * Characters by their key — the radical a dictionary files them under.
 *
 * A chapter of a book, a list of one's own or a topic is a pile of
 * characters; drawn by key it becomes a few families: the 亻 people, the 女
 * women, the 彳 walkers. A character that shares a part with another one in
 * the pile, beyond the key, is tied to it too: 他 and 她 share 也, 们 and 问
 * share 门. Those ties are what the map draws, and what makes forty
 * characters into a handful of things to remember.
 */

export interface KeyGroup {
  /** the key, as the character is written with it: 亻, not 人 */
  key: string;
  /** what the key means, from the library's components */
  gloss: string;
  chars: CharacterEntry[];
}

export interface KeyMap {
  /** keys two or more characters share, the biggest family first */
  groups: KeyGroup[];
  /** characters that are the only one of their key here */
  loners: CharacterEntry[];
  /** characters the library does not know, so nothing can be said of their parts */
  unknown: string[];
}

/** The pile by key. Within a key the pile's own order is kept; of two keys the same size, the one met first comes first. */
export function keyMap(lib: Library, chars: readonly string[]): KeyMap {
  const byKey = new Map<string, CharacterEntry[]>();
  const unknown: string[] = [];
  for (const ch of chars) {
    const c = lib.byChar.get(ch);
    if (!c) {
      unknown.push(ch);
      continue;
    }
    const key = c.rad ?? c.c;
    const list = byKey.get(key);
    if (list) list.push(c);
    else byKey.set(key, [c]);
  }
  const groups: KeyGroup[] = [];
  const loners: CharacterEntry[] = [];
  for (const [key, list] of byKey) {
    if (list.length > 1) groups.push({ key, gloss: keyGloss(lib, key), chars: list });
    else loners.push(list[0]);
  }
  // A stable sort keeps first-met order among equals.
  groups.sort((a, b) => b.chars.length - a.chars.length);
  return { groups, loners, unknown };
}

/** What a key means: its gloss as a component, else as a character, first sense only. */
export function keyGloss(lib: Library, key: string): string {
  const def = lib.components[key]?.def || lib.byChar.get(key)?.def || '';
  return def.split(/[;,]/)[0].trim();
}

/**
 * The other characters of the pile a character is tied to by a part that is
 * not its key: 他 → 她 (也). Each tie names the part; a character tied by two
 * parts is named once, under the first.
 */
export function partTies(lib: Library, c: CharacterEntry, pile: readonly string[]): { part: string; chars: string[] }[] {
  const key = c.rad ?? c.c;
  const out: { part: string; chars: string[] }[] = [];
  const seen = new Set<string>([c.c]);
  for (const part of c.parts) {
    if (part === key) continue;
    const tied = pile.filter((o) => !seen.has(o) && (lib.byChar.get(o)?.parts.includes(part) ?? false));
    if (!tied.length) continue;
    for (const t of tied) seen.add(t);
    out.push({ part, chars: tied });
  }
  return out;
}

/** The pile's other characters written with the same key, in the pile's order. */
export function sameKey(lib: Library, c: CharacterEntry, pile: readonly string[]): string[] {
  const key = c.rad ?? c.c;
  return pile.filter((o) => o !== c.c && (lib.byChar.get(o)?.rad ?? o) === key);
}

export interface DrawerWord {
  w: string;
  py: string;
  en: string;
  /** the book lists it under this character */
  book: boolean;
}

/**
 * One list of words for a character: the ones its book lists first, then the
 * library's common words the book does not have. A word in both is shown
 * once, as the book's, so the book and the screen agree.
 */
export function wordsOf(c: CharacterEntry, entry: BookEntry | null): DrawerWord[] {
  const out: DrawerWord[] = (entry?.words ?? []).map((w) => ({ w: w.w, py: w.py, en: w.en, book: true }));
  const have = new Set(out.map((w) => w.w));
  for (const w of c.words) {
    if (have.has(w.w)) continue;
    have.add(w.w);
    out.push({ w: w.w, py: w.p, en: w.d, book: false });
  }
  return out;
}
