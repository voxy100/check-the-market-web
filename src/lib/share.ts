import { MONTHS, fmtMoney, fmtPct, type Lang } from "./format";
import type { MonthCell, ReturnsTable } from "./returns";
import { SITE_URL } from "./site";

export interface MonthHighlight { label: string; pct: number }

export function bestAndWorstMonths(table: ReturnsTable, lang: Lang): { best: MonthHighlight | null; worst: MonthHighlight | null } {
  const cells = table.cells.filter((c) => !c.partial);
  if (!cells.length) return { best: null, worst: null };
  let best = cells[0], worst = cells[0];
  for (const c of cells) {
    if (c.ret > best.ret) best = c;
    if (c.ret < worst.ret) worst = c;
  }
  const label = (c: MonthCell) => `${MONTHS[lang][c.month - 1]} ${c.year}`;
  return { best: { label: label(best), pct: best.ret * 100 }, worst: { label: label(worst), pct: worst.ret * 100 } };
}

export function coinPageUrl(slugOrId: string | number): string {
  return `${SITE_URL}/coin/${slugOrId}`;
}

export function shareCardPath(id: string | number, lang: Lang, download = false, bg?: number): string {
  const q = new URLSearchParams({ lang });
  if (download) q.set("download", "1");
  if (bg != null) q.set("bg", String(bg));
  return `/api/card/${id}?${q.toString()}`;
}

export function buildShareText(opts: {
  lang: Lang; name: string; symbol: string; url: string;
  priceUsd: number | null; priceIdr: number | null;
  change24h: number | null; change7d: number | null;
  best: MonthHighlight | null; worst: MonthHighlight | null;
}): string {
  const L = opts.lang === "id";
  const usd = fmtMoney(opts.priceUsd, "USD", opts.lang);
  const idr = fmtMoney(opts.priceIdr, "IDR", opts.lang);
  const d24 = fmtPct(opts.change24h, opts.lang, 2);
  const d7 = fmtPct(opts.change7d, opts.lang, 2);
  const lines = [
    `${opts.name} (${opts.symbol}) — ${usd} / ${idr}`,
    `24h ${d24} · 7d ${d7}`,
  ];
  if (opts.best && opts.worst) {
    lines.push(
      L
        ? `Bulan terbaik: ${opts.best.label} ${fmtPct(opts.best.pct, "id", 1)} · terburuk: ${opts.worst.label} ${fmtPct(opts.worst.pct, "id", 1)}`
        : `Best month: ${opts.best.label} ${fmtPct(opts.best.pct, "en", 1)} · worst: ${opts.worst.label} ${fmtPct(opts.worst.pct, "en", 1)}`,
    );
  }
  lines.push(opts.url);
  lines.push(L ? "via Check The Market" : "via Check The Market");
  return lines.join("\n");
}

/** Prefill only. The user has to press Post; this never publishes. */
export function xIntentUrl(text: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
}
