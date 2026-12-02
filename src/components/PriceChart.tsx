"use client";
import { useMemo, useRef, useState } from "react";

type P = [string, number, "p" | "w"];
interface Ev { date: string; title: string; type: string }

const RANGES = [
  { k: "1Y", days: 365 }, { k: "3Y", days: 365 * 3 }, { k: "5Y", days: 365 * 5 }, { k: "ALL", days: Infinity },
] as const;

export function PriceChart({ points, events, lang }: { points: P[]; events: Ev[]; lang: "en" | "id" }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["k"]>(points.length > 400 ? "ALL" : "1Y");
  const [log, setLog] = useState(points.length > 400);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const W = 1000, H = 340, PL = 8, PR = 64, PT = 16, PB = 34;

  const view = useMemo(() => {
    const r = RANGES.find((x) => x.k === range)!;
    if (!points.length) return [] as P[];
    const last = Date.parse(points[points.length - 1][0]);
    return points.filter((p) => Date.parse(p[0]) >= last - r.days * 86400000);
  }, [points, range]);

  const geo = useMemo(() => {
    if (view.length < 2) return null;
    const t0 = Date.parse(view[0][0]), t1 = Date.parse(view[view.length - 1][0]);
    const vals = view.map((p) => p[1]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const f = (v: number) => (log ? Math.log10(v) : v);
    let flo = f(lo), fhi = f(hi);
    const pad = (fhi - flo) * 0.06 || 1; flo -= pad; fhi += pad;
    const x = (t: number) => PL + ((t - t0) / (t1 - t0 || 1)) * (W - PL - PR);
    const y = (v: number) => PT + (1 - (f(v) - flo) / (fhi - flo)) * (H - PT - PB);
    const d = view.map((p, i) => `${i ? "L" : "M"}${x(Date.parse(p[0])).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
    const area = `${d}L${x(t1).toFixed(1)},${H - PB}L${x(t0).toFixed(1)},${H - PB}Z`;
    // y ticks
    const ticks: number[] = [];
    if (log) {
      const mults = fhi - flo > 3 ? [1] : fhi - flo > 1.2 ? [1, 3] : [1, 2, 5];
      for (let e = Math.floor(flo); e <= Math.ceil(fhi); e++) for (const m of mults) { const v = m * 10 ** e; if (f(v) >= flo && f(v) <= fhi) ticks.push(v); }
      if (ticks.length < 3) { const step = (hi - lo) / 3; for (let i = 0; i <= 3; i++) ticks.push(lo + step * i); }
    }
    else { const step = (hi - lo) / 4; for (let i = 0; i <= 4; i++) ticks.push(lo + step * i); }
    const yearTicks: { x: number; label: string }[] = [];
    const y0 = new Date(t0).getUTCFullYear(), y1 = new Date(t1).getUTCFullYear();
    const every = y1 - y0 > 8 ? 2 : 1;
    for (let yy = y0 + 1; yy <= y1; yy += every) yearTicks.push({ x: x(Date.UTC(yy, 0, 1)), label: String(yy) });
    if (y1 === y0 || yearTicks.length < 2) {
      for (let m = 0; m < 14; m += 3) { const t = Date.UTC(y0, new Date(t0).getUTCMonth() + m, 1); if (t > t0 && t < t1) yearTicks.push({ x: x(t), label: new Date(t).toISOString().slice(0, 7) }); }
    }
    const proStart = view.find((p) => p[2] === "p");
    return { x, y, d, area, ticks: ticks.length > 9 ? ticks.filter((_, i) => i % Math.ceil(ticks.length / 9) === 0) : ticks, yearTicks, t0, t1, proX: proStart ? x(Date.parse(proStart[0])) : null };
  }, [view, log]);

  const evs = useMemo(() => (geo ? events.filter((e) => { const t = Date.parse(e.date); return t >= geo.t0 && t <= geo.t1; }) : []), [events, geo]);
  const up = view.length > 1 && view[view.length - 1][1] >= view[0][1];
  const color = up ? "var(--up)" : "var(--down)";
  const fmt = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 10 ? `$${Math.round(v).toLocaleString("en-US")}` : v >= 1 ? `$${v.toFixed(2)}` : `$${Number(v.toPrecision(3))}`);
  const hp = hover != null ? view[hover] : null;
  const change = view.length > 1 ? (view[view.length - 1][1] / view[0][1] - 1) * 100 : null;

  const onMove = (e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>) => {
    if (!geo || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const px = ((clientX - rect.left) / rect.width) * W;
    const t = geo.t0 + ((px - PL) / (W - PL - PR)) * (geo.t1 - geo.t0);
    let best = 0, bd = Infinity;
    for (let i = 0; i < view.length; i++) { const dd = Math.abs(Date.parse(view[i][0]) - t); if (dd < bd) { bd = dd; best = i; } }
    setHover(best);
  };

  if (!geo) return <div className="empty">{lang === "id" ? "Data harga belum cukup untuk grafik." : "Not enough price data to draw a chart."}</div>;
  return (
    <div className="chart">
      <div className="chart-bar">
        <div className="seg">{RANGES.map((r) => <button key={r.k} className={range === r.k ? "on" : ""} onClick={() => setRange(r.k)} disabled={r.days !== Infinity && points.length < 30}>{r.k}</button>)}</div>
        <div className="seg"><button className={!log ? "on" : ""} onClick={() => setLog(false)}>Linear</button><button className={log ? "on" : ""} onClick={() => setLog(true)}>Log</button></div>
        {change != null && <span className={`chg ${change >= 0 ? "up" : "down"}`}>{range}: {change > 1000 ? `×${Math.round(change / 100 + 1).toLocaleString("en-US")}` : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}</span>}
      </div>
      <div className="chart-readout">
        {hp ? <><b>{fmt(hp[1])}</b> <span className="muted">{hp[0]} · {hp[2] === "p" ? "Pro API" : lang === "id" ? "arsip situs CMC" : "CMC site archive"}</span></> : <span className="muted">{lang === "id" ? "Arahkan kursor ke grafik. Penanda = event terverifikasi." : "Hover the chart. Markers = verified events."}</span>}
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="chart-svg" onMouseMove={onMove} onTouchMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="Price chart">
        <defs>
          <linearGradient id="fillg" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.28" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient>
        </defs>
        {geo.proX != null && <rect x={geo.proX} y={PT} width={W - PR - geo.proX} height={H - PT - PB} className="pro-band" />}
        {geo.ticks.map((v, i) => <g key={i}><line x1={PL} x2={W - PR} y1={geo.y(v)} y2={geo.y(v)} className="grid" /><text x={W - PR + 6} y={geo.y(v) + 4} className="axis">{fmt(v)}</text></g>)}
        {geo.yearTicks.map((t, i) => <text key={i} x={t.x} y={H - 12} className="axis" textAnchor="middle">{t.label}</text>)}
        <path d={geo.area} fill="url(#fillg)" />
        <path d={geo.d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {evs.map((e, i) => { const x = geo.x(Date.parse(e.date)); return (
          <g key={i} className={`ev ev-${e.type}`}><line x1={x} x2={x} y1={PT} y2={H - PB} /><circle cx={x} cy={H - PB} r="5"><title>{`${e.date} · ${e.title}`}</title></circle></g>
        ); })}
        {hp && <g><line x1={geo.x(Date.parse(hp[0]))} x2={geo.x(Date.parse(hp[0]))} y1={PT} y2={H - PB} className="cross" /><circle cx={geo.x(Date.parse(hp[0]))} cy={geo.y(hp[1])} r="4.5" fill={color} stroke="var(--bg)" strokeWidth="2" /></g>}
        {geo.proX != null && <text x={Math.min(geo.proX + 6, W - PR - 120)} y={PT + 14} className="band-label">Pro API window</text>}
      </svg>
      <div className="legend">
        <span><i className="lg lg-halving" /> {lang === "id" ? "Halving" : "Halving"}</span>
        <span><i className="lg lg-upgrade" /> {lang === "id" ? "Upgrade/fork" : "Upgrade/fork"}</span>
        <span><i className="lg lg-listing" /> {lang === "id" ? "Listing/peluncuran" : "Listing/launch"}</span>
        <span><i className="lg lg-pro" /> {lang === "id" ? "Data Pro API (12 bln)" : "Pro API data (12 mo)"}</span>
      </div>
    </div>
  );
}
