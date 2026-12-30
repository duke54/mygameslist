import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PricePoint } from "../../shared/types";
import { formatDate } from "../lib/dates";
import { priceAt, priceTicks } from "../lib/history";

export interface Series {
  name: string;
  /** A colour from the theme, which stays with the shop whatever else is shown. */
  color: string;
  points: PricePoint[];
}

const HEIGHT = 220;
const PAD = { top: 10, right: 12, bottom: 24, left: 8 };
/** Seconds that one press of an arrow key moves along the chart, as a part of its width. */
const KEY_STEP = 1 / 60;

/** Prices over time, drawn as steps because each price holds until the next one. The first series is Steam. */
export function PriceChart({ series, from, to, money }: { series: Series[]; from: number; to: number; money: (amount: number) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const clip = useId();

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  // A little room keeps the highest price off the edge.
  const ticks = priceTicks(1.04 * Math.max(...series.flatMap((s) => s.points.map((p) => p.price ?? 0)), series[0]?.points.reduce((max, p) => Math.max(max, p.regular ?? 0), 0) ?? 0));
  const top = ticks.at(-1)!;
  // The labels need about 7 pixels for each letter.
  const left = PAD.left + Math.max(...ticks.map((t) => money(t).length)) * 7;
  const x = (time: number) => left + ((time - from) / (to - from)) * (width - left - PAD.right);
  const y = (price: number) => PAD.top + (1 - price / top) * (HEIGHT - PAD.top - PAD.bottom);

  /** A path of steps. Times without a price leave a gap. */
  const steps = (points: PricePoint[], value: (p: PricePoint) => number | null) =>
    points
      .map((p, i) => {
        const price = value(p);
        if (price === null) return "";
        const joined = i > 0 && value(points[i - 1]!) !== null;
        return `${joined ? "L" : "M"}${x(p.at).toFixed(1)},${y(price).toFixed(1)}H${x(points[i + 1]?.at ?? to).toFixed(1)}`;
      })
      .join("");

  const dates = Array.from({ length: width < 420 ? 3 : 4 }, (_, i, all = width < 420 ? 2 : 3) => from + ((to - from) * i) / all);
  const move = (e: PointerEvent) => {
    const { left: edge } = e.currentTarget.getBoundingClientRect();
    const part = (e.clientX - edge - left) / (width - left - PAD.right);
    setAt(from + Math.min(1, Math.max(0, part)) * (to - from));
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[e.key];
    if (!step) return;
    e.preventDefault();
    setAt((now) => Math.min(to, Math.max(from, (now ?? to) + step * (to - from))));
  };
  const shown = at === null ? [] : series.map((s) => ({ ...s, point: priceAt(s.points, at) }));
  const steam = shown[0]?.point;

  return (
    <div ref={box} className="relative">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        tabIndex={0}
        aria-label={`Price from ${formatDate(from)} to ${formatDate(to)}. The table below lists every change.`}
        className="block touch-pan-y select-none rounded-control"
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        onKeyDown={key}
        onBlur={() => setAt(null)}
      >
        {width > 0 && (
          <>
            <clipPath id={clip}>
              <rect x={left} y={0} width={Math.max(0, width - left - PAD.right + 2)} height={HEIGHT} />
            </clipPath>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} opacity={t === 0 ? 1 : 0.5} />
                <text x={left - 8} y={y(t) + 4} textAnchor="end" className="fill-soft text-xs">
                  {money(t)}
                </text>
              </g>
            ))}
            {dates.map((d, i) => (i > 0 && formatDate(d) === formatDate(dates[i - 1]!) ? null : (
              <text key={i} x={x(d)} y={HEIGHT - 6} textAnchor={i === 0 ? "start" : i === dates.length - 1 ? "end" : "middle"} className="fill-soft text-xs">
                {formatDate(d)}
              </text>
            )))}
            <g clipPath={`url(#${clip})`} fill="none" strokeLinejoin="round">
              {series[0] && <path d={steps(series[0].points, (p) => p.regular)} className="stroke-soft" strokeWidth={1.5} strokeDasharray="2 4" opacity={0.8} />}
              {/* Steam is drawn last, so that it lies on top. */}
              {[...series].reverse().map((s) => (
                <path key={s.name} d={steps(s.points, (p) => p.price)} stroke={s.color} strokeWidth={2} />
              ))}
            </g>
            {at !== null && (
              <>
                <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-ink" strokeWidth={1} opacity={0.5} />
                {shown.map((s) => s.point?.price != null && <circle key={s.name} cx={x(at)} cy={y(s.point.price)} r={5} fill={s.color} className="stroke-panel" strokeWidth={2} />)}
              </>
            )}
          </>
        )}
      </svg>
      {at !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 z-10 w-max max-w-[200px] rounded-control border border-line bg-raised px-3 py-2 text-sm shadow-lg"
          style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}
        >
          <p className="text-soft">{formatDate(at)}</p>
          {shown.map((s) => (
            <p key={s.name} className="flex items-center gap-2">
              <span aria-hidden className="h-0.5 w-4 shrink-0 rounded-full" style={{ background: s.color }} />
              <strong>{s.point?.price != null ? money(s.point.price) : "No price"}</strong>
              <span className="text-soft">{s.name}</span>
            </p>
          ))}
          {steam?.regular != null && steam.price !== null && steam.regular > steam.price && <p className="text-soft">Standard price {money(steam.regular)}</p>}
        </div>
      )}
    </div>
  );
}
