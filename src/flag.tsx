import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { LANG_NAMES, LANGS, setLang, useLang, type Lang } from "./i18n";

// Crisp 3:2 vector flags so every OS renders sharp national flags instead of letter fallbacks.
export function LangFlag({ lang, className = "h-4 w-6" }: { lang: Lang; className?: string }) {
  const cid = useId();
  return (
    <svg viewBox="0 0 24 16" aria-hidden="true" className={`shrink-0 overflow-hidden rounded-[3px] ${className}`}>
      <defs>
        <clipPath id={cid}>
          <rect width="24" height="16" rx="3" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${cid})`}>
        {lang === "en" ? (
          <>
            <rect width="24" height="16" fill="#012169" />
            <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
            <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.2" />
            <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="5.6" />
            <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="3.2" />
          </>
        ) : lang === "de" ? (
          <>
            <rect width="24" height="5.34" y="0" fill="#141416" />
            <rect width="24" height="5.34" y="5.34" fill="#DD0000" />
            <rect width="24" height="5.34" y="10.67" fill="#FFCE00" />
          </>
        ) : (
          <>
            <rect width="24" height="5.34" y="0" fill="#FFFFFF" />
            <rect width="24" height="5.34" y="5.34" fill="#0039A6" />
            <rect width="24" height="5.34" y="10.67" fill="#D52B1E" />
          </>
        )}
      </g>
      <rect x="0.25" y="0.25" width="23.5" height="15.5" rx="2.75" fill="none" stroke="rgba(128,128,128,0.32)" strokeWidth="0.5" />
    </svg>
  );
}

// Compact trigger + popover menu for the landing navigation bar and legal header.
export function LangMenu({ label, variant = "landing" }: { label: string; variant?: "landing" | "legal" }) {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    addEventListener("pointerdown", onDown);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerdown", onDown);
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  const legal = variant === "legal";
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={
          legal
            ? "press inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 text-white transition-colors hover:bg-white/[0.1]"
            : "press inline-flex h-[34px] items-center gap-1.5 rounded-lg bg-(--raise) px-2.5 text-ink shadow-[inset_0_0_0_1px_var(--ring)] transition-colors hover:bg-(--surface)"
        }
      >
        <LangFlag lang={lang} className="h-[14px] w-[21px] rounded-[2.5px]" />
        <span className="text-[11.5px] font-bold tracking-wide uppercase max-[440px]:hidden">{lang}</span>
        <ChevronDown size={13} className={`opacity-65 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={
            legal
              ? "absolute top-full right-0 z-50 mt-1.5 min-w-[168px] rounded-xl border border-white/12 bg-[#141416]/95 p-1 shadow-[0_14px_34px_-10px_rgb(0_0_0/0.6)] backdrop-blur-xl"
              : "absolute top-full right-0 z-50 mt-1.5 min-w-[168px] rounded-xl bg-(--win)/95 p-1 shadow-[0_14px_34px_-10px_rgb(0_0_0/0.45),inset_0_0_0_1px_var(--ring)] backdrop-blur-xl"
          }
        >
          {LANGS.map((l) => {
            const on = lang === l;
            return (
              <button
                key={l}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => {
                  setLang(l);
                  setOpen(false);
                }}
                className={
                  legal
                    ? `press flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${on ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"}`
                    : `press flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${on ? "bg-(--raise) text-ink" : "text-ink/75 hover:bg-(--raise)/70 hover:text-ink"}`
                }
              >
                <LangFlag lang={l} className="h-[15px] w-[22.5px] rounded-[3px] shadow-xs" />
                <span className="flex-1 text-left text-[13px] font-semibold">{LANG_NAMES[l]}</span>
                {on ? (
                  <Check size={14} strokeWidth={2.6} className={legal ? "text-white" : "text-(--a)"} />
                ) : (
                  <span className="font-mono text-[10.5px] uppercase opacity-45">{l}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
