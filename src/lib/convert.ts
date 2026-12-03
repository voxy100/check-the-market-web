/** Parses converter queries such as "2 btc to idr", "1.5 ETH in BTC", "Rp 1.000.000 ke btc", "1jt idr ke eth". */
export interface ParsedConversion { amount: number; from: string; to: string }

const MULTIPLIERS: Record<string, number> = { k: 1e3, rb: 1e3, ribu: 1e3, jt: 1e6, juta: 1e6, m: 1e6, mn: 1e6, b: 1e9, miliar: 1e9, t: 1e12, triliun: 1e12 };

const MULT_RE = "k|rb|ribu|jt|juta|mn|m|b|miliar|t|triliun";

/** Parses "1.000.000", "1,5", "2,5jt", "500rb". With `idr`, a dot is a thousands separator (Indonesian style). */
export function parseAmount(raw: string, idr = false): number | null {
  let s = raw.trim().toLowerCase().replace(/^rp\.?\s*/, "").replace(/\s+/g, "");
  const mult = s.match(new RegExp(`^([\\d.,]+)(${MULT_RE}|juta)$`));
  let factor = 1;
  if (mult) { s = mult[1]; factor = MULTIPLIERS[mult[2]]; }
  if (!/^[\d.,]+$/.test(s)) return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    normalized = parts.length > 2 || (!idr && parts[1]?.length === 3 && factor === 1) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if ((s.match(/\./g) ?? []).length > 1 || (idr && factor === 1 && /^\d{1,3}(\.\d{3})+$/.test(s))) {
    normalized = s.replace(/\./g, "");
  } else {
    normalized = s;
  }
  const n = Number(normalized) * factor;
  return Number.isFinite(n) && n > 0 ? n : null;
}

const SYM = "[a-z$][a-z0-9$.\\-]*";
/** A symbol, or (only after whitespace) one that starts with a digit but contains a letter, e.g. "1inch". */
const SYM2 = `(?:${SYM}|(?<=\\s)[a-z0-9.\\-]*[a-z][a-z0-9.\\-]*)`;
/** Parses converter queries: "2 btc to idr", "1jt IDR ke ETH", "Rp 500.000 ke btc", "10 $SOL in $BTC". */
export function parseConversion(q: string): ParsedConversion | null {
  const m = q.trim().toLowerCase().match(/^(.+?)\s+(?:to|in|ke|jadi|=|->)\s+(\$?[a-z0-9.\-]+)\s*$/);
  if (!m) return null;
  let left = m[1].trim();
  const rp = /^rp\.?\s*/.test(left);
  left = left.replace(/^rp\.?\s*/, "");
  let num: string | null = null, sym: string | null = null;
  const a = left.match(new RegExp(`^([\\d.,]+)\\s*(${MULT_RE})\\s+(${SYM2})$`));
  const b = left.match(new RegExp(`^([\\d.,]+)\\s*(${MULT_RE})$`));
  const c = left.match(new RegExp(`^([\\d.,]+)\\s*(${SYM2})?$`));
  if (a) { num = a[1] + a[2]; sym = a[3]; }
  else if (b) { num = b[1] + b[2]; sym = "idr"; } // "1jt to eth": Rupiah shorthand implies IDR
  else if (c) { num = c[1]; sym = c[2] ?? null; }
  if (!num) return null;
  const from = (sym ?? (rp ? "IDR" : "")).replace(/^\$/, "").toUpperCase();
  if (!from) return null;
  const amount = parseAmount(num, from === "IDR");
  if (amount == null) return null;
  return { amount, from, to: m[2].replace(/^\$/, "").toUpperCase() };
}

/** Fiat currencies with their CMC fiat ids (from /v1/fiat/map). IDR is first-class. */
export const FIATS: Record<string, { id: number; name: string; sign: string }> = {
  IDR: { id: 2794, name: "Indonesian Rupiah", sign: "Rp" },
  USD: { id: 2781, name: "United States Dollar", sign: "$" },
  SGD: { id: 2808, name: "Singapore Dollar", sign: "S$" },
  MYR: { id: 2800, name: "Malaysian Ringgit", sign: "RM" },
  EUR: { id: 2790, name: "Euro", sign: "€" },
  JPY: { id: 2797, name: "Japanese Yen", sign: "¥" },
};
