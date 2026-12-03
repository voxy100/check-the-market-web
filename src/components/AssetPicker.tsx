"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fiatAssets, POPULAR_COINS, type PickAsset } from "@/lib/assets";
import { FIATS } from "@/lib/convert";

const logo = (id: number) => `https://s2.coinmarketcap.com/static/img/coins/64x64/${id}.png`;

export function AssetIcon({ a, size = 22 }: { a: Pick<PickAsset, "kind" | "id" | "symbol">; size?: number }) {
  if (a.kind === "fiat") return <span className="asset-fiat" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">{FIATS[a.symbol]?.sign ?? a.symbol.slice(0, 1)}</span>;
  return <img src={logo(a.id)} alt="" width={size} height={size} loading="lazy" className="asset-logo" />;
}

type Row = { type: "head"; label: string } | { type: "item"; a: PickAsset };

/** Searchable coin/fiat dropdown (combobox). Popular coins and fiat first; typing searches the committed CMC map. */
export function AssetPicker({ value, onPick, label, lang }: { value: { symbol: string; kind?: "fiat" | "coin"; id?: number } | null; onPick: (a: PickAsset) => void; label: string; lang: "en" | "id" }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PickAsset[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const popular = useMemo<PickAsset[]>(() => POPULAR_COINS.map((c) => ({ kind: "coin" as const, ...c, token: c.symbol })), []);
  const fiats = useMemo(() => fiatAssets(), []);
  const rows: Row[] = useMemo(() => {
    if (q.trim()) return (found ?? []).map((a) => ({ type: "item" as const, a }));
    return [
      { type: "head", label: L("Popular coins", "Koin populer") }, ...popular.map((a) => ({ type: "item" as const, a })),
      { type: "head", label: L("Fiat currencies", "Mata uang fiat") }, ...fiats.map((a) => ({ type: "item" as const, a })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, found, popular, fiats, lang]);
  const items = rows.filter((r): r is Extract<Row, { type: "item" }> => r.type === "item");

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onDoc = (e: MouseEvent | TouchEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc); document.addEventListener("touchstart", onDoc);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("touchstart", onDoc); };
  }, [open]);

  useEffect(() => {
    if (!open || !q.trim()) { setFound(null); setBusy(false); return; }
    setBusy(true);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/assets?q=${encodeURIComponent(q)}`, { signal: ctl.signal });
        const j = await res.json();
        setFound(j.results ?? []); setActive(0);
      } catch { /* aborted or offline: keep what we have */ }
      setBusy(false);
    }, 120);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, open]);

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [active, rows]);

  const close = (focusBtn = true) => { setOpen(false); setQ(""); setFound(null); if (focusBtn) btn.current?.focus(); };
  const pick = (a?: PickAsset) => { if (!a) return; onPick(a); close(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(Math.max(items.length - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(items[active]?.a); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close(false);
  };
  const optId = (i: number) => `${uid}-opt-${i}`;
  let n = -1;
  return (
    <div className="asset-picker" ref={root}>
      <button type="button" ref={btn} className="asset-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${value?.symbol ?? L("choose", "pilih")}`}
        onClick={() => { setOpen((o) => !o); setActive(0); }}
        onKeyDown={(e) => { if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) { e.preventDefault(); setOpen(true); setActive(0); } }}
        data-testid={`picker-${label.toLowerCase().replace(/\s+/g, "-")}`}>
        {value ? (<>
          {value.kind && value.id != null ? <AssetIcon a={{ kind: value.kind, id: value.id, symbol: value.symbol }} size={20} /> : <span className="asset-fiat" aria-hidden="true">{FIATS[value.symbol.toUpperCase()]?.sign ?? value.symbol.slice(0, 1)}</span>}
          <b>{value.symbol.toUpperCase()}</b>
        </>) : <span className="muted">{L("Choose", "Pilih")}</span>}
        <span className="asset-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <>
          <div className="asset-backdrop" aria-hidden="true" onClick={() => close()} />
          <div className="asset-pop" role="dialog" aria-label={label}>
            <div className="asset-search">
              <span aria-hidden="true">⌕</span>
              <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} autoComplete="off" autoCorrect="off" spellCheck={false}
                placeholder={L("Search name, $ticker or CMC ID", "Cari nama, $ticker, atau ID CMC")} aria-label={L("Search coins", "Cari koin")}
                role="combobox" aria-expanded="true" aria-controls={`${uid}-list`} aria-autocomplete="list" aria-activedescendant={items[active] ? optId(active) : undefined} data-testid="picker-search" />
              <button type="button" className="asset-close" onClick={() => close()} aria-label={L("Close", "Tutup")}>✕</button>
            </div>
            <ul id={`${uid}-list`} ref={list} className="asset-list" role="listbox" aria-label={label}>
              {rows.map((r, k) => r.type === "head"
                ? <li key={`h${k}`} className="asset-head" role="presentation">{r.label}</li>
                : (() => { n += 1; const i = n; const a = r.a; return (
                  <li key={`${a.kind}-${a.id}`} id={optId(i)} role="option" aria-selected={i === active} className={i === active ? "active" : ""}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => pick(a)} onMouseEnter={() => setActive(i)}>
                    <AssetIcon a={a} />
                    <span className="asset-name">{a.name}</span>
                    <span className="asset-sym">{a.symbol}</span>
                    <span className="asset-meta muted">{a.kind === "fiat" ? L("Fiat", "Fiat") : a.rank ? `#${a.rank}` : `ID ${a.id}`}</span>
                  </li>); })())}
              {q.trim() && !busy && items.length === 0 && <li className="asset-empty" role="presentation">{L("No coin or currency matches.", "Tidak ada koin atau mata uang yang cocok.")}</li>}
              {busy && items.length === 0 && <li className="asset-empty" role="presentation">…</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
