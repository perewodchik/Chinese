import type { ItemId } from '../../domain/ids';
import { factsOf, type ItemFacts } from '../../domain/library';
import type { Library } from '../../data/types';

const flatten = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Characters and words found by what was typed: the character itself, its
 * pinyin with tone marks, without them or with tone numbers (hao, hǎo, hao3),
 * a word's reading run together (dongxi), or an English word.
 *
 * Ranked, not just filtered: typing "hao" should put 好 first rather than the
 * first character in the syllabus whose gloss says "how". Ties break on
 * frequency, not teaching order: someone typing "hao" wants 好 before 号.
 * Words carry no frequency; they follow the characters, lowest band first.
 */
export function searchItems(lib: Library, pool: readonly ItemId[], q: string, limit: number): ItemFacts[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const flat = flatten(query).replace(/[1-5]/g, '');
  const bare = flat.replace(/ /g, '');
  const scored: Array<{ f: ItemFacts; score: number }> = [];
  for (const id of pool) {
    const f = factsOf(lib, id);
    if (!f) continue;
    const py = flatten(f.py.toLowerCase());
    // A word's reading is written a syllable at a time — dōng xi — and typed as one: dongxi.
    const joined = f.kind === 'word' ? py.replace(/ /g, '') : py;
    let score = -1;
    if (f.glyph === query) score = 0;
    else if (py === flat || joined === bare || py.split(' / ').includes(flat)) score = 1;
    else if (py.startsWith(flat) || joined.startsWith(bare)) score = 2;
    else if (f.gloss.toLowerCase().startsWith(query)) score = 3;
    else if (py.includes(flat)) score = 4;
    else if (f.gloss.toLowerCase().includes(query)) score = 5;
    else if (/\p{Script=Han}/u.test(query) && f.glyph.includes(query)) score = 6;
    if (score >= 0) scored.push({ f, score });
  }
  const rank = (f: ItemFacts) => (f.kind === 'word' ? 10_000 + f.idx : f.freq);
  scored.sort((a, b) => a.score - b.score || rank(a.f) - rank(b.f));
  return scored.slice(0, limit).map((s) => s.f);
}
