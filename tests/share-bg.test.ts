import { describe, it, expect } from "vitest";
import { SHARE_BG_COUNT, clampShareBg, parseShareBg, pickShareBg } from "@/lib/share-bg";
import { shareCardPath } from "@/lib/share";

describe("share background param", () => {
  it("parses and clamps bg query values", () => {
    expect(parseShareBg("1")).toBe(1);
    expect(parseShareBg("16")).toBe(16);
    expect(parseShareBg("08")).toBe(8);
    expect(parseShareBg(" 12 ")).toBe(12);
    expect(parseShareBg("0")).toBe(1);
    expect(parseShareBg("-3")).toBe(1);
    expect(parseShareBg("17")).toBe(16);
    expect(parseShareBg("99")).toBe(16);
    expect(parseShareBg("1.9")).toBe(1);
    expect(parseShareBg("")).toBeNull();
    expect(parseShareBg(null)).toBeNull();
    expect(parseShareBg(undefined)).toBeNull();
    expect(parseShareBg("abc")).toBeNull();
    expect(clampShareBg(0)).toBe(1);
    expect(clampShareBg(SHARE_BG_COUNT + 5)).toBe(SHARE_BG_COUNT);
  });

  it("pickShareBg pins a valid value and otherwise returns 1..16", () => {
    expect(pickShareBg("4")).toBe(4);
    expect(pickShareBg("0")).toBe(1);
    expect(pickShareBg("abc")).toBeGreaterThanOrEqual(1);
    expect(pickShareBg("abc")).toBeLessThanOrEqual(SHARE_BG_COUNT);
    const seen = new Set(Array.from({ length: 80 }, () => pickShareBg()));
    for (const n of seen) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(SHARE_BG_COUNT);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("pins bg on the share card path when a background is chosen", () => {
    expect(shareCardPath(1, "en", false, 7)).toBe("/api/card/1?lang=en&bg=7");
    expect(shareCardPath(1, "en", true, 7)).toBe("/api/card/1?lang=en&download=1&bg=7");
  });
});
