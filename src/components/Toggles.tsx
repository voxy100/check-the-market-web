"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function Toggles({ lang }: { lang: "en" | "id" }) {
  const router = useRouter();
  const [theme, setTheme] = useState<string>("light");
  useEffect(() => { setTheme(document.documentElement.dataset.theme || "light"); }, []);
  const flipTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    setTheme(next);
  };
  const setLang = (l: "en" | "id") => {
    document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <div className="toggles">
      <div className="seg" role="group" aria-label="Language">
        <button className={lang === "id" ? "on" : ""} onClick={() => setLang("id")} aria-pressed={lang === "id"}>ID</button>
        <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")} aria-pressed={lang === "en"}>EN</button>
      </div>
      <button className="icon-btn" onClick={flipTheme} aria-label="Toggle dark mode" title="Light / dark">{theme === "dark" ? "☀" : "☾"}</button>
    </div>
  );
}
