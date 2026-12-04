import type { Receipt } from "@/lib/cmc";
import type { Lang } from "@/lib/format";
import { buildBrief, fmtWib, type BriefInput } from "@/lib/brief";
import { Evidence } from "./Evidence";

/**
 * Daily market brief: 2-4 sentences generated on the server from numbers the page already fetched (see lib/brief.ts).
 * No extra CoinMarketCap requests; the receipts shown are the ones that produced the numbers.
 */
export function MarketBrief({ lang, input, updatedIso, receipts }: { lang: Lang; input: BriefInput; updatedIso: string | null; receipts: (Receipt | null | undefined)[] }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const brief = buildBrief(input, lang);
  if (!brief.hasContent) return null;
  const wib = fmtWib(updatedIso);
  return (
    <section className="span-12 glass pcard brief" id="brief" aria-labelledby="brief-title">
      <div className="pcard-head">
        <h3 id="brief-title">{L("Market brief", "Ringkasan pasar")}</h3>
        <span className="brief-meta">
          <span className="ptag">{L("auto-generated", "dibuat otomatis")}</span>
          {wib && <time className="brief-stamp num" dateTime={updatedIso ?? undefined} title={updatedIso ?? undefined}>{L("Updated", "Diperbarui")} {wib}</time>}
        </span>
      </div>
      <div className="brief-body">
        <div className="brief-text">
          <p className="brief-lead">{brief.sentences.join(" ")}</p>
          {brief.change && <p className="brief-change num">{brief.change}</p>}
        </div>
        {brief.chips.length > 0 && (
          <ul className="brief-chips" aria-label={L("Key numbers", "Angka kunci")}>
            {brief.chips.map((c) => (
              <li key={c.key} className={`bchip ${c.tone}`}><span>{c.label}</span><b className="num">{c.value}</b></li>
            ))}
          </ul>
        )}
      </div>
      <p className="brief-src tiny muted">
        {L("Sources: CMC global-metrics, fear-and-greed, Altcoin Season and CMC20 indexes; movers are derived by us from CMC listings (top 200). Written by a template from these numbers, not by a person or a model. Not financial advice.", "Sumber: global-metrics, fear-and-greed, indeks Altcoin Season dan CMC20 dari CMC; mover dihitung sendiri dari listing CMC (200 teratas). Ditulis otomatis dari angka-angka ini oleh template, bukan oleh orang atau model. Bukan nasihat keuangan.")}
      </p>
      <Evidence receipts={receipts} lang={lang} />
    </section>
  );
}
