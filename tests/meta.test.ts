import { describe, expect, it } from "vitest";
import { pageMetadata } from "@/lib/meta";
import { mapStats } from "@/lib/data";
import { resolveCoin } from "@/lib/search";
import { loadMap } from "@/lib/data";
import { DEMO_VIDEO_URL } from "@/lib/site";

describe("pageMetadata", () => {
  const m = pageMetadata({ title: "T — Check The Market", description: "D", path: "/judge" });
  it("sets title, description and canonical", () => {
    expect(m.title).toBe("T — Check The Market");
    expect(m.description).toBe("D");
    expect(m.alternates?.canonical).toBe("/judge");
  });
  it("repeats the static og image and the page title in openGraph and twitter", () => {
    expect((m.openGraph as any).title).toBe("T — Check The Market");
    expect((m.openGraph as any).images[0].url).toBe("/og.png");
    expect((m.twitter as any).images).toEqual(["/og.png"]);
  });
  it("can mark a page noindex", () => {
    expect(pageMetadata({ title: "x", description: "y", path: "/z", noindex: true }).robots).toEqual({ index: false, follow: true });
  });
});

describe("single sources for site facts", () => {
  it("mapStats is the size of the committed map", () => {
    const s = mapStats();
    expect(s.count).toBe(loadMap().rows.length);
    expect(s.count).toBeGreaterThan(7000);
  });
  it("demo video is the YouTube link Voxy gave", () => {
    expect(DEMO_VIDEO_URL).toBe("https://www.youtube.com/watch?v=nKqf1DAZHGM");
  });
  it("resolveCoin treats unknown and malformed segments as not found (no throw)", () => {
    const rows = loadMap().rows;
    expect(resolveCoin(rows, "unknownxyz")).toBeNull();
    expect(resolveCoin(rows, "%E0%A4%A")).toBeNull();
    expect(resolveCoin(rows, "btc")?.[2]).toBe("BTC");
  });
});
