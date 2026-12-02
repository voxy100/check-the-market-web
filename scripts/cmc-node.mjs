// Tiny CoinMarketCap Pro API helper for scripts. Reads the key ONLY from env CMC_API_KEY.
// Every call returns a receipt; the key is never written anywhere (header only).
import { createHash } from "node:crypto";
export const BASE = "https://pro-api.coinmarketcap.com";

export async function cmc(path, params = {}) {
  const key = process.env.CMC_API_KEY;
  if (!key) throw new Error("CMC_API_KEY is not set");
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const url = `${BASE}${path}${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" } });
  const text = await res.text();
  if (text.includes(key)) throw new Error("response unexpectedly contains the key; refusing to continue");
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  const receipt = {
    method: "GET", endpoint: path, params, url,
    curl: `curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" "${url}"`,
    http_status: res.status,
    error_code: json?.status?.error_code ?? null,
    error_message: json?.status?.error_message ?? null,
    credit_count: json?.status?.credit_count ?? null,
    cmc_timestamp: json?.status?.timestamp ?? null,
    fetched_at: new Date().toISOString(),
    sha256: createHash("sha256").update(text).digest("hex"),
  };
  return { json, receipt, text };
}
