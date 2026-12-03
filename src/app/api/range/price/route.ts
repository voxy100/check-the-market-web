import { NextResponse } from "next/server";
import { getPriceRange } from "@/lib/intraday";
import { loadMap } from "@/lib/data";
import { isShortRange, RANGE_SPEC } from "@/lib/ranges";
import { respond } from "../respond";

export const dynamic = "force-dynamic";

/** /api/range/price?id=1&r=24h|1w|1m. Only coin ids that exist in the CMC map are accepted (no arbitrary upstream calls). */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const r = u.get("r"), id = Number(u.get("id"));
  if (!isShortRange(r)) return NextResponse.json({ error: "r must be 24h, 1w or 1m" }, { status: 400 });
  if (!Number.isInteger(id) || !loadMap().rows.some((x) => x[0] === id)) return NextResponse.json({ error: "unknown coin id" }, { status: 404 });
  return respond(await getPriceRange(id, r), RANGE_SPEC[r].ttlSeconds);
}
