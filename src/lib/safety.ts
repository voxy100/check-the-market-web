/** Native-coin sentinels used by CMC for ETH etc. — not a real contract to scan. */
const SENTINEL = /^(0x)?e{40}$/i;

export interface TokenContract {
  address: string;
  platformName: string;
  platformSlug: string;
  platformId?: number | string;
}

export function isSentinelAddress(addr: string | null | undefined): boolean {
  return !addr || SENTINEL.test(addr.trim());
}

function slugifyPlatform(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "-");
}

/** Prefer the primary platform.token_address from /v2/cryptocurrency/info. */
export function primaryContract(info: any): TokenContract | null {
  if (!info) return null;
  // Native coins list bridged/wrapped contracts under contract_address; those are not "the" coin's contract.
  const selfId = info.platform?.id != null ? Number(info.platform.id) : NaN;
  if (info.category === "coin" && Number(info.id) === selfId) return null;
  const plat = info.platform;
  const addr = typeof plat?.token_address === "string" ? plat.token_address.trim() : "";
  if (addr && !isSentinelAddress(addr)) {
    const name = String(plat.name ?? plat.slug ?? "").trim();
    const slug = String(plat.slug ?? slugifyPlatform(name) ?? "").trim();
    if (slug) return { address: addr, platformName: name || slug, platformSlug: slug, platformId: plat.id };
  }
  const list = Array.isArray(info.contract_address) ? info.contract_address : [];
  for (const row of list) {
    const a = String(row?.contract_address ?? row?.address ?? "").trim();
    if (!a || isSentinelAddress(a)) continue;
    const p = row.platform ?? {};
    const name = String(p.name ?? p.slug ?? "").trim();
    const slug = String(p.slug ?? slugifyPlatform(name)).trim();
    if (slug) return { address: a, platformName: name || slug, platformSlug: slug, platformId: p.id ?? p.coin_id };
  }
  return null;
}

/**
 * Native coins (BTC, ETH, …) are category "coin" whose platform is themselves,
 * or have only a sentinel address. Bridged/wrapped contracts listed under ETH
 * are not scanned as "the" Ethereum contract.
 */
export function isNativeCoin(info: any): boolean {
  if (!info) return false;
  const platId = info.platform?.id != null ? Number(info.platform.id) : NaN;
  if (info.category === "coin" && Number(info.id) === platId) return true;
  if (info.category === "coin" && !primaryContract(info)) return true;
  return false;
}

export type SafetyStatus = "native" | "no-contract" | "no-data" | "ok";

export interface SafetyFlag { key: string; label: string; value: string }
export interface SafetyItem { code: string; riskCode: string | null; level: string | null; hit: boolean; group: string | null; description: string | null }
export interface Lookalike {
  name: string;
  symbol: string;
  address: string;
  platform: string;
  cmcId: number | null;
}

export interface SafetyReport {
  status: SafetyStatus;
  verdict: string | null; // CMC securityLevel, or null when we must not invent one
  categoryLevel: string | null;
  flags: SafetyFlag[];
  hits: SafetyItem[];
  items: SafetyItem[];
  tags: string[];
  lookalikes: Lookalike[];
  warnings: string[]; // raw scam/lookalike warnings taken from the API
  source: string | null;
  buyTax: string | null;
  sellTax: string | null;
  contract: TokenContract | null;
}

function prettifyLevel(level: string): string {
  const s = level.trim();
  if (!s) return s;
  return s.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());
}

const LOOKALIKE_RE = /look[- ]?alike|impersonat|similar.?name|fake.?token|scam|airdrop_scam|imitation/i;

export function parseSecurity(data: any, contract: TokenContract | null, searchData?: any): SafetyReport {
  const empty = (status: SafetyStatus, extra: Partial<SafetyReport> = {}): SafetyReport => ({
    status, verdict: null, categoryLevel: null, flags: [], hits: [], items: [], tags: [], lookalikes: [], warnings: [], source: null, buyTax: null, sellTax: null, contract, ...extra,
  });
  const lookalikes = lookalikesFromSearch(searchData, contract?.address ?? null);
  if (!contract) return empty("no-contract", { lookalikes });
  const rows: any[] = Array.isArray(data) ? data : data ? [data] : [];
  const want = contract.address.toLowerCase();
  const row = rows.find((r) => String(r?.tokenContractAddress ?? r?.address ?? "").toLowerCase() === want) ?? rows[0];
  if (!row || typeof row !== "object") return empty("no-data", { lookalikes });
  if (row.exist === false) return empty("no-data", { lookalikes });
  const level = typeof row.securityLevel === "string" ? row.securityLevel.trim() : "";
  if (!level) return empty("no-data", { lookalikes });

  const extra = row.extra && typeof row.extra === "object" ? row.extra : {};
  const items: SafetyItem[] = (Array.isArray(row.securityItems) ? row.securityItems : []).map((it: any) => ({
    code: String(it?.code ?? ""),
    riskCode: it?.riskCode != null ? String(it.riskCode) : null,
    level: it?.riskyLevel != null ? String(it.riskyLevel) : null,
    hit: Boolean(it?.isHit),
    group: it?.groupId != null ? String(it.groupId) : null,
    description: it?.des != null ? String(it.des) : null,
  }));
  const flags: SafetyFlag[] = [];
  const evm = row.evmDisplay && typeof row.evmDisplay === "object" ? row.evmDisplay : {};
  const sol = row.solanaDisplay && typeof row.solanaDisplay === "object" ? row.solanaDisplay : {};
  const display = Object.keys(evm).length ? evm : sol;
  const labelMap: Record<string, string> = {
    honeypotStatus: "Honeypot",
    unverifiedContractStatus: "Unverified contract",
    mintableStatus: "Mintable",
    freezableStatus: "Freezable",
    rugPullStatus: "Rug-pull",
    fakeTokenStatus: "Fake token",
  };
  for (const [k, lab] of Object.entries(labelMap)) {
    if (display[k] != null && String(display[k]).trim() !== "") flags.push({ key: k, label: lab, value: String(display[k]) });
  }
  const tags = (Array.isArray(row.tags) ? row.tags : []).map((x: any) => String(x)).filter(Boolean);
  const warnings: string[] = [];
  for (const t of tags) if (LOOKALIKE_RE.test(t)) warnings.push(t);
  for (const it of items) {
    if (it.hit && (LOOKALIKE_RE.test(it.code) || LOOKALIKE_RE.test(it.riskCode ?? "") || LOOKALIKE_RE.test(it.description ?? ""))) {
      warnings.push(it.code || it.riskCode || "flagged");
    }
  }
  const fake = flags.find((f) => f.key === "fakeTokenStatus");
  if (fake && !/^(unknown|no|genuine|safe|false)$/i.test(fake.value)) warnings.push(`fakeTokenStatus: ${fake.value}`);
  if (extra.isFlaggedByVendor === true) warnings.push("Flagged by vendor (isFlaggedByVendor)");
  if (extra.isReported === true) warnings.push("Reported (isReported)");
  if (lookalikes.length) warnings.push(`CMC DEX search also returned ${lookalikes.length} other token${lookalikes.length === 1 ? "" : "s"} with this symbol`);

  return {
    status: "ok",
    verdict: prettifyLevel(level),
    categoryLevel: row.categoryLevel ? prettifyLevel(String(row.categoryLevel)) : null,
    flags,
    hits: items.filter((i) => i.hit),
    items,
    tags,
    lookalikes,
    warnings,
    source: extra.source != null ? String(extra.source) : null,
    buyTax: extra.buyTax != null ? String(extra.buyTax) : null,
    sellTax: extra.sellTax != null ? String(extra.sellTax) : null,
    contract,
  };
}

export function lookalikesFromSearch(data: any, primaryAddress: string | null): Lookalike[] {
  const list: any[] = Array.isArray(data?.tks) ? data.tks : Array.isArray(data) ? data : [];
  const want = primaryAddress?.toLowerCase() ?? "";
  const out: Lookalike[] = [];
  const seen = new Set<string>();
  for (const t of list) {
    const address = String(t?.addr ?? t?.address ?? "").trim();
    if (!address) continue;
    const key = `${address.toLowerCase()}|${String(t?.plt ?? t?.platform ?? "")}`;
    if (want && address.toLowerCase() === want) continue; // the same contract we scanned
    if (seen.has(key)) continue;
    seen.add(key);
    const cid = Number(t?.cid ?? t?.id);
    out.push({
      name: String(t?.n ?? t?.name ?? ""),
      symbol: String(t?.s ?? t?.sym ?? t?.symbol ?? ""),
      address,
      platform: String(t?.plt ?? t?.platform ?? t?.pdex ?? ""),
      cmcId: Number.isFinite(cid) && cid > 0 ? cid : null,
    });
  }
  return out;
}

export function securityEndpointParams(contract: TokenContract) {
  return { platformName: contract.platformSlug, address: contract.address.toLowerCase() };
}
