import type { Lang } from "./format";
import { fmtPct } from "./format";
import { compactUsd } from "./overview-map";
import { fearGreedLabel } from "./market";

/**
 * "Market brief": 2-4 plain-language sentences built ONLY from numbers the home page already fetched
 * (global metrics, Fear & Greed, Altcoin Season, CMC20, derived movers). Pure and deterministic: no I/O, no clock,
 * no model. Anything missing is skipped; nothing is estimated or invented.
 */

/** |24h change| below this is "little changed" (percent). */
export const FLAT_PCT = 0.3;
/** |dominance change| below this is "little changed" (percentage points). */
export const FLAT_DOM_PTS = 0.1;

export type Tone = "up" | "down" | "flat" | "neutral";

export interface BriefInput {
  marketCap?: number | null;
  marketCapChange24h?: number | null;
  volume24h?: number | null;
  volumeChange24h?: number | null;
  btcDominance?: number | null;
  btcDominanceChange24h?: number | null;
  ethDominance?: number | null;
  fearGreed?: { value: number; classification: string } | null;
  altSeasonIndex?: number | null;
  cmc20Change24h?: number | null;
  /** Derived from CMC listings (top 200, stablecoins and tiny coins filtered). */
  topGainer?: { symbol: string; change24h: number } | null;
  topLoser?: { symbol: string; change24h: number } | null;
}

export interface BriefChip { key: string; label: string; value: string; tone: Tone }
export interface Brief {
  sentences: string[];
  /** "Since yesterday: ..." built only from real change fields; null when fewer than 2 exist. */
  change: string | null;
  chips: BriefChip[];
  /** False when there was nothing to say (the card should then not render). */
  hasContent: boolean;
}

const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function toneOf(v: number | null | undefined, flat = FLAT_PCT): Tone {
  if (!fin(v)) return "neutral";
  return Math.abs(v) < flat ? "flat" : v > 0 ? "up" : "down";
}

const abs = (v: number, lang: Lang, d = 1) => fmtPct(Math.abs(v), lang, d).replace(/^\+/, "");
const signed = (v: number, lang: Lang, d = 1) => fmtPct(v, lang, d).replace("-", "−");
const pts = (v: number, lang: Lang) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(v))}`;
const plain = (v: number, lang: Lang, d = 1) => new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);

function altZone(i: number, lang: Lang): string {
  const z = i >= 75 ? "altcoin" : i <= 25 ? "bitcoin" : "neutral";
  return lang === "id" ? (z === "altcoin" ? "musim altcoin" : z === "bitcoin" ? "musim Bitcoin" : "zona netral") : (z === "altcoin" ? "altcoin season" : z === "bitcoin" ? "Bitcoin season" : "neutral zone");
}

export function buildBrief(input: BriefInput, lang: Lang): Brief {
  const id = lang === "id";
  const sentences: string[] = [];
  const cap = fin(input.marketCap) ? compactUsd(input.marketCap, lang) : null;
  const capChg = fin(input.marketCapChange24h) ? input.marketCapChange24h : null;

  // 1. Market cap
  if (cap || capChg != null) {
    const t = toneOf(capChg);
    if (capChg == null) sentences.push(id ? `Total kapitalisasi pasar kripto saat ini ${cap}.` : `Total crypto market cap is ${cap}.`);
    else if (t === "flat") sentences.push(id ? `Pasar kripto relatif stabil dalam 24 jam (${signed(capChg, lang)})${cap ? `, kapitalisasi ${cap}` : ""}.` : `The crypto market is little changed in 24h (${signed(capChg, lang)})${cap ? ` at ${cap}` : ""}.`);
    else if (t === "up") sentences.push(id ? `Pasar kripto naik ${abs(capChg, lang)} dalam 24 jam${cap ? ` menjadi ${cap}` : ""}.` : `The crypto market is up ${abs(capChg, lang)} in 24h${cap ? ` to ${cap}` : ""}.`);
    else sentences.push(id ? `Pasar kripto turun ${abs(capChg, lang)} dalam 24 jam${cap ? ` menjadi ${cap}` : ""}.` : `The crypto market is down ${abs(capChg, lang)} in 24h${cap ? ` to ${cap}` : ""}.`);
  }

  // 2. Dominance
  if (fin(input.btcDominance)) {
    const b = `${plain(input.btcDominance, lang)}%`;
    const bc = fin(input.btcDominanceChange24h) ? input.btcDominanceChange24h : null;
    const bt = toneOf(bc, FLAT_DOM_PTS);
    const move = bc == null ? "" : bt === "flat" ? (id ? " (hampir tak berubah dalam 24 jam)" : " (little changed in 24h)") : id ? ` (${bt === "up" ? "naik" : "turun"} ${plain(Math.abs(bc), lang, 2)} poin dalam 24 jam)` : ` (${bt === "up" ? "up" : "down"} ${plain(Math.abs(bc), lang, 2)} pts in 24h)`;
    const eth = fin(input.ethDominance) ? `${plain(input.ethDominance, lang)}%` : null;
    sentences.push(id ? `Dominasi Bitcoin ada di ${b}${move}${eth ? `, sedangkan Ethereum ${eth}` : ""}.` : `Bitcoin dominance is ${b}${move}${eth ? ` and Ethereum's is ${eth}` : ""}.`);
  }

  // 3. Sentiment (+ Altcoin Season when we have it)
  const fg = input.fearGreed && fin(input.fearGreed.value) && input.fearGreed.classification ? input.fearGreed : null;
  const alt = fin(input.altSeasonIndex) ? input.altSeasonIndex : null;
  if (fg || alt != null) {
    const fgTxt = fg ? (id ? `Sentimen pasar: ${fearGreedLabel(fg.classification, lang)} (${fg.value})` : `Sentiment is ${fearGreedLabel(fg.classification, lang)} (${fg.value})`) : "";
    const altTxt = alt != null ? (id ? `Indeks Altcoin Season di ${alt}/100 (${altZone(alt, lang)})` : `the Altcoin Season Index reads ${alt}/100 (${altZone(alt, lang)})`) : "";
    if (fgTxt && altTxt) sentences.push(`${fgTxt}; ${altTxt}.`);
    else if (fgTxt) sentences.push(`${fgTxt}.`);
    else sentences.push(id ? `${altTxt}.` : `${altTxt[0].toUpperCase()}${altTxt.slice(1)}.`);
  }

  // 4. Movers (derived by us from CMC listings)
  const g = input.topGainer && fin(input.topGainer.change24h) && input.topGainer.symbol ? input.topGainer : null;
  const l = input.topLoser && fin(input.topLoser.change24h) && input.topLoser.symbol ? input.topLoser : null;
  if (g || l) {
    if (id) {
      const head = "Pergerakan terbesar di 200 koin teratas (turunan dari listing CMC):";
      sentences.push(g && l ? `${head} ${g.symbol} naik ${abs(g.change24h, lang)}, sedangkan ${l.symbol} turun ${abs(l.change24h, lang)}.` : g ? `${head} ${g.symbol} naik ${abs(g.change24h, lang)}.` : `${head} ${l!.symbol} turun ${abs(l!.change24h, lang)}.`);
    } else {
      const head = "Biggest movers among the top 200 (derived from CMC listings):";
      sentences.push(g && l ? `${head} ${g.symbol} ${signed(g.change24h, lang)}, ${l.symbol} ${signed(l.change24h, lang)}.` : g ? `Biggest gainer among the top 200 (derived from CMC listings): ${g.symbol} ${signed(g.change24h, lang)}.` : `Biggest loser among the top 200 (derived from CMC listings): ${l!.symbol} ${signed(l!.change24h, lang)}.`);
    }
  }

  // "What changed since yesterday": only real change fields, and only worth a line when there are at least two.
  const parts: string[] = [];
  if (capChg != null) parts.push(id ? `kapitalisasi ${signed(capChg, lang)}` : `market cap ${signed(capChg, lang)}`);
  if (fin(input.volumeChange24h)) parts.push(id ? `volume ${signed(input.volumeChange24h, lang)}` : `volume ${signed(input.volumeChange24h, lang)}`);
  if (fin(input.btcDominanceChange24h)) parts.push(id ? `dominasi BTC ${pts(input.btcDominanceChange24h, lang)} poin` : `BTC dominance ${pts(input.btcDominanceChange24h, lang)} pts`);
  if (fin(input.cmc20Change24h)) parts.push(`CMC20 ${signed(input.cmc20Change24h, lang)}`);
  const change = parts.length >= 2 ? `${id ? "Dibanding kemarin" : "Since yesterday"}: ${parts.join(", ")}.` : null;

  const chips: BriefChip[] = [];
  if (capChg != null) chips.push({ key: "cap", label: id ? "Kap. pasar 24j" : "Mkt cap 24h", value: signed(capChg, lang), tone: toneOf(capChg) });
  if (fin(input.volume24h)) chips.push({ key: "vol", label: id ? "Volume 24j" : "Volume 24h", value: compactUsd(input.volume24h, lang), tone: toneOf(input.volumeChange24h) });
  if (fin(input.btcDominance)) chips.push({ key: "dom", label: id ? "Dominasi BTC" : "BTC dom.", value: `${plain(input.btcDominance, lang)}%`, tone: "neutral" });
  if (fg) chips.push({ key: "fg", label: "Fear & Greed", value: String(fg.value), tone: fg.value >= 55 ? "up" : fg.value <= 45 ? "down" : "flat" });
  if (alt != null) chips.push({ key: "alt", label: "Altcoin Season", value: `${alt}/100`, tone: "neutral" });
  if (fin(input.cmc20Change24h)) chips.push({ key: "c20", label: lang === "id" ? "CMC20 24j" : "CMC20 24h", value: signed(input.cmc20Change24h, lang), tone: toneOf(input.cmc20Change24h) });
  if (g) chips.push({ key: "gain", label: id ? "Naik terbesar" : "Top gainer", value: `${g.symbol} ${signed(g.change24h, lang)}`, tone: "up" });
  if (l) chips.push({ key: "lose", label: id ? "Turun terbesar" : "Top loser", value: `${l.symbol} ${signed(l.change24h, lang)}`, tone: "down" });

  return { sentences, change, chips, hasContent: sentences.length > 0 };
}

/** "07:15 WIB" (Asia/Jakarta, UTC+7). Empty string for a missing or invalid timestamp. */
export function fmtWib(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }).format(d)} WIB`;
}
