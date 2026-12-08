import { isHanzi, type GeneratedText } from '../../domain/text';

/** About how long a text (or a part of one, by hanzi count) takes: ~70 characters a minute at HSK 1–2. */
export const minutesForHanzi = (hanzi: number): number => Math.max(1, Math.round(hanzi / 70));

export function minutesToRead(text: GeneratedText): number {
  return minutesForHanzi(text.lines.reduce((n, l) => n + [...l.zh].filter(isHanzi).length, 0));
}
