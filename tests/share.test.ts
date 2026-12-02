import { describe, it, expect } from "vitest";
import { loadArchive } from "@/lib/data";
import { computeMonthlyReturns } from "@/lib/returns";
import { bestAndWorstMonths, buildShareText, coinPageUrl, shareCardPath, xIntentUrl } from "@/lib/share";

describe("bestAndWorstMonths", () => {
  it("picks complete months only from the BTC archive", () => {
    const a = loadArchive(1)!;
    const { best, worst } = bestAndWorstMonths(computeMonthlyReturns(a.points as any), "en");
    expect(best && worst).toBeTruthy();
    expect(best!.pct).toBeGreaterThan(worst!.pct);
    expect(best!.label).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
    // current (partial) month must not win
    const now = new Date();
    const thisMonth = `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][now.getUTCMonth()]} ${now.getUTCFullYear()}`;
    if (best!.label === thisMonth) throw new Error("best month should not be the partial current month");
  });
  it("returns nulls when there are no complete months", () => {
    expect(bestAndWorstMonths({ cells: [], years: [], byMonth: [], byYear: [] }, "en")).toEqual({ best: null, worst: null });
  });
});

describe("share text and links", () => {
  it("builds a prefilled post that includes prices, the site URL, and does not auto-post", () => {
    const url = coinPageUrl("pepe");
    expect(url).toBe("https://www.checkthemarket.xyz/coin/pepe");
    const text = buildShareText({
      lang: "en", name: "Pepe", symbol: "PEPE", url,
      priceUsd: 0.00000345, priceIdr: 57, change24h: -2.8, change7d: 1.1,
      best: { label: "May 2023", pct: 200 }, worst: { label: "Jun 2023", pct: -50 },
    });
    expect(text).toContain("PEPE");
    expect(text).toContain("https://www.checkthemarket.xyz/coin/pepe");
    expect(text).toContain("Best month: May 2023");
    expect(text).toContain("via Check The Market");
    const intent = xIntentUrl(text);
    expect(intent.startsWith("https://x.com/intent/tweet?text=")).toBe(true);
    expect(intent).not.toContain("https://api.x.com");
  });
  it("points the card image at /api/card/:id", () => {
    expect(shareCardPath(24478, "id", true)).toBe("/api/card/24478?lang=id&download=1");
  });
});
