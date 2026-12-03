import { NextResponse } from "next/server";
import { getLiveSnapshot } from "@/lib/overview";

export const dynamic = "force-dynamic";

/**
 * Shared live top-10. One upstream call per cache window (45 s in-memory per instance, plus CDN s-maxage=30), so any number of
 * visitors share it. CoinMarketCap itself refreshes this data about once a minute, so this is "near-live", not tick-by-tick.
 */
export async function GET() {
  const r = await getLiveSnapshot();
  if (!r) return NextResponse.json({ error: "upstream unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(r.snap, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } });
}
