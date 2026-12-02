import { NextResponse } from "next/server";
import { parseConversion } from "@/lib/convert";
import { loadMap } from "@/lib/data";
import { resolveAsset } from "@/lib/resolve";
import { convert } from "@/lib/coin";

/** Converter: "2 BTC to IDR", "1jt IDR ke ETH", "3 ETH to BTC". Backed by GET /v2/tools/price-conversion (1 credit, cached 5 min). */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const q = sp.get("q") ?? `${sp.get("amount") ?? ""} ${sp.get("from") ?? ""} to ${sp.get("to") ?? ""}`;
  const parsed = parseConversion(q.slice(0, 80));
  if (!parsed) return NextResponse.json({ ok: false, error: "Could not read that. Try \"2 BTC to IDR\" or \"1jt IDR ke ETH\"." }, { status: 400 });
  const rows = loadMap().rows;
  const from = resolveAsset(rows, parsed.from);
  const to = resolveAsset(rows, parsed.to);
  if (!from || !to) return NextResponse.json({ ok: false, error: `Unknown asset: ${!from ? parsed.from : parsed.to}` }, { status: 404 });
  if (from.id === to.id && from.kind === to.kind) return NextResponse.json({ ok: true, amount: parsed.amount, from, to, result: parsed.amount });
  const r = await convert(parsed.amount, from.id, to.kind === "fiat" ? { symbol: to.symbol } : { id: to.id });
  if (r.receipt.fixture && !r.ok) return NextResponse.json({ ok: false, error: "Fixture mode (no CMC_API_KEY): only the committed examples work, e.g. \"2 BTC to IDR\", \"1jt IDR to ETH\", \"10 SOL to BTC\", \"500 USD to IDR\".", receipt: r.receipt }, { status: 503 });
  if (!r.ok || r.result == null) return NextResponse.json({ ok: false, error: `CoinMarketCap refused the conversion (HTTP ${r.receipt.httpStatus}, ${r.receipt.errorMessage ?? "no message"})`, receipt: r.receipt }, { status: 502 });
  return NextResponse.json({ ok: true, amount: parsed.amount, from, to, result: r.result, lastUpdated: r.lastUpdated, receipt: r.receipt });
}
