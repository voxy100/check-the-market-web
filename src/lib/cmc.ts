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
  /** True when served by CoinMarketCap's keyless public API (no key, no credits). */
  keyless?: boolean;
  /** Host class for the evidence drawer: Pro API (default), keyless public API, or CMC's public website data-api. */
  source?: "pro" | "keyless" | "web";
  responsePreview: string; // first ~1.2 KB of the raw body, for the evidence drawer
}

export interface CmcResult<T> { ok: boolean; data: T | null; receipt: Receipt; status: any }

interface CacheEntry { at: number; ttl: number; result: CmcResult<any>; /** served by the keyed fallback of a keyless-first call */ fb?: boolean }
const g = globalThis as unknown as { __cmcCache?: Map<string, CacheEntry>; __cmcReceipts?: Receipt[]; __cmcKeylessBlockedUntil?: number; __cmcKeylessHits?: number[]; __cmcInflight?: Map<string, Promise<CmcResult<any>>>; __cmcCreditsLeft?: number };
const cache = (g.__cmcCache ??= new Map());
const ring = (g.__cmcReceipts ??= []);

/**
 * Keyless access is limited per IP (error 1022 "limit for anonymous access"). After a refusal we stop trying for 5 minutes.
 * Keyed fallbacks for keyless-first calls are refused once the plan has fewer than CREDIT_RESERVE credits left this month
 * (last value seen in /v1/key/info), so background refreshes can never eat the whole budget.
 */
export const KEYLESS_BACKOFF_MS = 5 * 60 * 1000;
export const CREDIT_RESERVE = 3000;
/** Measured on 3 Dec 2026: the anonymous pool answered ~12 requests, then 429 / error 1022, and recovered within a minute. We stay under it. */
export const KEYLESS_MAX_PER_MINUTE = 9;
export function keylessAllow(): boolean {
  const now = Date.now();
  const hits = (g.__cmcKeylessHits = (g.__cmcKeylessHits ?? []).filter((t) => now - t < 60000));
  if (hits.length >= KEYLESS_MAX_PER_MINUTE) return false;
  hits.push(now);
  return true;
}
export function keylessBlocked() { return Date.now() < (g.__cmcKeylessBlockedUntil ?? 0); }
export function creditsLeft(): number | null { return typeof g.__cmcCreditsLeft === "number" ? g.__cmcCreditsLeft : null; }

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

/** Concurrent identical requests (layout + page render at once) share one upstream call. */
export function cmcGet<T = any>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  opts: { ttlSeconds: number; label: string; keyless?: boolean; fallbackTtlSeconds?: number },
): Promise<CmcResult<T>> {
  const inflight = (g.__cmcInflight ??= new Map());
  const k = buildUrl(endpoint, params).url;
  const running = inflight.get(k);
  if (running) return running as Promise<CmcResult<T>>;
  const p = cmcGetImpl<T>(endpoint, params, opts).finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

async function cmcGetImpl<T = any>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  opts: { ttlSeconds: number; label: string; keyless?: boolean; fallbackTtlSeconds?: number },
): Promise<CmcResult<T>> {
  const { url, clean } = buildUrl(endpoint, params);
  const hit = cache.get(url);
  const fresh = !!hit && Date.now() - hit.at < hit.ttl * 1000;
  const asCached = () => ({ ...hit!.result, receipt: { ...hit!.result.receipt, cached: true } });
  // A value served by the keyed fallback is re-tried on the keyless API once the normal ttl has passed (if keyless is not blocked).
  const upgrade = fresh && !!hit!.fb && !!opts.keyless && Date.now() - hit!.at >= opts.ttlSeconds * 1000 && !keylessBlocked();
  if (fresh && !upgrade) return asCached();
  const key = process.env.CMC_API_KEY;
  let text: string = "";
  let httpStatus: number = 0;
  let fixture = false;
  let viaKeyless = false;
  let usedUrl = url;
  // Keyless first (opt-in per call): CMC's public API serves some endpoints with no key and no credits.
  // If it fails (rate pool, error, offline) we fall through to the keyed call / fixtures below.
  if (opts.keyless && !keylessBlocked() && keylessAllow()) {
    const kUrl = `${CMC_BASE}/public-api${url.slice(CMC_BASE.length)}`;
    try {
      const res = await fetch(kUrl, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      const t = await res.text();
      let ok = false;
      try { const j = JSON.parse(t); ok = res.status === 200 && (j?.status?.error_code === 0 || j?.status?.error_code === "0"); } catch { ok = false; }
      if (ok) { text = t; httpStatus = res.status; viaKeyless = true; usedUrl = kUrl; }
      if (!ok && (res.status === 429 || res.status === 403)) g.__cmcKeylessBlockedUntil = Date.now() + KEYLESS_BACKOFF_MS;
    } catch { /* fall through to the keyed path */ }
  }
  if (!viaKeyless && upgrade) return asCached(); // keyless still unavailable: keep the key-served value until its fallback ttl ends
  if (!viaKeyless && opts.keyless && key) {
    const left = creditsLeft();
    if (left != null && left < CREDIT_RESERVE) {
      // Budget guard: do not spend credits on a background refresh. Short-cached failure; callers keep last values.
      const msg = `Credit guard: ${left} credits left this month (reserve ${CREDIT_RESERVE}); keyless API unavailable, so this refresh was skipped.`;
      const t = JSON.stringify({ status: { error_code: "BUDGET_GUARD", error_message: msg, credit_count: 0 } });
      const receipt: Receipt = { id: createHash("sha1").update(url + Date.now()).digest("hex").slice(0, 10), label: opts.label, endpoint, params: clean, url, curl: `curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" "${url}"`, httpStatus: 0, errorCode: "BUDGET_GUARD", errorMessage: msg, creditCount: 0, cmcTimestamp: null, fetchedAt: new Date().toISOString(), sha256: createHash("sha256").update(t).digest("hex"), cached: false, fixture: false, source: "pro", responsePreview: t };
      const result: CmcResult<T> = { ok: false, data: null, receipt, status: { error_code: "BUDGET_GUARD", error_message: msg } };
      cache.set(url, { at: Date.now(), ttl: 120, result });
      return result;
    }
  }
  if (viaKeyless) {
    // nothing else to do: text/httpStatus are set
  } else if (!key) {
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
    id: createHash("sha1").update(usedUrl + Date.now() + Math.random()).digest("hex").slice(0, 10),
    label: opts.label,
    endpoint,
    params: clean,
    url: usedUrl,
    curl: viaKeyless ? `curl "${usedUrl}"` : `curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" "${url}"`,
    httpStatus,
    errorCode: st.error_code ?? null,
    errorMessage: st.error_message ?? null,
    creditCount: viaKeyless ? 0 : typeof st.credit_count === "number" ? st.credit_count : null,
    cmcTimestamp: st.timestamp ?? null,
    fetchedAt: new Date().toISOString(),
    sha256: createHash("sha256").update(text).digest("hex"),
    cached: false,
    fixture,
    keyless: viaKeyless || undefined,
    source: viaKeyless ? "keyless" : "pro",
    responsePreview: text.slice(0, 1200),
  };
  const ok = httpStatus === 200 && (st.error_code === 0 || st.error_code === "0");
  const result: CmcResult<T> = { ok, data: ok ? (json.data as T) : null, receipt, status: st };
  remember(receipt);
  // cache successes for ttl, refusals for 1h (plan limits do not change minute to minute)
  const ttl = ok ? (opts.keyless && !viaKeyless && opts.fallbackTtlSeconds ? opts.fallbackTtlSeconds : opts.ttlSeconds) : httpStatus === 403 || httpStatus === 400 ? 3600 : 30;
  if (opts.keyless && !viaKeyless && ok) cache.set(url, { at: Date.now(), ttl, result, fb: true });
  else cache.set(url, { at: Date.now(), ttl, result });
  if (endpoint === "/v1/key/info" && ok) { const l = (json?.data as any)?.usage?.current_month?.credits_left; if (typeof l === "number") g.__cmcCreditsLeft = l; }
  return result;
}

/** True when CMC says the plan does not include an endpoint (HTTP 403, error 1006). */
export function isPlanRefusal(r: CmcResult<any>) {
  return r.receipt.httpStatus === 403 && String(r.receipt.errorCode) === "1006";
}

export const CMC_WEB_BASE = "https://api.coinmarketcap.com";

/**
 * GET against CoinMarketCap's own public website data-api (api.coinmarketcap.com/data-api/...).
 * No key, no Pro credits, NOT the Pro API: the receipt is tagged source:"web" and the UI labels it.
 * robots.txt of api.coinmarketcap.com disallows /v1/ and /v2/ only. Cached per URL; failures cached 60 s.
 */
export async function webGet<T = any>(
  pathAndQuery: string,
  opts: { ttlSeconds: number; label: string },
): Promise<CmcResult<T>> {
  const url = `${CMC_WEB_BASE}${pathAndQuery}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < hit.ttl * 1000) return { ...hit.result, receipt: { ...hit.result.receipt, cached: true } };
  let text: string;
  let httpStatus: number;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "user-agent": "check-the-market-web/1.0 (hackathon)" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
    httpStatus = res.status;
    text = await res.text();
  } catch (e) {
    httpStatus = 0;
    text = JSON.stringify({ status: { error_code: "NETWORK", error_message: String((e as Error).message) } });
  }
  let json: any;
  try { json = JSON.parse(text); } catch { json = { status: { error_code: "PARSE", error_message: "Non-JSON response" } }; }
  const st = json?.status ?? {};
  const receipt: Receipt = {
    id: createHash("sha1").update(url + Date.now() + Math.random()).digest("hex").slice(0, 10),
    label: opts.label,
    endpoint: pathAndQuery.split("?")[0],
    params: Object.fromEntries(new URLSearchParams(pathAndQuery.split("?")[1] ?? "")),
    url,
    curl: `curl "${url}"`,
    httpStatus,
    errorCode: st.error_code ?? null,
    errorMessage: st.error_message ?? null,
    creditCount: 0,
    cmcTimestamp: st.timestamp ?? null,
    fetchedAt: new Date().toISOString(),
    sha256: createHash("sha256").update(text).digest("hex"),
    cached: false,
    fixture: false,
    source: "web",
    responsePreview: text.slice(0, 1200),
  };
  const ok = httpStatus === 200 && json?.data != null && (st.error_code === undefined || st.error_code === 0 || st.error_code === "0");
  const result: CmcResult<T> = { ok, data: ok ? (json.data as T) : null, receipt, status: st };
  remember(receipt);
  cache.set(url, { at: Date.now(), ttl: ok ? opts.ttlSeconds : 60, result });
  return result;
}
