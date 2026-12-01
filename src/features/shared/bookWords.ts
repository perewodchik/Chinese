import { firstSense } from '../../domain/library';
import { idValue, isCharId, isWordId, type ItemId } from '../../domain/ids';
import type { GeneratedText } from '../../domain/text';
import type { Library } from '../../data/types';

export interface BookWord {
  w: string;
  py: string;
  d: string;
  /** the chapter it first comes in, -1 for none */
  at: number;
}

/** Every word a shelf's texts list, and every word chosen to learn on it, once each. */
export function shelfWords(list: GeneratedText[], study: readonly ItemId[], lib: Library): BookWord[] {
  const out = new Map<string, BookWord>();
  list.forEach((t, at) => {
    for (const v of t.vocab) if (!out.has(v.w)) out.set(v.w, { w: v.w, py: v.py, d: v.d, at });
  });
  for (const id of study) {
    const w = idValue(id);
    if (out.has(w)) continue;
    if (isWordId(id)) {
      const e = lib.byWord.get(w);
      out.set(w, { w, py: e?.py ?? '', d: e?.d ?? '', at: list.findIndex((t) => t.lines.some((l) => l.zh.includes(w))) });
    } else if (isCharId(id)) {
      const e = lib.byChar.get(w);
      out.set(w, { w, py: e?.py[0] ?? '', d: e ? firstSense(e.def) : '', at: list.findIndex((t) => t.lines.some((l) => l.zh.includes(w))) });
    }
  }
  return [...out.values()];
}
