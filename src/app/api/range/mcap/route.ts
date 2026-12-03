import { NextResponse } from "next/server";
import { getMcapRange } from "@/lib/intraday";
import { isShortRange, RANGE_SPEC } from "@/lib/ranges";
import { respond } from "../respond";

export const dynamic = "force-dynamic";

/** /api/range/mcap?r=24h|1w. Shared server cache per range (15 min / 1 h), plus the CDN. See docs/CREDITS.md. */
export async function GET(req: Request) {
  const r = new URL(req.url).searchParams.get("r");
  if (!isShortRange(r)) return NextResponse.json({ error: "r must be 24h, 1w or 1m" }, { status: 400 });
  return respond(await getMcapRange(r), RANGE_SPEC[r].ttlSeconds);
}
