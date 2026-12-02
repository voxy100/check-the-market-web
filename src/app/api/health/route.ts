import { NextResponse } from "next/server";
import { getKeyInfo } from "@/lib/coin";
import { hasKey } from "@/lib/cmc";

/** Health: is a key configured, and what does /v1/key/info say about plan and credits (0 credits). */
export async function GET() {
  if (!hasKey()) return NextResponse.json({ ok: true, mode: "fixtures", note: "No CMC_API_KEY set; serving committed fixtures." });
  const r = await getKeyInfo();
  return NextResponse.json({ ok: r.ok, mode: "live", plan: r.data?.plan ?? null, usage: r.data?.usage ?? null, receipt: { ...r.receipt, responsePreview: undefined } });
}
