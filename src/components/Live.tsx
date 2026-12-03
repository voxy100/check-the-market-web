"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { LiveSnapshot } from "@/lib/overview";
import type { LiveCoin } from "@/lib/overview-map";
import { fmtAgo } from "@/lib/overview-map";
import { fmtMoney, fmtPct, type Lang } from "@/lib/format";

type Flash = "up" | "down";
interface Ctx { snap: LiveSnapshot | null; ageSec: number | null; error: boolean; flashes: Record<number, { dir: Flash; n: number }> }
const LiveCtx = createContext<Ctx>({ snap: null, ageSec: null, error: false, flashes: {} });
const logo = (id: number) => `https://s2.coinmarketcap.com/static/img/coins/64x64/${id}.png`;

/**
 * Polls /api/live/top10 every `pollSeconds` (60 s) ONLY while the tab is visible, and once when the tab becomes visible again
 * if the data is older than that. On any error the last good values stay on screen. The server shares one upstream call
 * per cache window across all visitors, so more visitors do not mean more CoinMarketCap calls.
 */
export function LiveProvider({ initial, children }: { initial: LiveSnapshot | null; children: React.ReactNode }) {
  const [snap, setSnap] = useState<LiveSnapshot | null>(initial);
  const [error, setError] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [flashes, setFlashes] = useState<Ctx["flashes"]>({});
  const prev = useRef<Map<number, number>>(new Map((initial?.coins ?? []).map((c) => [c.id, c.price])));
  const lastOk = useRef<number>(initial ? Date.parse(initial.fetchedAt) : 0);
  const inflight = useRef(false);
  const poll = Number(snap?.pollSeconds ?? 60);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const res = await fetch("/api/live/top10", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as LiveSnapshot;
      if (!Array.isArray(next.coins) || !next.coins.length) throw new Error("empty");
      const f: Ctx["flashes"] = {};
      for (const c of next.coins) {
        const was = prev.current.get(c.id);
        if (was != null && c.price !== was) f[c.id] = { dir: c.price > was ? "up" : "down", n: Date.now() };
        prev.current.set(c.id, c.price);
      }
      setFlashes(f);
      setSnap(next);
      setError(false);
      lastOk.current = Date.parse(next.fetchedAt) || Date.now();
    } catch {
      setError(true); // keep last values
    } finally { inflight.current = false; }
  }, []);

  useEffect(() => {
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const visible = () => document.visibilityState === "visible";
    const timer = setInterval(() => { if (visible()) void load(); }, poll * 1000);
    const onVis = () => { if (visible() && Date.now() - lastOk.current > poll * 1000) void load(); };
    document.addEventListener("visibilitychange", onVis);
    if (!initial || Date.now() - lastOk.current > poll * 1000) void load();
    return () => { clearInterval(tick); clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [load, poll, initial]);

  const ageSec = snap && now != null ? Math.max(0, Math.round((now - Date.parse(snap.fetchedAt)) / 1000)) : null;
  const value = useMemo(() => ({ snap, ageSec, error, flashes }), [snap, ageSec, error, flashes]);
  return <LiveCtx.Provider value={value}>{children}</LiveCtx.Provider>;
}

const useLive = () => useContext(LiveCtx);

function Chg({ v, lang }: { v: number | null; lang: Lang }) {
  if (v == null) return <span className="chip-chg muted">—</span>;
  return <span className={`chip-chg ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "▲" : "▼"} {fmtPct(Math.abs(v), lang, 2).replace(/^\+/, "")}</span>;
}

function Price({ c, lang, flash }: { c: LiveCoin; lang: Lang; flash?: { dir: Flash; n: number } }) {
  return <span key={flash ? `${c.price}-${flash.n}` : c.price} className={`px num${flash ? ` flash-${flash.dir}` : ""}`}>{fmtMoney(c.price, "USD", lang)}</span>;
}

/** "10:36 UTC" from an ISO timestamp. Used for the server-rendered label (and before the client clock starts), so it is never just the bare word "Updated". */
function utcClock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.toISOString().slice(11, 16)} UTC`;
}

/** "Updated 12s ago" label. Says what it is: a shared snapshot refreshed about once a minute, not a tick stream. */
export function LiveStamp({ lang, className = "" }: { lang: Lang; className?: string }) {
  const { ageSec, error, snap } = useLive();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  if (!snap) return <span className={`live-stamp ${className}`}><i className="live-dot off" /> {L("Prices unavailable", "Harga tidak tersedia")}</span>;
  return (
    <span className={`live-stamp ${className}`} title={L(`Shared snapshot of CoinMarketCap listings, refreshed about every ${snap.pollSeconds}s while this tab is open. Not tick-by-tick.`, `Snapshot bersama dari listing CoinMarketCap, diperbarui sekitar tiap ${snap.pollSeconds} dtk saat tab ini terbuka. Bukan tick per tick.`)}>
      <i className={`live-dot${error ? " off" : ""}`} />
      {ageSec == null ? `${L("Updated", "Diperbarui")} ${utcClock(snap.fetchedAt)}` : `${L("Updated", "Diperbarui")} ${fmtAgo(ageSec)} ${L("ago", "lalu")}`}
      {snap.via === "key" && <span className="live-slow"> · {L("slower refresh", "refresh lebih lambat")}</span>}
      {error && <span className="live-warn"> · {L("retrying, showing last values", "mencoba lagi, menampilkan nilai terakhir")}</span>}
    </span>
  );
}

/** "10:36:12 UTC" (with seconds) for the terminal status bar. */
function utcClockSec(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.toISOString().slice(11, 19)} UTC`;
}

/**
 * Thin terminal status bar above the header: live dot, the snapshot's own fetch time (hh:mm:ss UTC) and age,
 * and the polling policy as it really is (shared snapshot, ~60 s, keyless first, credit guard). Display only: no extra calls.
 */
export function StatusBar({ lang }: { lang: Lang }) {
  const { snap, ageSec, error } = useLive();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  return (
    <div className="statusbar" role="status" aria-live="off">
      <div className="wrap sb-in">
        <span className="sb-item sb-live"><i className={`live-dot${!snap || error ? " off" : ""}`} />{snap ? (error ? L("RETRYING", "MENCOBA LAGI") : "LIVE") : L("OFFLINE", "OFFLINE")}</span>
        {snap && <span className="sb-item">{L("Updated", "Diperbarui")} <b className="num">{utcClockSec(snap.fetchedAt)}</b>{ageSec != null && <span className="sb-age"> · {fmtAgo(ageSec)} {L("ago", "lalu")}</span>}</span>}
        {snap && <span className="sb-item sb-wide" title={L("One shared server snapshot per cache window; the browser polls only while this tab is visible. Keyless public API first (0 credits), key fallback behind a credit guard. See docs/CREDITS.md.", "Satu snapshot server bersama per jendela cache; browser polling hanya saat tab terlihat. API publik tanpa key lebih dulu (0 kredit), fallback key dengan pengaman kredit. Lihat docs/CREDITS.md.")}>{L("Poll", "Polling")} <b className="num">{snap.pollSeconds}s</b> · {snap.via === "key" ? L("key fallback, slower refresh", "fallback key, refresh lebih lambat") : snap.via === "fixture" ? L("fixture data", "data fixture") : L("keyless, 0 credits", "tanpa key, 0 kredit")} · {L("credit guard on", "pengaman kredit aktif")}</span>}
        <span className="sb-item sb-right">CMC API · USD / IDR</span>
      </div>
    </div>
  );
}

/** Running strip under the header. Pure CSS marquee; pauses on hover and for reduced-motion users. */
export function LiveTicker({ lang }: { lang: Lang }) {
  const { snap, flashes } = useLive();
  if (!snap) return null;
  const item = (c: LiveCoin, k: string) => (
    <Link key={k} href={`/coin/${c.id}`} className="tk-item">
      <img src={logo(c.id)} alt="" width={18} height={18} loading="lazy" />
      <b>{c.symbol}</b>
      <Price c={c} lang={lang} flash={flashes[c.id]} />
      <Chg v={c.chg24h} lang={lang} />
    </Link>
  );
  return (
    <div className="ticker" role="region" aria-label={lang === "id" ? "Harga top 10 koin" : "Top 10 coin prices"}>
      <div className="ticker-track">
        <div className="tk-set">{snap.coins.map((c) => item(c, c.symbol))}</div>
        <div className="tk-set" aria-hidden="true">{snap.coins.map((c) => item(c, `d-${c.symbol}`))}</div>
      </div>
    </div>
  );
}

export function Sparkline2({ values, up }: { values: number[]; up?: boolean }) {
  if (values.length < 2) return <svg className="mini-spark" aria-hidden />;
  const lo = Math.min(...values), hi = Math.max(...values), W = 120, H = 36;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 3 - ((v - lo) / (hi - lo || 1)) * (H - 6)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const isUp = up ?? values[values.length - 1] >= values[0];
  const c = isUp ? "var(--up)" : "var(--down)";
  return (
    <svg className="mini-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path d={`${d}L${W},${H}L0,${H}Z`} fill={c} opacity="0.12" />
      <path d={d} fill="none" stroke={c} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const MINI_IDS = [1, 1027, 1839, 5426, 52];
/** Top row: BTC, ETH, BNB, SOL, XRP. Live price and 24h chip; the sparkline is the last 30 daily closes from our archive. */
export function LiveMiniCards({ lang, spark }: { lang: Lang; spark: Record<number, number[]> }) {
  const { snap, flashes } = useLive();
  return (
    <div className="mini-row">
      {MINI_IDS.map((id) => {
        const c = snap?.coins.find((x) => x.id === id);
        return (
          <Link key={id} href={`/coin/${id}`} className="glass mini-card">
            {c ? (<>
              <div className="mini-top"><img src={logo(id)} alt="" width={22} height={22} loading="lazy" /><span className="mini-name">{c.name}</span></div>
              <div className="mini-mid"><Price c={c} lang={lang} flash={flashes[id]} /><Chg v={c.chg24h} lang={lang} /></div>
              <Sparkline2 values={spark[id] ?? []} />
              <div className="mini-foot muted">{lang === "id" ? "30 hari" : "30d"}</div>
            </>) : <div className="muted small">—</div>}
          </Link>
        );
      })}
    </div>
  );
}

export function LiveTop10({ lang }: { lang: Lang }) {
  const { snap, flashes } = useLive();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  if (!snap) return <div className="empty">{L("Live prices are temporarily unavailable.", "Harga live sementara tidak tersedia.")}</div>;
  const cap = (v: number | null) => (v == null ? "—" : fmtMoney(v, "USD", lang, { compact: true }));
  return (
    <div className="live-table-wrap">
      <table className="live-table num-table">
        <thead><tr><th>#</th><th>{L("Coin", "Koin")}</th><th className="r">{L("Price", "Harga")}</th><th className="r">1h</th><th className="r">24h</th><th className="r">7d</th><th className="r hide-sm">{L("Market cap", "Kapitalisasi")}</th><th className="r hide-sm">{L("Volume 24h", "Volume 24j")}</th></tr></thead>
        <tbody>
          {snap.coins.map((c) => (
            <tr key={c.id}>
              <td className="muted">{c.rank ?? "—"}</td>
              <td><Link href={`/coin/${c.id}`} className="lt-coin"><img src={logo(c.id)} alt="" width={24} height={24} loading="lazy" /><b>{c.name}</b><span className="muted">{c.symbol}</span></Link></td>
              <td className="r">
                <Price c={c} lang={lang} flash={flashes[c.id]} />
                {snap.idrRate && <div className="muted tiny" title={L("Derived: USD price × CMC's USD→IDR rate (market cap in IDR ÷ in USD)", "Turunan: harga USD × kurs USD→IDR CMC (kapitalisasi IDR ÷ USD)")}>≈ {fmtMoney(c.price * snap.idrRate, "IDR", lang)}</div>}
              </td>
              <td className="r"><Chg v={c.chg1h} lang={lang} /></td>
              <td className="r"><Chg v={c.chg24h} lang={lang} /></td>
              <td className="r"><Chg v={c.chg7d} lang={lang} /></td>
              <td className="r hide-sm num">{cap(c.marketCap)}</td>
              <td className="r hide-sm num">{cap(c.volume24h)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
