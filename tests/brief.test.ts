import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildBrief, fmtWib, toneOf, FLAT_PCT, type BriefInput } from "@/lib/brief";
import { parseGlobalMetrics } from "@/lib/market";

const visible = (b: ReturnType<typeof buildBrief>) => [...b.sentences, b.change ?? "", ...b.chips.map((c) => `${c.label} ${c.value}`)].join(" ");

const full: BriefInput = {
  marketCap: 3.21e12, marketCapChange24h: 1.8, volume24h: 1.9e11, volumeChange24h: 5.2,
  btcDominance: 58.2, btcDominanceChange24h: -0.15, ethDominance: 10.3,
  fearGreed: { value: 62, classification: "Greed" }, altSeasonIndex: 63, cmc20Change24h: 2.1,
  topGainer: { symbol: "STRK", change24h: 14.2 }, topLoser: { symbol: "ICNT", change24h: -9.5 },
};

describe("buildBrief EN", () => {
  const b = buildBrief(full, "en");
  it("writes the market, dominance, sentiment and mover sentences from real fields", () => {
    expect(b.sentences).toEqual([
      "The crypto market is up 1.8% in 24h to $3.21T.",
      "Bitcoin dominance is 58.2% (down 0.15 pts in 24h) and Ethereum's is 10.3%.",
      "Sentiment is Greed (62); the Altcoin Season Index reads 63/100 (neutral zone).",
      "Biggest movers among the top 200 (derived from CMC listings): STRK +14.2%, ICNT −9.5%.",
    ]);
  });
  it("adds a since-yesterday line only from change fields", () => {
    expect(b.change).toBe("Since yesterday: market cap +1.8%, volume +5.2%, BTC dominance −0.15 pts, CMC20 +2.1%.");
  });
  it("makes green/red chips", () => {
    const tone = Object.fromEntries(b.chips.map((c) => [c.key, c.tone]));
    expect(tone).toMatchObject({ cap: "up", vol: "up", fg: "up", c20: "up", gain: "up", lose: "down", dom: "neutral" });
    expect(b.chips.find((c) => c.key === "gain")?.value).toBe("STRK +14.2%");
  });
});

describe("buildBrief ID", () => {
  it("writes natural Indonesian with comma decimals", () => {
    const b = buildBrief({ ...full, marketCapChange24h: -8, fearGreed: { value: 7, classification: "Extreme fear" }, altSeasonIndex: 80 }, "id");
    expect(b.sentences[0]).toBe("Pasar kripto turun 8,0% dalam 24 jam menjadi $3,21T.");
    expect(b.sentences[1]).toBe("Dominasi Bitcoin ada di 58,2% (turun 0,15 poin dalam 24 jam), sedangkan Ethereum 10,3%.");
    expect(b.sentences[2]).toBe("Sentimen pasar: Ketakutan ekstrem (7); Indeks Altcoin Season di 80/100 (musim altcoin).");
    expect(b.sentences[3]).toBe("Pergerakan terbesar di 200 koin teratas (turunan dari listing CMC): STRK naik 14,2%, sedangkan ICNT turun 9,5%.");
    expect(b.change?.startsWith("Dibanding kemarin: kapitalisasi −8,0%")).toBe(true);
  });
  it("up and flat wording", () => {
    expect(buildBrief({ marketCap: 1e12, marketCapChange24h: 2 }, "id").sentences[0]).toBe("Pasar kripto naik 2,0% dalam 24 jam menjadi $1,00T.");
    expect(buildBrief({ marketCap: 1e12, marketCapChange24h: 0.1 }, "id").sentences[0]).toBe("Pasar kripto relatif stabil dalam 24 jam (+0,1%), kapitalisasi $1,00T.");
  });
});

describe("thresholds", () => {
  it("up / down / flat around the flat limit", () => {
    expect(toneOf(FLAT_PCT)).toBe("up");
    expect(toneOf(-FLAT_PCT)).toBe("down");
    expect(toneOf(FLAT_PCT - 0.01)).toBe("flat");
    expect(toneOf(-(FLAT_PCT - 0.01))).toBe("flat");
    expect(toneOf(0)).toBe("flat");
    expect(toneOf(null)).toBe("neutral");
    expect(toneOf(NaN)).toBe("neutral");
  });
  it("a flat market says little changed, not up or down", () => {
    const s = buildBrief({ marketCap: 2e12, marketCapChange24h: 0.2 }, "en").sentences[0];
    expect(s).toBe("The crypto market is little changed in 24h (+0.2%) at $2.00T.");
  });
  it("flat dominance move is called little changed", () => {
    expect(buildBrief({ btcDominance: 50, btcDominanceChange24h: 0.05 }, "en").sentences[0]).toBe("Bitcoin dominance is 50.0% (little changed in 24h).");
  });
  it("down market", () => {
    expect(buildBrief({ marketCap: 1.5e12, marketCapChange24h: -3.04 }, "en").sentences[0]).toBe("The crypto market is down 3.0% in 24h to $1.50T.");
  });
});

describe("missing data", () => {
  it("empty input has no content and no NaN", () => {
    const b = buildBrief({}, "en");
    expect(b).toEqual({ sentences: [], change: null, chips: [], hasContent: false });
  });
  it("skips what is missing and never prints NaN/undefined/null", () => {
    for (const lang of ["en", "id"] as const) {
      const b = buildBrief({ marketCap: NaN, marketCapChange24h: null, btcDominance: 55, fearGreed: { value: 40, classification: "Fear" }, topLoser: { symbol: "X", change24h: -4 } }, lang);
      expect(b.sentences).toHaveLength(3);
      expect(b.change).toBeNull();
      expect(visible(b)).not.toMatch(/NaN|undefined|null/);
    }
  });
  it("one change field is not enough for a since-yesterday line", () => {
    expect(buildBrief({ marketCap: 1e12, marketCapChange24h: 1 }, "en").change).toBeNull();
  });
  it("change without a market cap value still reads correctly", () => {
    expect(buildBrief({ marketCapChange24h: -2 }, "en").sentences[0]).toBe("The crypto market is down 2.0% in 24h.");
  });
  it("only a gainer, only Altcoin Season", () => {
    expect(buildBrief({ topGainer: { symbol: "A", change24h: 5 } }, "en").sentences[0]).toBe("Biggest gainer among the top 200 (derived from CMC listings): A +5.0%.");
    expect(buildBrief({ altSeasonIndex: 20 }, "en").sentences[0]).toBe("The Altcoin Season Index reads 20/100 (Bitcoin season).");
    expect(buildBrief({ altSeasonIndex: 20 }, "id").sentences[0]).toBe("Indeks Altcoin Season di 20/100 (musim Bitcoin).");
  });
  it("unknown Fear and Greed label is shown as returned", () => {
    expect(buildBrief({ fearGreed: { value: 50, classification: "Mystery" } }, "en").sentences[0]).toBe("Sentiment is Mystery (50).");
  });
});

describe("real fixture", () => {
  it("builds from the committed global-metrics payload; dominance change is in points (today - yesterday)", () => {
    const raw = JSON.parse(readFileSync("fixtures/live/v1-global-metrics-quotes-latest__convert=USD.json", "utf8")).response.data;
    expect(raw.btc_dominance - raw.btc_dominance_yesterday).toBeCloseTo(raw.btc_dominance_24h_percentage_change, 3);
    const g = parseGlobalMetrics(raw, "USD")!;
    const b = buildBrief({ marketCap: g.marketCap, marketCapChange24h: g.marketCapChange24h, volume24h: g.volume24h, volumeChange24h: g.volumeChange24h, btcDominance: g.btcDominance, btcDominanceChange24h: g.btcDominanceChange24h, ethDominance: g.ethDominance }, "en");
    expect(b.sentences.length).toBeGreaterThanOrEqual(2);
    expect(visible(b)).not.toMatch(/NaN|undefined|null/);
  });
});

describe("fmtWib", () => {
  it("shows Asia/Jakarta time", () => {
    expect(fmtWib("2026-12-03T17:15:44.000Z")).toBe("00:15 WIB");
    expect(fmtWib("2026-12-03T10:00:00Z")).toBe("17:00 WIB");
  });
  it("empty for missing or junk", () => {
    expect(fmtWib(null)).toBe("");
    expect(fmtWib("nope")).toBe("");
  });
});

describe("chip labels", () => {
  it("use 24j in Indonesian", () => {
    expect(buildBrief({ cmc20Change24h: 1 }, "id").chips[0].label).toBe("CMC20 24j");
    expect(buildBrief({ cmc20Change24h: 1 }, "en").chips[0].label).toBe("CMC20 24h");
  });
});
