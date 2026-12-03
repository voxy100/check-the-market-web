"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface Hit { id: number; name: string; symbol: string; slug: string; rank: number | null; platform: string | null }

export function SearchBox({ placeholder, big = false, compact = false, lang }: { placeholder: string; big?: boolean; compact?: boolean; lang: "en" | "id" }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!q.trim()) { setHits([]); return; }
    timer.current = setTimeout(async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const j = await res.json();
      setHits(j.results ?? []); setActive(0); setOpen(true);
    }, 120);
  }, [q]);

  const go = (h?: Hit) => {
    const target = h ?? hits[active];
    if (target) router.push(`/coin/${target.id}`);
    else if (q.trim()) router.push(`/coin/${encodeURIComponent(q.trim())}`);
    setOpen(false);
  };

  return (
    <div className={`search${big ? " big" : ""}${compact ? " compact" : ""}`} role="combobox" aria-expanded={open} aria-haspopup="listbox">
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <span className="search-icon" aria-hidden>⌕</span>
        <input
          aria-label={placeholder} placeholder={placeholder} value={q} autoComplete="off" spellCheck={false}
          onChange={(e) => setQ(e.target.value)} onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Escape") setOpen(false);
          }}
          data-testid={compact ? "header-search-input" : "search-input"}
        />
        <button type="submit" className="btn primary">{compact ? <span className="kbd" aria-hidden="true">↵</span> : null}<span className={compact ? "sr-only" : undefined}>{lang === "id" ? "Cari" : "Search"}</span></button>
      </form>
      {open && hits.length > 0 && (
        <ul className="hits" role="listbox">
          {hits.map((h, i) => (
            <li key={h.id} role="option" aria-selected={i === active} className={i === active ? "active" : ""} onMouseDown={() => go(h)} onMouseEnter={() => setActive(i)}>
              <img src={`https://s2.coinmarketcap.com/static/img/coins/64x64/${h.id}.png`} alt="" width={22} height={22} loading="lazy" />
              <span className="hit-name">{h.name}</span>
              <span className="hit-sym">{h.symbol}</span>
              {h.platform && <span className="hit-plat">{h.platform}</span>}
              <span className="hit-rank">{h.rank ? `#${h.rank}` : ""}</span>
              <span className="hit-id">ID {h.id}</span>
            </li>
          ))}
        </ul>
      )}
      {open && q.trim() && hits.length === 0 && <div className="hits empty">{lang === "id" ? "Tidak ada koin aktif yang cocok di peta CMC." : "No active coin in the CMC map matches."}</div>}
    </div>
  );
}
