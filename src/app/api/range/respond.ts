import { NextResponse } from "next/server";
import type { SeriesResult } from "@/lib/intraday";

/** JSON for the chart components. Receipt is trimmed to the public fields (never headers, never the key). */
export function respond<T>(s: SeriesResult<T>, ttlSeconds: number) {
  const body = {
    points: s.points, fetchedAt: s.fetchedAt, stale: s.stale, interval: s.interval, credits: s.credits, unavailable: s.unavailable,
    receipt: s.receipt ? { id: s.receipt.id, endpoint: s.receipt.endpoint, params: s.receipt.params, curl: s.receipt.curl, fetchedAt: s.receipt.fetchedAt, creditCount: s.receipt.creditCount } : null,
  };
  const ok = s.unavailable == null;
  return NextResponse.json(body, { status: ok ? 200 : 503, headers: { "Cache-Control": ok ? `public, s-maxage=${Math.min(ttlSeconds, 900)}, stale-while-revalidate=60` : "no-store" } });
}
