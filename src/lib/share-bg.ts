export const SHARE_BG_COUNT = 16 as const;

export function clampShareBg(n: number): number {
  return Math.min(SHARE_BG_COUNT, Math.max(1, Math.trunc(n)));
}

/**
 * Parse `?bg=1..16`. Out-of-range numbers are clamped to 1..16.
 * Missing, empty, or non-numeric values return null so the caller can pick at random.
 */
export function parseShareBg(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return clampShareBg(n);
}

/** Pin a parsed `bg` value, or pick a random background in 1..16. */
export function pickShareBg(raw?: string | null): number {
  return parseShareBg(raw) ?? (1 + Math.floor(Math.random() * SHARE_BG_COUNT));
}

export function shareBgFileName(n: number): string {
  return `${String(clampShareBg(n)).padStart(2, "0")}.jpg`;
}
