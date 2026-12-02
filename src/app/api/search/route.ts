import { NextResponse } from "next/server";
import { loadMap } from "@/lib/data";
import { searchRows } from "@/lib/search";

/** Autocomplete over the committed CMC map (GET /v1/cryptocurrency/map, 7,700+ active coins). Zero credits per keystroke. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const map = loadMap();
  const results = searchRows(map.rows, q.slice(0, 64), 8).map(({ score, ...h }) => h);
  return NextResponse.json({ q, results, index: { source: "GET /v1/cryptocurrency/map?listing_status=active", generated_at: map.generated_at, size: map.rows.length } });
}
