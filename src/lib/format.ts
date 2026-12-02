export type Lang = "en" | "id";

export function fmtMoney(v: number | null | undefined, cur: "USD" | "IDR" | string, lang: Lang = "en", opts: { compact?: boolean } = {}) {
  if (v == null || !Number.isFinite(v)) return "—";
  const locale = lang === "id" ? "id-ID" : "en-US";
  const abs = Math.abs(v);
  let maxFrac = abs >= 1000 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : abs >= 0.0001 ? 6 : 10;
  if (cur === "IDR") maxFrac = abs >= 100 ? 0 : abs >= 1 ? 2 : abs >= 0.0001 ? 6 : 10;
  if (opts.compact && abs >= 1e6) {
    const s = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 2 }).format(v);
    return cur === "IDR" ? `Rp ${s}` : cur === "USD" ? `$${s}` : `${s} ${cur}`;
  }
  const minFrac = cur === "USD" && abs >= 1 && abs < 1000 ? 2 : 0;
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: maxFrac, minimumFractionDigits: minFrac }).format(v);
  return cur === "IDR" ? `Rp ${n}` : cur === "USD" ? `$${n}` : `${n} ${cur}`;
}

export function fmtNum(v: number | null | undefined, lang: Lang = "en", maxFrac = 2) {
  if (v == null || !Number.isFinite(v)) return "—";
  return new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: maxFrac }).format(v);
}

export function fmtAmount(v: number | null | undefined, lang: Lang = "en") {
  if (v == null || !Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  const frac = abs >= 1000 ? 2 : abs >= 1 ? 6 : abs >= 0.0001 ? 8 : 12;
  return new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: frac }).format(v);
}

export function fmtPct(v: number | null | undefined, lang: Lang = "en", digits = 1) {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
  return `${v > 0 ? "+" : ""}${s}%`;
}

export function fmtDate(iso: string | null | undefined, lang: Lang = "en", withTime = false) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso);
  return new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" } : { timeZone: "UTC" }) }).format(d);
}

export const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
};
