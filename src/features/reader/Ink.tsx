import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  addPoint,
  inkFrame,
  packStroke,
  touches,
  unpackStroke,
  type InkRecord,
  type InkStroke,
  type InkTool,
} from "../../domain/ink";

/** What the Pencil does now: one of the inks, the eraser, or nothing (out of drawing, nothing draws). */
export type InkMode = InkTool | "eraser" | null;

/** Everything a paragraph's layer needs from the page (docs/frank-reading.md, "Drawing on the page"). */
export interface InkSetup {
  mode: InkMode;
  drawings: Record<string, InkRecord> | undefined;
  /** the first line of the part shown, in the whole chapter: paragraphs are keyed by their first line in it */
  offset: number;
  scale: number;
  font: string;
  spacing: string;
  save: (key: string, strokes: string[], frame: string) => void;
}

/**
 * One paragraph's drawing, over it. Out of drawing it lets every tap through
 * to the words; in it, the Pencil (or a mouse) draws or erases and a finger
 * still scrolls. Strokes drawn in another frame (another column width, text
 * size, typeface or spacing) are not shown: the words have moved under them.
 */
export function InkLayer({
  ink,
  line,
  helped,
}: {
  ink: InkSetup;
  line: number;
  helped?: boolean;
}) {
  const key = `${ink.offset + line}${helped ? "h" : ""}`;
  const record = ink.drawings?.[key];
  const box = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const frame = inkFrame(width, ink.scale, ink.font, ink.spacing);
  const here = record && record.frame === frame ? record.strokes : [];
  const strokes = here
    .map(unpackStroke)
    .filter((s): s is InkStroke => s !== null);

  const [live, setLive] = useState<InkStroke | null>(null);
  const liveRef = useRef<InkStroke | null>(null);
  const erased = useRef<Set<number> | null>(null);
  const [, redraw] = useState(0);

  // The Pencil on iOS also scrolls the page unless its touch is refused; a finger's is left alone.
  useEffect(() => {
    const el = box.current;
    if (!el || !ink.mode) return;
    const stylus = (e: TouchEvent) => {
      if (
        [...e.touches].some(
          (t) => (t as Touch & { touchType?: string }).touchType === "stylus",
        )
      )
        e.preventDefault();
    };
    el.addEventListener("touchstart", stylus, { passive: false });
    el.addEventListener("touchmove", stylus, { passive: false });
    return () => {
      el.removeEventListener("touchstart", stylus);
      el.removeEventListener("touchmove", stylus);
    };
  }, [ink.mode]);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const erase = (x: number, y: number) => {
    strokes.forEach((s, i) => {
      if (!erased.current!.has(i) && touches(s, x, y, 10))
        erased.current!.add(i);
    });
    redraw((n) => n + 1);
  };

  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!ink.mode || e.pointerType === "touch") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    if (ink.mode === "eraser") {
      erased.current = new Set();
      erase(x, y);
      return;
    }
    const s: InkStroke = { tool: ink.mode, points: [x, y] };
    liveRef.current = s;
    setLive({ ...s });
  };
  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (erased.current) return erase(...at(e));
    const s = liveRef.current;
    if (!s) return;
    const all = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [
      e.nativeEvent,
    ];
    for (const p of all.length ? all : [e.nativeEvent])
      addPoint(s.points, ...at(p));
    setLive({ ...s, points: [...s.points] });
  };
  const up = () => {
    if (erased.current) {
      const gone = erased.current;
      erased.current = null;
      if (gone.size)
        ink.save(
          key,
          here.filter((_, i) => !gone.has(i)),
          frame,
        );
      return;
    }
    const s = liveRef.current;
    liveRef.current = null;
    setLive(null);
    if (!s) return;
    // A tap of the Pencil leaves a dot.
    if (s.points.length === 2) s.points.push(s.points[0]! + 0.5, s.points[1]!);
    ink.save(key, [...here, packStroke(s)], frame);
  };

  const shown = strokes.filter((_, i) => !erased.current?.has(i));
  return (
    <svg
      ref={box}
      className="rd-ink no-print"
      data-drawing={ink.mode || undefined}
      aria-hidden
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {[...shown, ...(live ? [live] : [])].map((s, i) => (
        <polyline
          key={i}
          className={`rd-ink-${s.tool}`}
          points={s.points.join(" ")}
        />
      ))}
    </svg>
  );
}

const TOOLS: Array<{ mode: Exclude<InkMode, null>; label: string }> = [
  { mode: "pencil", label: "Pencil" },
  { mode: "pen", label: "Pen" },
  { mode: "marker", label: "Highlighter" },
  { mode: "eraser", label: "Eraser" },
];

/** The slim row under the bar while drawing: the tools, Undo, Clear and Done. */
export function InkTools({
  mode,
  onMode,
  canUndo,
  onUndo,
  canClear,
  onClear,
  onDone,
}: {
  mode: Exclude<InkMode, null>;
  onMode: (m: Exclude<InkMode, null>) => void;
  canUndo: boolean;
  onUndo: () => void;
  canClear: boolean;
  onClear: () => void;
  onDone: () => void;
}) {
  return (
    <div className="rd-ink-tools no-print" role="toolbar" aria-label="Drawing">
      <div className="seg sm" role="group" aria-label="Tool">
        {TOOLS.map((t) => (
          <button
            key={t.mode}
            className="rd-ink-tool"
            aria-pressed={mode === t.mode}
            aria-label={t.label}
            title={t.label}
            onClick={() => onMode(t.mode)}
          >
            <span className="rd-ink-swatch" data-tool={t.mode} aria-hidden />
          </button>
        ))}
      </div>
      <span className="spacer" />
      <button className="btn quiet sm" disabled={!canUndo} onClick={onUndo}>
        Undo
      </button>
      <button className="btn quiet sm" disabled={!canClear} onClick={onClear}>
        Clear
      </button>
      <button className="btn tonal sm" onClick={onDone}>
        Done
      </button>
    </div>
  );
}
