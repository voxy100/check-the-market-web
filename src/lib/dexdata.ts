export interface DexTokenSummary {
  name: string;
  symbol: string;
  address: string;
  chain: string;
  priceUsd: number | null;
  change24h: number | null; // already a percent (e.g. -2.77), parsed from fraction
  volume24h: number | null;
  liquidityUsd: number | null;
  marketCap: number | null;
  poolCount: number | null;
}

export interface DexPair {
  pool: string;
  dex: string;
  chain: string;
  base: string;
  quote: string;
  liquidityUsd: number | null;
  volume24h: number | null;
}

const num = (v: any): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
/** CMC DEX change fields are fractions (-0.0277 = -2.77%). */
const asPct = (v: any): number | null => {
  const n = num(v);
  return n == null ? null : n * 100;
};

export function parseDexToken(data: any): DexTokenSummary | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const address = String(data.addr ?? data.address ?? "").trim();
  if (!address) return null;
  const sts = Array.isArray(data.sts) ? data.sts : [];
  const s24 = sts.find((s: any) => s?.tp === "24h") ?? null;
  return {
    name: String(data.n ?? data.name ?? ""),
    symbol: String(data.sym ?? data.symbol ?? ""),
    address,
    chain: String(data.plt ?? data.pdex ?? data.platform ?? ""),
    priceUsd: num(data.p ?? data.pu),
    change24h: asPct(s24?.pc ?? data.pc24h),
    volume24h: num(s24?.vu ?? data.v24h),
    liquidityUsd: num(data.liqUsd ?? data.liq),
    marketCap: num(data.mcap ?? data.mc),
    poolCount: num(data.nps) ?? (Array.isArray(data.pls) ? data.pls.length : null),
  };
}

export function parseDexPools(data: any, chainFallback = ""): DexPair[] {
  const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.pls) ? data.pls : Array.isArray(data?.pools) ? data.pools : [];
  const out: DexPair[] = [];
  for (const p of list) {
    if (!p || typeof p !== "object") continue;
    const pool = String(p.addr ?? p.pool ?? p.poolAddress ?? "").trim();
    if (!pool) continue;
    const t0 = p.t0 ?? {};
    const t1 = p.t1 ?? {};
    const bidx = Number(p.bidx);
    const base = String((bidx === 1 ? t1 : t0).sym ?? (bidx === 1 ? t1 : t0).symbol ?? "—");
    const quote = String((bidx === 1 ? t0 : t1).sym ?? (bidx === 1 ? t0 : t1).symbol ?? "—");
    out.push({
      pool,
      dex: String(p.exn ?? p.dex ?? p.exchange ?? ""),
      chain: String(p.plt ?? p.pdex ?? p.platform ?? chainFallback),
      base,
      quote,
      liquidityUsd: num(p.liqUsd ?? p.liq),
      volume24h: num(p.v24 ?? p.v24h ?? p.volume24h),
    });
  }
  return out;
}
