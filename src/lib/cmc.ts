import "server-only";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { unstable_cache } from "next/cache";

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
  /** Served from the last good copy because the refresh failed. */
  stale?: boolean;
  responsePreview: string; // first ~1.2 KB of the raw body, for the evidence drawer
}

export interface CmcResult<T> { ok: boolean; data: T | null; receipt: Receipt; status: any }

interface CacheEntry { at: number; ttl: number; result: CmcResult<any>; /** served by the keyed fallback of a keyless-first call */ fb?: boolean }
const g = globalThis as unknown as { __cmcCache?: Map<string, CacheEntry>; __cmcReceipts?: Receipt[]; __cmcKeylessBlockedUntil?: number; __cmcKeylessHits?: number[]; __cmcInflight?: Map<string, Promise<CmcResult<any>>>; __cmcCreditsLeft?: number; __cmcCreditsCheckedAt?: number };
const cache = (g.__cmcCache ??= new Map());
const ring = (g.__cmcReceipts ??= []);

/**
 * Keyless access is limited per IP (error 1022 "limit for anonymous access"). After a refusal we stop trying for 60 s.
 * EVERY keyed call (fallback or key-only) is refused unless the free /v1/key/info check (cached CREDIT_CHECK_TTL_MS)
 * says more than CREDIT_RESERVE credits are left this month, so nothing can eat the whole budget again.
 */
/** The anonymous pool recovers within a minute (measured 3 Dec 2026), so back off 60 s, not longer. */
export const KEYLESS_BACKOFF_MS = 60 * 1000;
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

export interface CmcOpts {
  ttlSeconds: number;
  label: string;
  /** Keyless public API first. Default true for every endpoint except /v1/key/info; pass false to skip it. */
  keyless?: boolean;
  /** Cache window for a value that had to come from the key (default max(ttl, 1 h)). */
  fallbackTtlSeconds?: number;
  /** false = never use the key for this call (keyless only); e.g. a feature's own daily key budget is used up. */
  allowKey?: boolean;
}

/** Concurrent identical requests (layout + page render at once) share one upstream call. */
export function cmcGet<T = any>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  opts: CmcOpts,
): Promise<CmcResult<T>> {
  const inflight = (g.__cmcInflight ??= new Map());
  const k = buildUrl(endpoint, params).url;
  const running = inflight.get(k);
  if (running) return running as Promise<CmcResult<T>>;
  const p = cmcGetImpl<T>(endpoint, params, opts).finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

/** Last successful result per URL, kept up to a day so a failed refresh serves the last real value (labelled stale) instead of nothing. */
export const STALE_MAX_MS = 24 * 3600 * 1000;
function lastGood(): Map<string, { at: number; result: CmcResult<any> }> { return ((g as any).__cmcLastGood ??= new Map()); }

/** Endpoints the keyless API answers with "API key required" (error 1005): don't ask again for 6 hours. */
function keylessNo(): Map<string, number> { return ((g as any).__cmcKeylessNo ??= new Map()); }
export function keylessSupported(endpoint: string) { return Date.now() >= (keylessNo().get(endpoint) ?? 0); }

/** Wait (briefly) for a slot under the per-minute keyless cap instead of failing straight away. */
async function keylessSlot(maxWaitMs: number = (g as any).__cmcKeylessWaitMs ?? 4000): Promise<boolean> {
  const until = Date.now() + maxWaitMs;
  for (;;) {
    if (keylessAllow()) return true;
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, 400));
  }
}

class KeylessError extends Error { constructor(public status: number, public code: string) { super(`keyless ${status} ${code}`); } }

/**
 * One keyless GET, shared across server instances through Next's data cache (unstable_cache, revalidate = ttl).
 * Only successful answers are cached (a throw is never stored); a stale entry keeps being served while it revalidates.
 * Outside a Next request (unit tests, scripts) there is no data cache, so it falls back to a direct call.
 */
async function keylessText(kUrl: string, ttlSeconds: number): Promise<{ text: string; status: number; shared: boolean }> {
  let networked = false;
  const run = async (): Promise<string> => {
    networked = true;
    if (keylessBlocked()) throw new KeylessError(0, "BACKOFF");
    if (!(await keylessSlot())) throw new KeylessError(0, "LOCAL_CAP");
    const res = await fetch(kUrl, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    const t = await res.text();
    let code = "PARSE";
    try { const j = JSON.parse(t); code = String(j?.status?.error_code ?? "NONE"); } catch { /* not JSON */ }
    if (res.status === 200 && code === "0") return t;
    if (res.status === 429 || code === "1022") g.__cmcKeylessBlockedUntil = Date.now() + KEYLESS_BACKOFF_MS; // also from background revalidations
    throw new KeylessError(res.status, code);
  };
  let text: string;
  try {
    text = await unstable_cache(run, ["cmc-keyless-v1", kUrl], { revalidate: Math.max(30, Math.round(ttlSeconds)), tags: ["cmc-keyless"] })();
  } catch (e) {
    if (e instanceof KeylessError) throw e;
    if (!/incrementalCache missing|static generation store missing|outside a request scope/i.test(String((e as Error)?.message))) throw e;
    text = await run();
  }
  return { text, status: 200, shared: !networked };
}

/** Free /v1/key/info check (0 credits), cached a few minutes. Result null = unknown (treated as "no spend"). */
export const CREDIT_CHECK_TTL_MS = 3 * 60 * 1000;
export async function refreshCreditsLeft(force = false): Promise<number | null> {
  const key = process.env.CMC_API_KEY;
  if (!key) return null;
  const G = g as any;
  if (!force && G.__cmcCreditsCheckedAt && Date.now() - G.__cmcCreditsCheckedAt < CREDIT_CHECK_TTL_MS) return creditsLeft();
  if (G.__cmcCreditCheck) return G.__cmcCreditCheck;
  G.__cmcCreditCheck = (async () => {
    const url = `${CMC_BASE}/v1/key/info`;
    let left: number | null = null;
    let httpStatus = 0; let text = "";
    try {
      const res = await fetch(url, { headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(6000) });
      httpStatus = res.status; text = await res.text();
      if (text.includes(key)) text = text.split(key).join("[REDACTED]");
      const l = JSON.parse(text)?.data?.usage?.current_month?.credits_left;
      if (typeof l === "number") left = l;
    } catch { /* unknown */ }
    let st: any = {}; try { st = JSON.parse(text)?.status ?? {}; } catch { /* ignore */ }
    remember({ id: createHash("sha1").update(url + Date.now() + Math.random()).digest("hex").slice(0, 10), label: "Credit guard: API key plan and credits (0 credits)", endpoint: "/v1/key/info", params: {}, url, curl: `curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" "${url}"`, httpStatus, errorCode: st.error_code ?? null, errorMessage: st.error_message ?? null, creditCount: 0, cmcTimestamp: st.timestamp ?? null, fetchedAt: new Date().toISOString(), sha256: createHash("sha256").update(text).digest("hex"), cached: false, fixture: false, source: "pro", responsePreview: text.slice(0, 1200) });
    G.__cmcCreditsLeft = left ?? undefined;
    G.__cmcCreditsCheckedAt = Date.now();
    return left;
  })().finally(() => { G.__cmcCreditCheck = undefined; });
  return G.__cmcCreditCheck;
}

/** May a request spend key credits right now? Only when /v1/key/info says more than CREDIT_RESERVE credits are left. */
export async function keySpendAllowed(): Promise<{ allowed: boolean; left: number | null }> {
  const left = await refreshCreditsLeft();
  return { allowed: left != null && left > CREDIT_RESERVE, left };
}

function syntheticResult<T>(url: string, endpoint: string, clean: Record<string, string>, label: string, code: string, msg: string): CmcResult<T> {
  const t = JSON.stringify({ status: { error_code: code, error_message: msg, credit_count: 0 } });
  const receipt: Receipt = { id: createHash("sha1").update(url + Date.now() + Math.random()).digest("hex").slice(0, 10), label, endpoint, params: clean, url, curl: `curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" "${url}"`, httpStatus: 0, errorCode: code, errorMessage: msg, creditCount: 0, cmcTimestamp: null, fetchedAt: new Date().toISOString(), sha256: createHash("sha256").update(t).digest("hex"), cached: false, fixture: false, source: "pro", responsePreview: t };
  return { ok: false, data: null, receipt, status: { error_code: code, error_message: msg } };
}

async function cmcGetImpl<T = any>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  opts: CmcOpts,
): Promise<CmcResult<T>> {
  const { url, clean } = buildUrl(endpoint, params);
  const hit = cache.get(url);
  const fresh = !!hit && Date.now() - hit.at < hit.ttl * 1000;
  const asCached = () => ({ ...hit!.result, receipt: { ...hit!.result.receipt, cached: true } });
  const keylessOk = opts.keyless !== false && endpoint !== "/v1/key/info" && keylessSupported(endpoint);
  // A value served by the keyed fallback is re-tried on the keyless API once the normal ttl has passed (if keyless is not blocked).
  const upgrade = fresh && !!hit!.fb && keylessOk && Date.now() - hit!.at >= opts.ttlSeconds * 1000 && !keylessBlocked();
  if (fresh && !upgrade) return asCached();
  /** On any failure: serve the last real value (marked cached + stale) if we have one from the last 24 h. */
  const staleOr = (fail: CmcResult<T>): CmcResult<T> => {
    const lg = lastGood().get(url);
    if (lg && Date.now() - lg.at < STALE_MAX_MS) return { ...lg.result, receipt: { ...lg.result.receipt, cached: true, stale: true } } as CmcResult<T>;
    return fail;
  };
  const key = process.env.CMC_API_KEY;
  let text: string = "";
  let httpStatus: number = 0;
  let fixture = false;
  let viaKeyless = false;
  let shared = false;
  let usedUrl = url;
  // Keyless first: CMC's public API serves most endpoints with no key and no credits.
  if (keylessOk && !keylessBlocked()) {
    const kUrl = `${CMC_BASE}/public-api${url.slice(CMC_BASE.length)}`;
    try {
      const r = await keylessText(kUrl, opts.ttlSeconds);
      text = r.text; httpStatus = r.status; viaKeyless = true; usedUrl = kUrl; shared = r.shared;
    } catch (e) {
      if (process.env.CMC_DEBUG === "1") console.warn(`[cmc] keyless failed ${endpoint}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
      if (e instanceof KeylessError) {
        if (e.code === "1005") keylessNo().set(endpoint, Date.now() + 6 * 3600 * 1000); // endpoint needs a key: stop asking
        else if (e.status === 429 || e.code === "1022") g.__cmcKeylessBlockedUntil = Date.now() + KEYLESS_BACKOFF_MS;
      }
      /* fall through to the keyed path */
    }
  }
  if (!viaKeyless && upgrade) return asCached(); // keyless still unavailable: keep the key-served value until its fallback ttl ends
  const freeCall = endpoint === "/v1/key/info"; // 0 credits: never blocked by the guard
  if (!viaKeyless && key && !freeCall && opts.allowKey === false) {
    const res = syntheticResult<T>(url, endpoint, clean, opts.label, "KEY_SKIPPED", "The keyless public API did not answer and this feature's daily key budget is used up, so the key was not used.");
    remember(res.receipt);
    cache.set(url, { at: Date.now(), ttl: 60, result: res });
    return staleOr(res);
  }
  if (!viaKeyless && key && !freeCall) {
    // Credit guard for EVERY keyed call (not just fallbacks): checked against the free /v1/key/info, cached a few minutes.
    const { allowed, left } = await keySpendAllowed();
    if (!allowed) {
      const msg = left == null
        ? "Credit guard: could not confirm credits left on the API key (/v1/key/info), so no credits were spent. The keyless public API did not answer this request."
        : `Credit guard: ${left} credits left this month (reserve ${CREDIT_RESERVE}), so no credits were spent. The keyless public API did not answer this request.`;
      const res = syntheticResult<T>(url, endpoint, clean, opts.label, "BUDGET_GUARD", msg);
      remember(res.receipt);
      cache.set(url, { at: Date.now(), ttl: 60, result: res });
      return staleOr(res);
    }
  }
  if (viaKeyless) {
    // nothing else to do: text/httpStatus are set
  } else if (!key) {
    const file = path.join(process.cwd(), "fixtures", "live", `${fixtureName(endpoint, clean)}.json`);
    if (process.env.CMC_USE_FIXTURES !== "0" && existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, "utf8"));
      text = JSON.stringify(saved.response);
      httpStatus = saved.receipt?.httpStatus ?? 200;
    } else {
      text = JSON.stringify({ status: { error_code: "NO_KEY", error_message: "The keyless public API did not answer and no CMC_API_KEY is set.", credit_count: 0 } });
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
    cached: shared,
    fixture,
    keyless: viaKeyless || undefined,
    source: viaKeyless ? "keyless" : "pro",
    responsePreview: text.slice(0, 1200),
  };
  const ok = httpStatus === 200 && (st.error_code === 0 || st.error_code === "0");
  const result: CmcResult<T> = { ok, data: ok ? (json.data as T) : null, receipt, status: st };
  // Shared-cache hits did not reach CoinMarketCap from this instance, so they are not new receipts (the original one was recorded when it was fetched).
  if (!shared) remember(receipt);
  // Keep the in-memory credits estimate tight between /v1/key/info checks.
  if (!viaKeyless && !fixture && typeof receipt.creditCount === "number" && receipt.creditCount > 0 && typeof g.__cmcCreditsLeft === "number") g.__cmcCreditsLeft -= receipt.creditCount;
  if (endpoint === "/v1/key/info" && ok) { const l = (json?.data as any)?.usage?.current_month?.credits_left; if (typeof l === "number") { g.__cmcCreditsLeft = l; (g as any).__cmcCreditsCheckedAt = Date.now(); } }
  if (ok) {
    if (!fixture) lastGood().set(url, { at: Date.now(), result });
    const keyed = !viaKeyless && !fixture && keylessOk;
    const ttl = keyed ? (opts.fallbackTtlSeconds ?? Math.max(opts.ttlSeconds, 3600)) : opts.ttlSeconds;
    cache.set(url, { at: Date.now(), ttl, result, fb: keyed || undefined });
    return result;
  }
  // refusals for 1h (plan limits do not change minute to minute), other failures 30 s
  cache.set(url, { at: Date.now(), ttl: httpStatus === 403 || httpStatus === 400 ? 3600 : 30, result });
  return staleOr(result);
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
