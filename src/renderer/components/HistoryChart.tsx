import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { HistoryEntry } from "../../shared/types";
import { ticksFor } from "../chartScale";
import { formatDate } from "./ui";

const HEIGHT = 200;
const TOP = 10;
const BOTTOM = 28;
const RIGHT = 10;
const DIGIT = 7;
/** With more imports than this the dots would touch, so only the line and the chosen one are left. */
const MOST_DOTS = 24;

/** One of your two numbers over time. Each has its own scale, because a few people are easily lost next to thousands. */
export function HistoryChart({ title, entries, valueOf, active, onActive }: {
  title: string; entries: HistoryEntry[]; valueOf: (entry: HistoryEntry) => number; active: number | null; onActive: (index: number | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const values = entries.map(valueOf);
  const times = entries.map((entry) => Date.parse(entry.date));
  const last = entries.length - 1;
  const at = active ?? last;
  const ticks = ticksFor(values);
  const left = Math.max(...ticks.map((tick) => tick.toLocaleString().length)) * DIGIT + 14;
  const bottom = HEIGHT - BOTTOM;
  const x = (index: number) => left + ((times[index] - times[0]) / (times[last] - times[0])) * (width - left - RIGHT);
  const y = (value: number) => bottom - ((value - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (bottom - TOP);
  const find = (event: PointerEvent<SVGSVGElement>) => {
    const pointer = event.clientX - event.currentTarget.getBoundingClientRect().left;
    onActive(values.reduce((best, _, i) => (Math.abs(x(i) - pointer) < Math.abs(x(best) - pointer) ? i : best), 0));
  };
  const total = values[last] - values[0];

  return <figure className="min-w-0">
    <figcaption>
      <span className="block text-sm text-soft">{title}</span>
      <span className="block text-4xl font-semibold tracking-tighter">{values[at].toLocaleString()}</span>
      <span className="block text-sm text-soft">{active === null ? `${difference(total)} since ${formatDate(entries[0].date)}` : formatDate(entries[at].date)}</span>
    </figcaption>
    <div ref={box} className="mt-4" style={{ height: HEIGHT }}>
      {width ? <svg width={width} height={HEIGHT} role="img" aria-label={`${title}: ${values[0].toLocaleString()} on ${formatDate(entries[0].date)}, ${values[last].toLocaleString()} on ${formatDate(entries[last].date)}.`}
        className="block text-xs tabular-nums" onPointerMove={find} onPointerLeave={() => onActive(null)}>
        <rect width={width} height={HEIGHT} fill="transparent" />
        {ticks.map((tick) => <g key={tick}>
          <line x1={left} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} className="stroke-line" />
          <text x={left - 10} y={y(tick)} dy="0.35em" textAnchor="end" className="fill-soft">{tick.toLocaleString()}</text>
        </g>)}
        <text x={left} y={HEIGHT - 4} className="fill-soft">{formatDate(entries[0].date)}</text>
        <text x={width - RIGHT} y={HEIGHT - 4} textAnchor="end" className="fill-soft">{formatDate(entries[last].date)}</text>
        {active === null ? null : <line x1={x(at)} x2={x(at)} y1={TOP} y2={bottom} className="stroke-soft" />}
        <g className="draw">
          <polyline points={values.map((value, i) => `${x(i)},${y(value)}`).join(" ")} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-ink" />
          {values.map((value, i) => (i === at || values.length <= MOST_DOTS
            ? <circle key={entries[i].date} cx={x(i)} cy={y(value)} r={i === at ? 6 : 4} strokeWidth={2} className="fill-ink stroke-paper" /> : null))}
        </g>
      </svg> : null}
    </div>
  </figure>;
}

const difference = (count: number) => (count ? `${Math.abs(count).toLocaleString()} ${count > 0 ? "more" : "fewer"}` : "The same");
