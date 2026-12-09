import { paragraphs } from './reading';
import { isHanzi, type GeneratedText, type HelpPiece, type TextLine } from './text';

/**
 * Reading with help, Ilya Frank's way (docs/frank-reading.md): each paragraph
 * comes twice, first with the words the reader does not know yet glossed in
 * the line, then plain. This file decides which pieces carry help; the page
 * only draws what it is given.
 *
 * The writer glosses every piece that has a meaning, known to this reader or
 * not, because what is known changes from day to day; the help a reader sees
 * is worked out here, when the chapter opens, from what they know then.
 */

/** A piece as the page draws it: with its help, or bare. */
export interface ShownPiece {
  zh: string;
  /** set when this piece carries help */
  help?: { py: string; en: string };
}

/** One sentence of a helped passage. */
export interface HelpedSentence {
  /** the line's index in the text */
  line: number;
  pieces: ShownPiece[];
}

/** A paragraph read with help: its sentences, and whether any of them carries help. */
export interface HelpedPassage {
  /** the lines of the paragraph, in order */
  lines: number[];
  sentences: HelpedSentence[];
  /** false when the reader knows every piece in it: the page then shows it once, plain */
  helped: boolean;
}

export interface HelpReader {
  /** whether the reader knows this word well enough to need no help (Known or Solid) */
  knows: (zh: string) => boolean;
  /** words put aside in this book: never helped */
  skip?: ReadonlySet<string>;
}

/** Whether a line has help data the page can use: pieces that join up to the line exactly. */
export function hasHelp(line: Pick<TextLine, 'zh' | 'help'>): boolean {
  return Boolean(line.help?.length) && line.help!.map((p) => p.zh).join('') === line.zh;
}

/** Whether a text is written to be read with help: every line with words in it has help data. */
export function isHelpText(text: Pick<GeneratedText, 'lines'>): boolean {
  const worded = text.lines.filter((l) => [...l.zh].some(isHanzi));
  return worded.length > 0 && worded.every(hasHelp);
}

const hasHan = (s: string) => [...s].some(isHanzi);

/**
 * The chapter's paragraphs, each with the help this reader gets.
 *
 * A piece is helped when it has a meaning, holds Chinese characters, is not
 * put aside, and the reader does not know it. A name is helped once, the
 * first time it comes in the chapter: after that it is only a name. A line
 * without usable help data is shown bare.
 */
export function helpedPassages(text: Pick<GeneratedText, 'lines' | 'genre'>, reader: HelpReader): HelpedPassage[] {
  const namesMet = new Set<string>();
  return paragraphs(text).map((lines) => {
    let any = false;
    const sentences = lines.map((i): HelpedSentence => {
      const line = text.lines[i]!;
      if (!hasHelp(line)) return { line: i, pieces: [{ zh: line.zh }] };
      const pieces = line.help!.map((p: HelpPiece): ShownPiece => {
        if (!p.en.trim() || !hasHan(p.zh) || reader.skip?.has(p.zh)) return { zh: p.zh };
        if (p.kind === 'name') {
          if (namesMet.has(p.zh)) return { zh: p.zh };
          namesMet.add(p.zh);
        } else if (reader.knows(p.zh)) {
          return { zh: p.zh };
        }
        any = true;
        return { zh: p.zh, help: { py: p.py, en: p.en.trim() } };
      });
      return { line: i, pieces: joinBare(pieces) };
    });
    return { lines, sentences, helped: any };
  });
}

/** Bare pieces next to each other drawn as one run, so the page has fewer nodes to lay out. */
function joinBare(pieces: ShownPiece[]): ShownPiece[] {
  const out: ShownPiece[] = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (!p.help && last && !last.help) last.zh += p.zh;
    else out.push({ ...p });
  }
  return out;
}

/** How many distinct pieces carry help in the chapter, for the head's line. */
export function helpedCount(passages: readonly HelpedPassage[]): number {
  const seen = new Set<string>();
  for (const p of passages) for (const s of p.sentences) for (const x of s.pieces) if (x.help) seen.add(x.zh);
  return seen.size;
}

/** The longest meaning a piece may have before the check calls it a definition rather than a gloss. */
export const MAX_GLOSS = 40;

/**
 * What is wrong with a line's help data, for the add command to refuse it:
 * the pieces must join up to the line, every piece of Chinese that is not a
 * function word or grammar must mean something, and a meaning is a few
 * words, not a dictionary entry. Null when it is fine or absent.
 */
export function helpProblem(line: Pick<TextLine, 'zh' | 'help' | 'lit'>): string | null {
  if (!line.help) return null;
  const joined = line.help.map((p) => p.zh).join('');
  if (joined !== line.zh) return `the help pieces make "${joined}", not the line "${line.zh}"`;
  for (const p of line.help) {
    if (p.en.length > MAX_GLOSS) return `the meaning of ${p.zh} is too long (${p.en.length} characters): "${p.en}"`;
    if (p.kind === 'name' && !p.en.trim()) return `the name ${p.zh} says nothing about who it is`;
    if ((p.kind === 'phrase' || p.kind === 'name') && !p.py.trim()) return `${p.zh} has no pinyin`;
  }
  if (line.lit !== undefined && !line.lit.trim()) return 'the word-for-word translation is empty';
  return null;
}
