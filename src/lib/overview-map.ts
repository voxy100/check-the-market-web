// Pure mapping for the Market Overview section. No fetching here: every function takes the `data` of a
// CoinMarketCap response and returns a small typed object, or null when the data is missing. Nothing is invented.
import { pickQuote } from "./market";

const num = (v: any): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/* ---------- live top-10 ---------- */
export interface LiveCoin { id: number; name: string; symbol: string; rank: number | null; price: number; chg1h: number | null; chg24h: number | null; chg7d: number | null; marketCap: number | null; volume24h: number | null }
export function parseTop10(rows: any, limit = 10): LiveCoin[] {
  const out: LiveCoin[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r.id !== "number") continue;
    const q = pickQuote(r, "USD");
    const price = num(q?.price);
    if (price == null) continue;
    out.push({
      id: r.id, name: String(r.name ?? ""), symbol: String(r.symbol ?? ""), rank: num(r.cmc_rank), price,
      chg1h: num(q?.percent_change_1h), chg24h: num(q?.percent_change_24h), chg7d: num(q?.percent_change_7d),
      marketCap: num(q?.market_cap), volume24h: num(q?.volume_24h),
    });
  }
  out.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  return out.slice(0, limit);
}

/* ---------- altcoin season / CMC20 ---------- */
export interface AltSeason { index: number; marketCap: number | null; snapshot: string | null; yearlyHigh: number | null; yearlyHighDate: string | null; yearlyLow: number | null; yearlyLowDate: string | null }
export function parseAltSeason(d: any): AltSeason | null {
  const index = num(d?.altcoin_index);
  if (index == null || index < 0 || index > 100) return null;
  return { index, marketCap: num(d.altcoin_marketcap), snapshot: d.snapshot_time ?? null, yearlyHigh: num(d.yearly_high), yearlyHighDate: d.yearly_high_date ?? null, yearlyLow: num(d.yearly_low), yearlyLowDate: d.yearly_low_date ?? null };
}
export function altSeasonLabel(index: number): "bitcoin" | "neutral" | "altcoin" { return index >= 75 ? "altcoin" : index <= 25 ? "bitcoin" : "neutral"; }

export interface Cmc20 { value: number; chg24h: number | null; updated: string | null; constituents: { symbol: string; name: string; weight: number }[] }
export function parseCmc20(d: any): Cmc20 | null {
  const value = num(d?.value);
  if (value == null) return null;
  const cs = (Array.isArray(d.constituents) ? d.constituents : []).map((c: any) => ({ symbol: String(c.symbol ?? ""), name: String(c.name ?? ""), weight: num(c.weight) ?? 0 })).filter((c: any) => c.symbol);
  return { value, chg24h: num(d.value_24h_percentage_change), updated: d.last_update ?? null, constituents: cs };
}
/** cmc20-historical returns newest first; we return oldest first. */
export function parseCmc20Hist(rows: any): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const v = num(r?.value), t = Date.parse(r?.update_time ?? r?.timestamp ?? "");
    if (v != null && Number.isFinite(t)) out.push({ t, v });
  }
  return out.sort((a, b) => a.t - b.t);
}
export function parseAltHist(d: any): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  for (const p of Array.isArray(d?.points) ? d.points : []) {
    const v = num(p?.altcoin_index), t = Date.parse(p?.timestamp ?? "");
    if (v != null && Number.isFinite(t)) out.push({ t, v });
  }
  return out.sort((a, b) => a.t - b.t);
}

/* ---------- market cap chart (global-metrics historical) ---------- */
export interface McapPoint { t: number; cap: number; vol: number | null; btc: number | null; eth: number | null; others: number | null }
/** BTC/ETH/others market cap is DERIVED: total_market_cap × dominance %. Dominance comes from the same response row. */
export function parseMcapSeries(data: any): McapPoint[] {
  const out: McapPoint[] = [];
  for (const row of Array.isArray(data?.quotes) ? data.quotes : []) {
    const q = pickQuote(row, "USD");
    const cap = num(q?.total_market_cap), t = Date.parse(row?.timestamp ?? q?.timestamp ?? "");
    if (cap == null || !Number.isFinite(t)) continue;
    const bd = num(row.btc_dominance), ed = num(row.eth_dominance);
    out.push({
      t, cap, vol: num(q?.total_volume_24h),
      btc: bd != null ? (cap * bd) / 100 : null,
      eth: ed != null ? (cap * ed) / 100 : null,
      others: bd != null && ed != null ? (cap * Math.max(0, 100 - bd - ed)) / 100 : null,
    });
  }
  return out.sort((a, b) => a.t - b.t);
}
export function lastDays<T extends { t: number }>(points: T[], days: number): T[] {
  if (!points.length) return [];
  const end = points[points.length - 1].t;
  return points.filter((p) => p.t >= end - days * 86400000);
}
export function pctChange(first: number | null | undefined, last: number | null | undefined): number | null {
  return first != null && last != null && first !== 0 ? (last / first - 1) * 100 : null;
}

/* ---------- dominance ---------- */
export function dominanceSplit(btc: number | null, eth: number | null): { btc: number; eth: number; others: number } | null {
  if (btc == null || eth == null || btc < 0 || eth < 0 || btc + eth > 100.0001) return null;
  return { btc, eth, others: Math.max(0, 100 - btc - eth) };
}

/* ---------- open interest (derived from per-exchange pairs) ---------- */
export interface OpenInterest { perpetual: { usd: number; pairs: number }; futures: { usd: number; pairs: number }; skipped: number; totalPairs: number }
/**
 * Sums quote open_interest (USD) over the pairs CMC lists for ONE coin, keeping only "clean" pairs: no outlier flag and
 * no data-quality exclusions. Pairs with missing/negative OI are skipped and counted. This is a coin-level partial sum
 * (not CMC's all-coins total), and the UI says so.
 */
export function parseOpenInterest(data: any): OpenInterest | null {
  const pairs: any[] = Array.isArray(data?.market_pairs) ? data.market_pairs : null as any;
  if (!pairs) return null;
  const acc = { perpetual: { usd: 0, pairs: 0 }, futures: { usd: 0, pairs: 0 } };
  let skipped = 0;
  for (const p of pairs) {
    const cat = p?.category === "futures" ? "futures" : p?.category === "perpetual" ? "perpetual" : null;
    const oi = num(p?.quotes?.[0]?.open_interest);
    const clean = !p?.outlier_detected && !(Array.isArray(p?.exclusions) && p.exclusions.length);
    if (!cat || oi == null || oi < 0 || !clean) { skipped++; continue; }
    acc[cat].usd += oi; acc[cat].pairs++;
  }
  return { ...acc, skipped, totalPairs: pairs.length };
}
export function sumOpenInterest(list: (OpenInterest | null)[]): OpenInterest | null {
  const ok = list.filter(Boolean) as OpenInterest[];
  if (!ok.length) return null;
  const z = { perpetual: { usd: 0, pairs: 0 }, futures: { usd: 0, pairs: 0 }, skipped: 0, totalPairs: 0 };
  for (const o of ok) {
    z.perpetual.usd += o.perpetual.usd; z.perpetual.pairs += o.perpetual.pairs;
    z.futures.usd += o.futures.usd; z.futures.pairs += o.futures.pairs;
    z.skipped += o.skipped; z.totalPairs += o.totalPairs;
  }
  return z;
}

/* ---------- ETF net flow (CMC website data-api) ---------- */
export interface EtfDay { t: number; total: number; btc: number; eth: number }
export interface EtfFlow { days: EtfDay[]; latest: EtfDay; sum: number }
export function parseEtf(data: any): EtfFlow | null {
  const days: EtfDay[] = [];
  for (const p of Array.isArray(data?.points) ? data.points : []) {
    const t = num(p?.timestamp), total = num(p?.value);
    if (t == null || total == null) continue;
    days.push({ t, total, btc: num(p.btcValue) ?? 0, eth: num(p.ethValue) ?? 0 });
  }
  days.sort((a, b) => a.t - b.t);
  if (!days.length) return null;
  return { days, latest: days[days.length - 1], sum: days.reduce((s, d) => s + d.total, 0) };
}

/* ---------- Volmex implied volatility (CMC website data-api) ---------- */
export interface Volmex { btc: number; eth: number; btcChg: number | null; ethChg: number | null; windowDays: number; points: { t: number; btc: number; eth: number }[] }
/** Change % is computed by us over the returned window (first to last point); we do not reuse CMC's `chg`, whose window is not documented. */
export function parseVolmex(data: any, maxPoints = 90): Volmex | null {
  const raw: { t: number; btc: number; eth: number }[] = [];
  for (const p of Array.isArray(data?.points) ? data.points : []) {
    const t = num(p?.timestamp), btc = num(p?.bitcoin), eth = num(p?.ethereum);
    if (t == null || btc == null || eth == null) continue;
    raw.push({ t: t * 1000, btc, eth });
  }
  raw.sort((a, b) => a.t - b.t);
  const ob = num(data?.overview?.bitcoin?.value), oe = num(data?.overview?.ethereum?.value);
  const last = raw[raw.length - 1];
  const btc = ob ?? last?.btc ?? null, eth = oe ?? last?.eth ?? null;
  if (btc == null || eth == null) return null;
  const step = Math.max(1, Math.ceil(raw.length / maxPoints));
  const points = raw.filter((_, i) => i % step === 0 || i === raw.length - 1);
  const windowDays = raw.length > 1 ? Math.round((last.t - raw[0].t) / 86400000) : 0;
  return { btc, eth, btcChg: raw.length > 1 ? pctChange(raw[0].btc, btc) : null, ethChg: raw.length > 1 ? pctChange(raw[0].eth, eth) : null, windowDays, points };
}

/* ---------- gauge + misc ---------- */
/** Fear & Greed 0..100 mapped to a needle angle on a 180° gauge: 0 → -90°, 100 → +90°. */
export function gaugeAngle(value: number): number { return Math.max(0, Math.min(100, value)) * 1.8 - 90; }
export function agoSeconds(thenMs: number, nowMs: number): number { return Math.max(0, Math.round((nowMs - thenMs) / 1000)); }
export function fmtAgo(s: number): string { return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h`; }
export function compactUsd(v: number | null | undefined, lang: "en" | "id" = "en"): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v), sign = v < 0 ? "-" : "";
  const dec = lang === "id" ? "," : ".";
  const f = (x: number, u: string) => `${sign}$${x.toFixed(2).replace(".", dec)}${u}`;
  return a >= 1e12 ? f(a / 1e12, "T") : a >= 1e9 ? f(a / 1e9, "B") : a >= 1e6 ? f(a / 1e6, "M") : a >= 1e3 ? f(a / 1e3, "K") : `${sign}$${a.toFixed(2).replace(".", dec)}`;
}
