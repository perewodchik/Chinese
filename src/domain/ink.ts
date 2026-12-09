/**
 * Drawing on the page with the Pencil (docs/frank-reading.md, "Drawing on
 * the page"). Each paragraph's strokes are one record in the text's study
 * records, kept in the paragraph's own coordinates together with the frame
 * they were drawn in: the column's width, the text size, the typeface and
 * the line spacing. In another frame the words have moved under them, so
 * they are not drawn.
 *
 * A stroke is packed into a short string: its tool's letter, then its points
 * in tenths of a pixel, each after the first as the step from the one before.
 */

export type InkTool = "pencil" | "pen" | "marker";
export const INK_TOOLS: InkTool[] = ["pencil", "pen", "marker"];
const LETTER: Record<InkTool, string> = { pencil: "c", pen: "p", marker: "m" };
const TOOL_OF: Record<string, InkTool> = { c: "pencil", p: "pen", m: "marker" };

export interface InkStroke {
  tool: InkTool;
  /** x, y, x, y… in CSS pixels from the paragraph's top left */
  points: number[];
}

/** One paragraph's drawing. Cleared, it keeps the record with no strokes, so a device that still has them does not bring them back. */
export interface InkRecord {
  at: number;
  /** the frame it was drawn in, from `inkFrame` */
  frame: string;
  strokes: string[];
}

/** The most strokes a paragraph keeps, and the longest a packed stroke may be. */
export const MAX_STROKES = 400;
export const MAX_STROKE_LENGTH = 20000;

/** The frame a drawing belongs to: the column's width to the pixel, and the type. */
export const inkFrame = (
  width: number,
  scale: number,
  font: string,
  spacing: string,
) => `${Math.round(width)}|${Math.round(scale * 100) / 100}|${font}|${spacing}`;

/** The type alone, for saying a drawing is at another size when the width is the same. */
export const frameType = (frame: string) => frame.split("|").slice(1).join("|");

export function packStroke(s: InkStroke): string {
  const out: number[] = [];
  let px = 0;
  let py = 0;
  for (let i = 0; i + 1 < s.points.length; i += 2) {
    const x = Math.round(s.points[i]! * 10);
    const y = Math.round(s.points[i + 1]! * 10);
    out.push(x - px, y - py);
    px = x;
    py = y;
  }
  return LETTER[s.tool] + out.join(",");
}

export function unpackStroke(packed: string): InkStroke | null {
  const tool = TOOL_OF[packed[0] ?? ""];
  if (!tool) return null;
  const nums = packed.slice(1).split(",").map(Number);
  if (
    nums.length < 2 ||
    nums.length % 2 ||
    nums.some((n) => !Number.isInteger(n))
  )
    return null;
  const points: number[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < nums.length; i += 2) {
    x += nums[i]!;
    y += nums[i + 1]!;
    points.push(x / 10, y / 10);
  }
  return { tool, points };
}

/** Points closer than this to the last one kept add nothing a reader would see. */
const MIN_STEP = 1.2;

/** A stroke's points thinned as it is drawn: a new point is kept once it is far enough from the last. */
export function addPoint(points: number[], x: number, y: number): void {
  const n = points.length;
  if (n >= 2 && Math.hypot(x - points[n - 2]!, y - points[n - 1]!) < MIN_STEP)
    return;
  points.push(x, y);
}

/** Whether a point is within `r` of the stroke: what the eraser takes. */
export function touches(
  s: InkStroke,
  x: number,
  y: number,
  r: number,
): boolean {
  for (let i = 0; i + 1 < s.points.length; i += 2)
    if (Math.hypot(s.points[i]! - x, s.points[i + 1]! - y) <= r) return true;
  return false;
}

/** Drawings as stored, checked: a paragraph's key (its first line, `h` for its helped passage), a time, a frame, and strokes that unpack. */
export function drawingsFrom(
  v: unknown,
): Record<string, InkRecord> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out: Record<string, InkRecord> = {};
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    if (!/^\d{1,4}h?$/.test(k) || !raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (
      typeof r.at !== "number" ||
      !Number.isFinite(r.at) ||
      typeof r.frame !== "string" ||
      r.frame.length > 80 ||
      !Array.isArray(r.strokes)
    )
      continue;
    const strokes = r.strokes
      .filter(
        (s): s is string =>
          typeof s === "string" &&
          s.length <= MAX_STROKE_LENGTH &&
          unpackStroke(s) !== null,
      )
      .slice(0, MAX_STROKES);
    out[k] = { at: r.at, frame: r.frame, strokes };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Two devices' drawings: each paragraph's later record. */
export function mergeDrawings(
  a?: Record<string, InkRecord>,
  b?: Record<string, InkRecord>,
): Record<string, InkRecord> | undefined {
  if (!a) return b;
  if (!b) return a;
  const out = { ...a };
  for (const [k, r] of Object.entries(b))
    if (!out[k] || r.at >= out[k]!.at) out[k] = r;
  return out;
}

/** Whether a text has any drawing on it, cleared records aside. */
export const hasDrawings = (d?: Record<string, InkRecord>) =>
  Object.values(d ?? {}).some((r) => r.strokes.length > 0);
