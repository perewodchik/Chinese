import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { LEVEL_NAME, type Level } from '../domain/memory';
import { Icon } from './Icon';
import './hanzi.css';

export interface HanziTileProps {
  /** the character, or a word, written in the square */
  text: string;
  py: string;
  /** its sense; only the first, up to a comma or a semicolon, is shown */
  gloss: string;
  /** how well it is known, 0 to 3: the square filled a deeper green each step */
  level?: Level;
  /** undefined when nothing is being picked */
  picked?: boolean;
  onOpen?: (shift: boolean) => void;
  /** drawn in the square in place of the text: a radical's outline */
  art?: ReactNode;
  /** a word rather than a character: marked 词 when it is one character long */
  word?: boolean;
  /** the number in the corner: the place in a list of yours */
  index?: number | string;
  /** already in another list of yours; `title` says which */
  claimed?: boolean;
  onRemove?: () => void;
  /** what the i key does: open it, even while a tap is picking it */
  onInfo?: () => void;
  /** turns the square into a handle for rearranging a list */
  onDragStart?: (e: ReactPointerEvent) => void;
  onDragMove?: (e: ReactPointerEvent) => void;
  onDragEnd?: () => void;
  dragging?: boolean;
  style?: CSSProperties;
  title?: string;
}

/** The first sense of a dictionary line: "good; well, fine" → "good". */
export const firstSense = (gloss: string) => gloss.split(/[;,]/)[0]!.trim();

/**
 * One character — or a word, or a radical — as a square of the exercise book:
 * the 田 guide, the character in brush type, its reading and its first sense
 * under it, and how well it is known as the square's green.
 *
 * The same square in a set of the library, in a list of yours, on a book's
 * page of characters, among the radicals and in the search that fills a list,
 * because they are one thing seen in several places. A page lays them out
 * with `.hz-tiles` and gives them nothing of its own.
 */
export function HanziTile({
  text,
  py,
  gloss,
  level,
  picked,
  onOpen,
  art,
  word,
  index,
  claimed,
  onRemove,
  onInfo,
  onDragStart,
  onDragMove,
  onDragEnd,
  dragging,
  style,
  title,
}: HanziTileProps) {
  const length = [...text].length;
  // A word drawn in the room of one character: two still fit nearly whole, past that each gets smaller.
  const scale = length <= 1 ? 1 : Math.min(0.9, 1.7 / length);
  const sense = firstSense(gloss);
  // A character read several ways is shown by its first reading, as in the dictionary: 好 hǎo.
  py = py.split(' / ')[0]!;
  const known = level === undefined ? '' : `, ${LEVEL_NAME[level].toLowerCase()}`;
  return (
    <div
      className="hz-tile"
      role="button"
      tabIndex={0}
      data-level={level}
      data-dragging={dragging || undefined}
      aria-pressed={picked}
      aria-label={`${text}, ${py}, ${sense}${known}`}
      title={title}
      style={style}
      onClick={(e) => onOpen?.(e.shiftKey)}
      onPointerDown={onDragStart}
      onPointerMove={onDragMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragEnd}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.(e.shiftKey);
        }
        if (e.key === 'i') onInfo?.();
        if ((e.key === 'Delete' || e.key === 'Backspace') && onRemove) onRemove();
      }}
    >
      <span className="hz-sq hanzi" lang="zh" aria-hidden style={scale === 1 ? undefined : ({ '--hz-scale': scale } as CSSProperties)}>
        {art ?? text}
        {index !== undefined && <span className="hz-idx">{index}</span>}
        {((word && length === 1) || claimed) && (
          <span className="hz-marks">
            {word && length === 1 && <span className="hz-kind hanzi" title="A word">词</span>}
            {claimed && <span className="hz-claimed" />}
          </span>
        )}
      </span>
      <span className="hz-py" aria-hidden>
        {py}
      </span>
      <span className="hz-gloss" aria-hidden>
        {sense}
      </span>
      {onRemove && (
        <button
          className="hz-remove"
          title="Take it out of this list"
          aria-label={`Take ${text} out`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <Icon name="close" size={14} />
        </button>
      )}
    </div>
  );
}
