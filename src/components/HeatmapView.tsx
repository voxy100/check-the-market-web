"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Mover } from "@/lib/movers";
import { fmtMoney, fmtPct, type Lang } from "@/lib/format";
import { squarify } from "@/lib/treemap";
import { HEAT_CLIP, HEAT_COUNTS, HEAT_WINDOWS, breadth, changeFor, heatBackground, heatColor, selectHeatRows, tileLabel, weightedChange, type HeatCount, type HeatWindow } from "@/lib/heatmap";

const usdPrice = (v: number | null, lang: Lang) =>
  v != null && Math.abs(v) < 1 ? "$" + new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { maximumSignificantDigits: 3, maximumFractionDigits: 10 }).format(v) : fmtMoney(v, "USD", lang);

/** Treemap of the top coins: area = market cap, colour = % change. Layout is the pure squarify() function; tiles are plain absolutely positioned links. */
export function HeatmapView({ movers, lang, initial }: { movers: Mover[]; lang: Lang; initial: { w: HeatWindow; n: HeatCount; stable: boolean; nExplicit: boolean } }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const [win, setWin] = useState<HeatWindow>(initial.w);
  const [count, setCount] = useState<HeatCount>(initial.n);
  const [hideStable, setHideStable] = useState(initial.stable);
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const lastPointer = useRef<string>("mouse");
  const [width, setWidth] = useState(1000); // server render and first client render agree on this; the real width is measured right after mount

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(280, Math.floor(el.clientWidth)));
    measure();
    // phones: 50 coins by default so tiles stay readable (100 / 200 are one tap away); a link with ?n= is respected
    if (el.clientWidth < 640 && !initial.nExplicit) setCount(50);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    if (win !== "24h") p.set("w", win);
    if (count !== 100) p.set("n", String(count));
    if (hideStable) p.set("nostable", "1");
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `/heatmap?${qs}` : "/heatmap");
  }, [win, count, hideStable]);

  const narrow = width < 640;
  // taller on phones so 100 tiles get enough pixels; the tooltip and tap still work on tiles too small for a label
  const height = narrow ? Math.round(width * (count >= 200 ? 2.1 : count >= 100 ? 1.65 : 1.25)) : Math.round(Math.max(420, Math.min(640, width * 0.52)));
  const rows = useMemo(() => selectHeatRows(movers, count, hideStable), [movers, count, hideStable]);
  const tiles = useMemo(() => squarify(rows.map((r) => ({ value: r.value, data: r.m })), { x: 0, y: 0, w: width, h: height }), [rows, width, height]);
  const clip = HEAT_CLIP[win];
  const wavg = weightedChange(rows, win);
  const br = breadth(rows, win);
  const sel = tiles.find((t) => t.data.id === active) ?? null;
  const GAP = narrow ? 1 : 2;

  const tip = (() => {
    if (!sel) return null;
    const m = sel.data;
    const tw = Math.min(232, width - 8);
    const cx = sel.x + sel.w / 2;
    const left = Math.max(4, Math.min(width - tw - 4, cx - tw / 2));
    const above = sel.y + sel.h / 2 > height * 0.55;
    return { m, tw, left, top: above ? sel.y - 6 : sel.y + sel.h + 6, above };
  })();

  return (
    <div className="hm">
      <div className="hm-controls glass">
        <div className="hm-ctl">
          <span className="hm-lab">{L("Change over", "Perubahan")}</span>
          <div className="seg" role="group" aria-label={L("Timeframe", "Jangka waktu")}>
            {HEAT_WINDOWS.map((w) => <button key={w} type="button" className={win === w ? "on" : ""} aria-pressed={win === w} onClick={() => setWin(w)}>{w}</button>)}
          </div>
        </div>
        <div className="hm-ctl">
          <span className="hm-lab">{L("Top", "Teratas")}</span>
          <div className="seg" role="group" aria-label={L("Number of coins", "Jumlah koin")}>
            {HEAT_COUNTS.map((n) => <button key={n} type="button" className={count === n ? "on" : ""} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
          </div>
        </div>
        <label className="hm-ctl hm-check">
          <input type="checkbox" checked={hideStable} onChange={(e) => setHideStable(e.target.checked)} />
          <span>{L("Hide stablecoins", "Sembunyikan stablecoin")}</span>
        </label>
        <div className="hm-sum" aria-live="polite">
          <span><b className={wavg == null ? "" : wavg >= 0 ? "up" : "down"}>{fmtPct(wavg, lang, 2)}</b> <span className="muted">{L(`cap-weighted ${win}`, `rata-rata berbobot kap. ${win}`)}</span></span>
          <span><b className="up">{br.up}</b> ▲ · <b className="down">{br.down}</b> ▼ · <span className="muted">{rows.length} {L("coins", "koin")}</span></span>
        </div>
      </div>

      <div className="hm-stage glass">
        <div className="hm-box" ref={box} style={{ height }} onMouseLeave={() => { if (lastPointer.current === "mouse") setActive(null); }}>
          {tiles.map((t) => {
            const m = t.data;
            const c = changeFor(m, win);
            const col = heatColor(c, clip);
            const w = Math.max(0, t.w - GAP), h = Math.max(0, t.h - GAP);
            const lab = tileLabel(w, h, m.symbol);
            return (
              <Link
                key={m.id}
                href={`/coin/${m.slug || m.id}`}
                className={`hm-tile${active === m.id ? " is-active" : ""}`}
                data-tone={col.tone}
                data-strong={col.pct >= 45 ? "1" : "0"}
                style={{ left: t.x + GAP / 2, top: t.y + GAP / 2, width: w, height: h, background: heatBackground(col), fontSize: lab.fontSize }}
                aria-label={`${m.name} (${m.symbol}), ${win} ${fmtPct(c, lang, 2)}`}
                onPointerDown={(e) => { lastPointer.current = e.pointerType; }}
                onMouseEnter={() => { if (lastPointer.current === "mouse") setActive(m.id); }}
                onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setActive(m.id); }}
                onClick={(e) => {
                  // on touch the first tap shows the details, a second tap opens the coin page
                  if (lastPointer.current !== "mouse" && active !== m.id) { e.preventDefault(); setActive(m.id); }
                }}
              >
                {lab.symbol && <span className="hm-sym">{m.symbol}</span>}
                {lab.change && <span className="hm-chg">{c == null ? "—" : fmtPct(c, lang, Math.abs(c) >= 100 ? 0 : 1)}</span>}
              </Link>
            );
          })}
          {tip && (
            <div className="hm-tip" role="status" style={{ left: tip.left, width: tip.tw, top: tip.top, transform: tip.above ? "translateY(-100%)" : undefined }}>
              <div className="hm-tip-h"><b>{tip.m.name}</b>{tip.m.name !== tip.m.symbol && <span className="muted"> {tip.m.symbol}</span>}<span className="muted">{tip.m.rank != null ? ` · #${tip.m.rank}` : ""}</span></div>
              <div className="hm-tip-p">{usdPrice(tip.m.priceUsd, lang)}{tip.m.priceIdr != null && <span className="muted"> · {fmtMoney(tip.m.priceIdr, "IDR", lang)}</span>}</div>
              <div className="hm-tip-c">
                {HEAT_WINDOWS.map((w) => { const v = changeFor(tip.m, w); return <span key={w} className={w === win ? "cur" : ""}>{w} <b className={v == null ? "" : v >= 0 ? "up" : "down"}>{fmtPct(v, lang, 2)}</b></span>; })}
              </div>
              <div className="muted tiny">{L("Mkt cap", "Kap. pasar")} {fmtMoney(tip.m.marketCapUsd, "USD", lang, { compact: true })}</div>
              <div className="hm-tip-go tiny">{L("Open coin page", "Buka halaman koin")} →{lastPointer.current !== "mouse" ? ` (${L("tap again", "ketuk lagi")})` : ""}</div>
            </div>
          )}
          {tiles.length === 0 && <div className="empty" style={{ margin: 12 }}>{L("No coins to draw for this filter.", "Tidak ada koin untuk digambar dengan filter ini.")}</div>}
        </div>
        <div className="hm-legend" aria-label={L("Colour scale", "Skala warna")}>
          <span className="down">−{clip}%</span>
          <span className="hm-bar" aria-hidden="true" />
          <span className="up">+{clip}%</span>
          <span className="muted tiny hm-legend-note">{L(`${win} change, clipped at ±${clip}%. Tile size = market cap. Grey = about 0% or no data.`, `Perubahan ${win}, dipotong di ±${clip}%. Ukuran kotak = kap. pasar. Abu-abu = sekitar 0% atau tanpa data.`)}</span>
        </div>
      </div>
    </div>
  );
}
