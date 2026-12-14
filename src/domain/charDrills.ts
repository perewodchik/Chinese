import type { CharacterEntry, Library } from '../data/types';

/**
 * Three small drills on any pile of characters — a book's chapter, a topic,
 * a list of one's own — built from what the library knows of each one's
 * parts, so they work for a new chapter the day it is added.
 *
 * - flip: the character alone, then its reading, meaning and hint;
 * - which key: the character, and four keys to choose its own from;
 * - build it: the meaning and reading, and six parts to pick its own from.
 *
 * Every random choice goes through `rand`, so a test can pin a round down.
 */

export type Rand = () => number;

/** A seeded source of numbers in [0, 1): the same seed, the same round. */
export function seeded(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(xs: readonly T[], rand: Rand): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Keys to fall back on when a pile has too few of its own to choose from. */
const COMMON_KEYS = ['亻', '口', '氵', '扌', '木', '女', '艹', '讠', '心', '日', '土', '纟', '辶', '宀', '月', '火'];

export interface KeyRound {
  c: CharacterEntry;
  answer: string;
  options: string[];
}

/**
 * A character a round, and four keys: its own and three others, the pile's
 * own keys first so the wrong ones are the ones it could be confused with.
 * A character that is its own key (人, 女) has nothing to find and is left out.
 */
export function keyRounds(lib: Library, chars: readonly string[], rand: Rand, n = 10): KeyRound[] {
  const pile = chars.map((c) => lib.byChar.get(c)).filter((c): c is CharacterEntry => !!c);
  const keys = [...new Set(pile.map((c) => c.rad).filter((k): k is string => !!k))];
  const fit = pile.filter((c) => c.rad && c.rad !== c.c && c.parts.length > 1);
  return shuffle(fit, rand)
    .slice(0, n)
    .map((c) => {
      const answer = c.rad!;
      const wrong = shuffle(keys.filter((k) => k !== answer && !c.parts.includes(k)), rand);
      for (const k of shuffle(COMMON_KEYS, rand)) if (wrong.length < 3 && k !== answer && !wrong.includes(k) && !c.parts.includes(k)) wrong.push(k);
      return { c, answer, options: shuffle([answer, ...wrong.slice(0, 3)], rand) };
    });
}

export interface BuildRound {
  c: CharacterEntry;
  /** its own parts, each once */
  answer: string[];
  /** its parts and others, six in all, shuffled */
  options: string[];
}

/**
 * A character of two or three parts a round, to be put together from six:
 * its own parts, and others taken from the rest of the pile.
 */
export function buildRounds(lib: Library, chars: readonly string[], rand: Rand, n = 10): BuildRound[] {
  const pile = chars.map((c) => lib.byChar.get(c)).filter((c): c is CharacterEntry => !!c);
  const parts = [...new Set(pile.flatMap((c) => c.parts))];
  const fit = pile.filter((c) => {
    const own = new Set(c.parts);
    return own.size >= 2 && own.size <= 3;
  });
  return shuffle(fit, rand)
    .slice(0, n)
    .map((c) => {
      const answer = [...new Set(c.parts)];
      const wrong = shuffle(parts.filter((p) => !answer.includes(p)), rand);
      for (const k of shuffle(COMMON_KEYS, rand)) if (wrong.length < 6 && !answer.includes(k) && !wrong.includes(k)) wrong.push(k);
      return { c, answer, options: shuffle([...answer, ...wrong.slice(0, 6 - answer.length)], rand) };
    });
}

/** Whether the parts picked are exactly the character's, in any order. */
export const builtRight = (round: BuildRound, picked: readonly string[]) =>
  picked.length === round.answer.length && round.answer.every((p) => picked.includes(p));

/** The pile to flip through: what is not known yet first, each part in its own order, shuffled within. */
export function flipOrder(chars: readonly string[], known: (c: string) => boolean, rand: Rand, n = 20): string[] {
  const fresh = shuffle(chars.filter((c) => !known(c)), rand);
  const rest = shuffle(chars.filter((c) => known(c)), rand);
  return [...fresh, ...rest].slice(0, n);
}
