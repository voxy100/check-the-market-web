"use client";
import { useMemo, useRef, useState } from "react";
import { lastDays, pctChange, compactUsd, type McapPoint } from "@/lib/overview-map";
import type { Lang } from "@/lib/format";

type Range = "30d" | "90d" | "1y";
type Mode = "overview" | "breakdown";
const DAYS: Record<Range, number> = { "30d": 30, "90d": 90, "1y": 365 };
const W = 760, H = 300, PL = 10, PR = 58, PT = 14, PB = 24, VOLH = 54;
const UP = "#16d68a", DOWN = "#ff4d5e";

function ticks(lo: number, hi: number, n = 4) { return Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1)); }

/** Crypto Market Cap chart in the black chart box. Line is green when the selected range is up, red when down. */
export function McapChart({ points, lang, capNow, volNow, capChg24h }: { points: McapPoint[]; lang: Lang; capNow: number | null; volNow: number | null; capChg24h: number | null }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const [range, setRange] = useState<Range>("30d");
  const [mode, setMode] = useState<Mode>("overview");
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const data = useMemo(() => lastDays(points, DAYS[range]), [points, range]);
  const hasBreak = data.every((p) => p.btc != null && p.eth != null && p.others != null);
  const m: Mode = mode === "breakdown" && hasBreak ? "breakdown" : "overview";
  const first = data[0], last = data[data.length - 1];
  const chg = pctChange(first?.cap, last?.cap);
  const color = (chg ?? 0) >= 0 ? UP : DOWN;
  const fmtDate = (t: number, long = false) => new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", { month: "short", day: "numeric", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" }).format(t);

  const geo = useMemo(() => {
    if (data.length < 2) return null;
    const t0 = data[0].t, t1 = data[data.length - 1].t;
    const volH = m === "overview" ? VOLH : 0;
    const plotB = H - PB - volH - (volH ? 6 : 0);
    const x = (t: number) => PL + ((t - t0) / (t1 - t0 || 1)) * (W - PL - PR);
    let lo: number, hi: number;
    if (m === "overview") { lo = Math.min(...data.map((d) => d.cap)); hi = Math.max(...data.map((d) => d.cap)); const pad = (hi - lo) * 0.08 || hi * 0.02; lo -= pad; hi += pad; }
    else { lo = 0; hi = Math.max(...data.map((d) => d.cap)) * 1.04; }
    const y = (v: number) => PT + (1 - (v - lo) / (hi - lo || 1)) * (plotB - PT);
    const line = data.map((d, i) => `${i ? "L" : "M"}${x(d.t).toFixed(1)},${y(d.cap).toFixed(1)}`).join("");
    const area = `${line}L${x(t1).toFixed(1)},${plotB}L${x(t0).toFixed(1)},${plotB}Z`;
    const stack = (key: "btc" | "eth" | "others", below: (d: McapPoint) => number) => {
      const top = data.map((d, i) => `${i ? "L" : "M"}${x(d.t).toFixed(1)},${y(below(d) + (d[key] ?? 0)).toFixed(1)}`).join("");
      const bot = [...data].reverse().map((d) => `L${x(d.t).toFixed(1)},${y(below(d)).toFixed(1)}`).join("");
      return `${top}${bot}Z`;
    };
    const maxVol = Math.max(...data.map((d) => d.vol ?? 0), 1);
    const bw = Math.max(1, ((W - PL - PR) / data.length) * 0.7);
    return { x, y, line, area, lo, hi, plotB, maxVol, bw, volH, stack, t0, t1 };
  }, [data, m]);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!geo || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const t = geo.t0 + ((px - PL) / (W - PL - PR)) * (geo.t1 - geo.t0);
    let best = 0, bd = Infinity;
    data.forEach((d, i) => { const dd = Math.abs(d.t - t); if (dd < bd) { bd = dd; best = i; } });
    setHover(best);
  };
  const hp = hover != null ? data[hover] : null;

  return (
    <div className="chartbox">
      <div className="cb-head">
        <div className="cb-title">{L("Crypto Market Cap", "Kapitalisasi Pasar Kripto")}</div>
        <div className="cb-tabs">
          <div className="cb-seg" role="tablist" aria-label={L("Chart view", "Tampilan grafik")}>
            <button role="tab" aria-selected={m === "overview"} className={m === "overview" ? "on" : ""} onClick={() => setMode("overview")}>{L("Overview", "Ringkasan")}</button>
            <button role="tab" aria-selected={m === "breakdown"} className={m === "breakdown" ? "on" : ""} disabled={!hasBreak} onClick={() => setMode("breakdown")}>{L("Breakdown", "Rincian")}</button>
          </div>
          <div className="cb-seg" role="tablist" aria-label={L("Range", "Rentang")}>
            {(Object.keys(DAYS) as Range[]).map((r) => <button key={r} role="tab" aria-selected={range === r} className={range === r ? "on" : ""} onClick={() => setRange(r)}>{r}</button>)}
          </div>
        </div>
      </div>
      <div className="cb-nums">
        <div><span>{L("Market cap", "Kapitalisasi")}</span><b className="num">{compactUsd(hp?.cap ?? capNow, lang)}</b>{!hp && capChg24h != null && <i className={`num ${capChg24h >= 0 ? "up" : "down"}`}>{capChg24h >= 0 ? "▲" : "▼"} {Math.abs(capChg24h).toFixed(2)}% 24h</i>}</div>
        <div><span>{L("Volume (24h)", "Volume (24j)")}</span><b className="num">{compactUsd(hp?.vol ?? volNow, lang)}</b></div>
        {m === "breakdown" && hp && <div className="cb-bd"><span><i style={{ background: "#f7931a" }} />BTC <b className="num">{compactUsd(hp.btc, lang)}</b></span><span><i style={{ background: "#2e86ff" }} />ETH <b className="num">{compactUsd(hp.eth, lang)}</b></span><span><i style={{ background: "#7c8aa5" }} />{L("Others", "Lainnya")} <b className="num">{compactUsd(hp.others, lang)}</b></span></div>}
        <div className="cb-range num"><span>{range}</span><b className={(chg ?? 0) >= 0 ? "up" : "down"}>{chg == null ? "—" : `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`}</b></div>
      </div>
      {geo ? (
        <svg ref={svgRef} className="cb-svg" viewBox={`0 0 ${W} ${H}`} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={L(`Total crypto market cap, last ${range}, ${chg == null ? "" : chg >= 0 ? "up" : "down"}`, `Total kapitalisasi pasar kripto, ${range} terakhir`)}>
          <defs>
            <linearGradient id="cbfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.32" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient>
          </defs>
          {ticks(geo.lo, geo.hi).map((v, i) => (
            <g key={i}><line className="cb-grid" x1={PL} x2={W - PR} y1={geo.y(v)} y2={geo.y(v)} /><text className="cb-axis" x={W - PR + 6} y={geo.y(v) + 3}>{compactUsd(v, lang).replace(".00", "")}</text></g>
          ))}
          {m === "overview" ? (<>
            <path d={geo.area} fill="url(#cbfill)" />
            <path d={geo.line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${color}55)` }} />
            {data.map((d, i) => <rect key={i} x={geo.x(d.t) - geo.bw / 2} width={geo.bw} y={H - PB - ((d.vol ?? 0) / geo.maxVol) * geo.volH} height={((d.vol ?? 0) / geo.maxVol) * geo.volH} fill={color} opacity="0.35" />)}
          </>) : (<>
            <path d={geo.stack("btc", () => 0)} fill="#f7931a" opacity="0.85" />
            <path d={geo.stack("eth", (d) => d.btc ?? 0)} fill="#2e86ff" opacity="0.9" />
            <path d={geo.stack("others", (d) => (d.btc ?? 0) + (d.eth ?? 0))} fill="#7c8aa5" opacity="0.75" />
          </>)}
          {ticks(geo.t0, geo.t1, 5).map((t, i) => <text key={i} className="cb-axis" textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"} x={Math.min(W - PR, Math.max(PL, geo.x(t)))} y={H - 7}>{fmtDate(t)}</text>)}
          {hp && <g><line className="cb-cross" x1={geo.x(hp.t)} x2={geo.x(hp.t)} y1={PT} y2={H - PB} /><circle cx={geo.x(hp.t)} cy={geo.y(hp.cap)} r="4" fill={color} stroke="#05080d" strokeWidth="2" /><text className="cb-date" x={Math.min(Math.max(geo.x(hp.t), 60), W - PR - 40)} y={PT + 4} textAnchor="middle">{fmtDate(hp.t, true)}</text></g>}
        </svg>
      ) : <div className="cb-empty">{L("Not enough history to draw this range.", "Riwayat belum cukup untuk rentang ini.")}</div>}
      <div className="cb-note">{m === "breakdown" ? L("Derived: BTC / ETH / others = total market cap × the dominance % in the same CMC row.", "Turunan: BTC / ETH / lainnya = total kapitalisasi × persen dominasi pada baris CMC yang sama.") : L("Daily points. 1y is the most history this API plan allows.", "Titik harian. 1y adalah riwayat terpanjang yang diizinkan paket API ini.")}</div>
    </div>
  );
}
