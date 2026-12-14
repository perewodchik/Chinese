import type { ReactNode } from 'react';
import type { ItemId } from '../domain/ids';
import type { Level } from '../domain/memory';
import { LevelCell } from './LevelPicker';
import './hanzi.css';

export interface WordRowProps {
  /** the word, or a character looked at as a word */
  word: string;
  py: string;
  gloss: string;
  /** what the row is about: the drawer it opens and the level its cell steps */
  id?: ItemId;
  /** how well it is known, 0 to 3; left out, the row has no level cell */
  level?: Level;
  /** the level cell only shows, and a tap does not step it */
  levelFixed?: boolean;
  onOpen: (shift: boolean) => void;
  /** undefined when nothing is being picked */
  picked?: boolean;
  /** the word open now in a drawer: the row under the highlighter */
  current?: boolean;
  /** at the end of the word's button, before its level: a number, a score, a tick while choosing.
   *  Never before the word, so the word and its reading start at the same place in every list. */
  lead?: ReactNode;
  /** after the meaning, in pencil: a band, a note */
  aside?: ReactNode;
  /** after the level cell: the row's own actions (add to a list, more) */
  actions?: ReactNode;
  /** under the row: its sentences */
  children?: ReactNode;
}

/**
 * One word as a row: the word in brush type, its reading in pencil and its
 * meaning beside it, how well it is known at the end, a tap on the word for
 * its drawer and a tap on the level to step it.
 *
 * The same row in a set of the library, the commonest words, a book's words,
 * a text's words, the look-up panel and a character's drawer, because a word
 * is one thing wherever it is met. A page puts the rows in a `ul.hz-words`
 * and gives them nothing of its own; what differs from page to page goes in
 * `lead`, `aside`, `actions` and the children.
 */
export function WordRow({ word, py, gloss, id, level, levelFixed, onOpen, picked, current, lead, aside, actions, children }: WordRowProps) {
  return (
    <li className="hz-word" data-picked={picked || undefined} data-current={current || undefined} data-actions={actions ? true : undefined}>
      <div className="hz-word-line">
        <button className="hz-word-main" aria-pressed={picked} onClick={(e) => onOpen(e.shiftKey)}>
          <span className="hanzi hz-word-zh" lang="zh">
            {word}
          </span>
          <span className="hz-word-text">
            <span className="hz-py">{py.split(' / ')[0]}</span>
            <span className="hz-gloss">
              {gloss}
              {aside && <small>{aside}</small>}
            </span>
          </span>
          {lead !== undefined && (
            <span className="hz-word-lead" aria-hidden>
              {lead}
            </span>
          )}
        </button>
        {level !== undefined && <LevelCell id={levelFixed ? undefined : id} level={level} />}
        {actions}
      </div>
      {children && <div className="hz-word-under">{children}</div>}
    </li>
  );
}
