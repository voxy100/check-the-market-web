import "server-only";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

/**
 * CoinMarketCap Pro API client.
 * - Reads the key only from process.env.CMC_API_KEY (never logged, never returned).
 * - Every call produces a Receipt (the exact request with the key redacted, status, credits, hash).
 * - In-memory TTL cache per URL so judges clicking around do not burn credits.
 * - Without a key it serves committed fixtures from fixtures/ and marks receipts `fixture: true`.
 */
export const CMC_BASE = "https://pro-api.coinmarketcap.com";

export interface Receipt {
  id: string;
  label: string;
  endpoint: string;
  params: Record<string, string>;
  url: string;
  curl: string;
  httpStatus: number;
  errorCode: number | string | null;
  errorMessage: string | null;
  creditCount: number | null;
  cmcTimestamp: string | null;
  fetchedAt: string;
  sha256: string;
  cached: boolean;
  fixture: boolean;
  responsePreview: string; // first ~1.2 KB of the raw body, for the evidence drawer
}

export interface CmcResult<T> { ok: boolean; data: T | null; receipt: Receipt; status: any }

interface CacheEntry { at: number; ttl: number; result: CmcResult<any> }
const g = globalThis as unknown as { __cmcCache?: Map<string, CacheEntry>; __cmcReceipts?: Receipt[] };
const cache = (g.__cmcCache ??= new Map());
const ring = (g.__cmcReceipts ??= []);

export function recentReceipts(): Receipt[] { return [...ring].reverse(); }
export function hasKey(): boolean { return Boolean(process.env.CMC_API_KEY); }

function remember(r: Receipt) {
  ring.push(r);
  if (ring.length > 200) ring.splice(0, ring.length - 200);
}

export function buildUrl(endpoint: string, params: Record<string, string | number | undefined>) {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") clean[k] = String(v);
  const qs = new URLSearchParams(clean).toString();
  return { url: `${CMC_BASE}${endpoint}${qs ? `?${qs}` : ""}`, clean };
}

/** Stable fixture name for a request, e.g. v3-cryptocurrency-quotes-latest__convert=USD&id=1 */
export function fixtureName(endpoint: string, clean: Record<string, string>) {
  const keys = Object.keys(clean).filter((k) => !["time_start", "time_end"].includes(k)).sort();
  const q = keys.map((k) => `${k}=${clean[k]}`).join("&");
  return `${endpoint.replace(/^\//, "").replace(/\//g, "-")}__${q}`.replace(/[^a-zA-Z0-9_=&.,-]/g, "_");
}

export async function cmcGet<T = any>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  opts: { ttlSeconds: number; label: string },
): Promise<CmcResult<T>> {
  const { url, clean } = buildUrl(endpoint, params);
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < hit.ttl * 1000) {
    const receipt = { ...hit.result.receipt, cached: true };
    return { ...hit.result, receipt };
  }
  const key = process.env.CMC_API_KEY;
  let text: string;
  let httpStatus: number;
  let fixture = false;
  if (!key) {
    const file = path.join(process.cwd(), "fixtures", "live", `${fixtureName(endpoint, clean)}.json`);
    if (existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, "utf8"));
      text = JSON.stringify(saved.response);
      httpStatus = saved.receipt?.httpStatus ?? 200;
    } else {
      text = JSON.stringify({ status: { error_code: "NO_KEY", error_message: "No CMC_API_KEY set and no committed fixture for this request.", credit_count: 0 } });
      httpStatus = 0;
    }
    fixture = true;
  } else {
    try {
      const res = await fetch(url, { headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" }, cache: "no-store" });
      httpStatus = res.status;
      text = await res.text();
    } catch (e) {
      httpStatus = 0;
      text = JSON.stringify({ status: { error_code: "NETWORK", error_message: String((e as Error).message), credit_count: 0 } });
    }
    if (text.includes(key)) text = text.split(key).join("[REDACTED]");
  }
  let json: any;
  try { json = JSON.parse(text); } catch { json = { status: { error_code: "PARSE", error_message: "Non-JSON response" } }; }
  const st = json?.status ?? {};
  const receipt: Receipt = {
    id: createHash("sha1").update(url + Date.now() + Math.random()).digest("hex").slice(0, 10),
    label: opts.label,
    endpoint,
    params: clean,
    url,
    curl: `curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" "${url}"`,
    httpStatus,
    errorCode: st.error_code ?? null,
    errorMessage: st.error_message ?? null,
    creditCount: typeof st.credit_count === "number" ? st.credit_count : null,
    cmcTimestamp: st.timestamp ?? null,
    fetchedAt: new Date().toISOString(),
    sha256: createHash("sha256").update(text).digest("hex"),
    cached: false,
    fixture,
    responsePreview: text.slice(0, 1200),
  };
  const ok = httpStatus === 200 && (st.error_code === 0 || st.error_code === "0");
  const result: CmcResult<T> = { ok, data: ok ? (json.data as T) : null, receipt, status: st };
  remember(receipt);
  // cache successes for ttl, refusals for 1h (plan limits do not change minute to minute)
  const ttl = ok ? opts.ttlSeconds : httpStatus === 403 || httpStatus === 400 ? 3600 : 30;
  cache.set(url, { at: Date.now(), ttl, result });
  return result;
}

/** True when CMC says the plan does not include an endpoint (HTTP 403, error 1006). */
export function isPlanRefusal(r: CmcResult<any>) {
  return r.receipt.httpStatus === 403 && String(r.receipt.errorCode) === "1006";
}
