"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/format";
import { shareCardPath, xIntentUrl, type MonthHighlight } from "@/lib/share";
import { SHARE_BG_COUNT, pickShareBg } from "@/lib/share-bg";

export function ShareCard(props: {
  lang: Lang;
  id: number;
  name: string;
  symbol: string;
  pageUrl: string;
  shareText: string;
  best: MonthHighlight | null;
  worst: MonthHighlight | null;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [bg, setBg] = useState<number | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("share") === "1") setOpen(true);
    setBg(pickShareBg());
  }, []);
  const L = (en: string, id: string) => (props.lang === "id" ? id : en);
  const preview = bg != null ? shareCardPath(props.id, props.lang, false, bg) : null;
  const download = bg != null ? shareCardPath(props.id, props.lang, true, bg) : "#";
  const intent = xIntentUrl(props.shareText);

  function shuffleBg() {
    setBg((cur) => {
      if (SHARE_BG_COUNT <= 1) return 1;
      let next = pickShareBg();
      let guard = 0;
      while (next === cur && guard < 8) {
        next = pickShareBg();
        guard += 1;
      }
      return next;
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(props.pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore; user can copy the URL from the field */
    }
  }

  return (
    <div className="share-wrap">
      <button type="button" className="btn share-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {L("Share card", "Kartu bagikan")}
      </button>
      {open && (
        <div className="share-panel" role="dialog" aria-label={L("Share card", "Kartu bagikan")}>
          {preview ? (
            <img className="share-preview" src={preview} alt={L(`Share card for ${props.name}`, `Kartu bagikan untuk ${props.name}`)} width={1200} height={675} />
          ) : (
            <div className="share-preview share-preview-pending" aria-hidden="true" />
          )}
          <div className="share-actions">
            <button type="button" className="btn" onClick={copyLink}>{copied ? L("Copied", "Tersalin") : L("Copy link", "Salin tautan")}</button>
            <a className="btn" href={download} download={`check-the-market-${props.symbol.toLowerCase()}.png`}>{L("Download", "Unduh")}</a>
            <button type="button" className="btn" onClick={shuffleBg} disabled={bg == null}>{L("New background", "Ganti latar")}</button>
            <a className="btn primary" href={intent} target="_blank" rel="noreferrer">{L("Post on X", "Posting di X")}</a>
          </div>
          <p className="small muted">{L("The X button opens a prefilled draft. You press Post. Check The Market never posts for you.", "Tombol X membuka draf yang sudah terisi. Kamu yang menekan Post. Check The Market tidak pernah memposting untukmu.")}</p>
        </div>
      )}
    </div>
  );
}
