import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function walk(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
}

describe("curated events", () => {
  for (const f of readdirSync("data/events")) {
    const doc = JSON.parse(readFileSync(path.join("data/events", f), "utf8"));
    it(`${f}: every event has a date, both languages, an https source and a status`, () => {
      for (const e of doc.events) {
        expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(e.title.en && e.title.id && e.desc.en && e.desc.id).toBeTruthy();
        expect(e.source).toMatch(/^https:\/\//);
        expect(e.status).toBe("confirmed");
      }
      for (const u of doc.upcoming) {
        expect(["confirmed", "unconfirmed", "estimate"]).toContain(u.status);
        expect(u.source).toMatch(/^https:\/\//);
        if (u.status !== "confirmed") expect(u.date ?? null).toBeNull(); // no invented future dates
      }
    });
  }
});

describe("no secrets committed", () => {
  it("no 32-hex token (CMC key shape) in data/, fixtures/, docs/, src/", () => {
    const re = /(?<![0-9a-fA-F])[0-9a-f]{32}(?![0-9a-fA-F])/;
    const offenders = ["data", "fixtures", "docs", "src"].flatMap((d) => walk(d)).filter((f) => !f.endsWith(".png") && re.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
