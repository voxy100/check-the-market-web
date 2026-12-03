import { parseConversion } from "./convert";

const CONNECTORS = "to|in|ke|jadi|=|->";
const ID_SHORTHAND = /(rb|ribu|jt|juta|miliar|triliun)$/;
export interface SplitQuery { amount: string; from: string | null; connector: string; to: string }

/** Splits "1jt IDR ke ETH" into its raw amount text, from token, connector and to token, keeping the user's shorthand. */
export function splitQuery(q: string): SplitQuery | null {
  const m = q.trim().match(new RegExp(`^(.+?)\\s+(${CONNECTORS})\\s+(\\$?[a-z0-9.\\-]+)\\s*$`, "i"));
  if (!m) return null;
  let left = m[1].trim();
  const rp = /^rp\.?\s*/i.test(left);
  left = left.replace(/^rp\.?\s*/i, "");
  const mm = left.match(/^([\d.,]+\s*(?:k|rb|ribu|jt|juta|mn|m|b|miliar|t|triliun)?)(?:\s+(\S+))?$/i) ?? left.match(/^([\d.,]+)\s*(\S+)?$/);
  if (!mm) return null;
  const parsed = parseConversion(q);
  if (!parsed) return null;
  const from = mm[2]?.replace(/^\$/, "") ?? (rp || /(rb|ribu|jt|juta)$/i.test(mm[1].trim()) ? "IDR" : null);
  return { amount: (rp ? "Rp " : "") + mm[1].trim(), from, connector: m[2].toLowerCase(), to: m[3].replace(/^\$/, "") };
}

/** Rewrites one side of the query when the user picks an asset, keeping amount and shorthand. */
export function withSide(q: string, side: "from" | "to", token: string, opts: { lang?: "en" | "id"; isIdr?: boolean } = {}): string {
  const word = opts.lang === "id" ? "ke" : "to";
  const s = splitQuery(q);
  if (!s) return side === "from" ? `1 ${token} ${word} IDR` : `1 BTC ${word} ${token}`;
  let amount = s.amount.replace(/^Rp\s*/i, "");
  const from = side === "from" ? token : s.from ?? "IDR";
  // "1jt" means a million Rupiah. Moving it onto a coin would mean a million coins, so reset to 1.
  if (side === "from" && !opts.isIdr && ID_SHORTHAND.test(amount.toLowerCase().replace(/\s+/g, ""))) amount = "1";
  if (side === "from" && !opts.isIdr && /^rp/i.test(s.amount)) amount = "1";
  const to = side === "to" ? token : s.to;
  return `${amount} ${from} ${s.connector} ${to}`;
}

/** Swaps the two sides. Rupiah shorthand amounts only keep their shorthand if the new from side is IDR. */
export function swapSides(q: string): string {
  const s = splitQuery(q);
  if (!s) return q;
  const from = s.from ?? "IDR";
  const nextFromIsIdr = s.to.toUpperCase() === "IDR";
  let amount = s.amount.replace(/^Rp\s*/i, "");
  if (!nextFromIsIdr && (ID_SHORTHAND.test(amount.toLowerCase().replace(/\s+/g, "")) || /^rp/i.test(s.amount))) amount = "1";
  return `${amount} ${s.to} ${s.connector} ${from}`;
}
