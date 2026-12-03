import { NextResponse } from "next/server";
import { loadMap } from "@/lib/data";
import { searchAssets } from "@/lib/assets";

/** Converter picker search over the committed CMC map plus the fiat table. Zero credits per keystroke. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json({ q, results: searchAssets(loadMap().rows, q.slice(0, 64), 12) });
}
