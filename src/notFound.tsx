import { useEffect } from "react";
import { Logo } from "./done";
import { LangMenu } from "./flag";
import { useT } from "./i18n";

// Unknown web routes (e.g. /askdlaks) render here while worker/index.ts serves HTTP 404 + noindex.
export default function NotFound() {
  const t = useT();
  useEffect(() => {
    document.title = t("notFound.pageTitle");
  }, [t]);
  return (
    <main className="dark grid h-dvh overflow-y-auto bg-[#0b0b0c] px-[clamp(24px,6vw,88px)] py-10 text-white select-text [color-scheme:dark]">
      <div className="mx-auto flex w-full max-w-[680px] flex-col justify-between">
        <header className="flex items-center justify-between gap-4">
          <a href="/" aria-label={t("notFound.backHome")} className="inline-flex items-center gap-2.5 text-white/85 transition-colors hover:text-white">
            <Logo className="size-8" />
            <span className="text-[15px] font-bold tracking-[-0.02em]">Mixtape</span>
          </a>
          <LangMenu label={t("notFound.switchLanguage")} variant="legal" />
        </header>

        <section className="my-auto py-16 animate-[rise_600ms_var(--ease-out)_both]">
          <p className="font-mono text-[13px] font-bold tracking-[0.14em] text-[#ff6b00] uppercase">{t("notFound.label")}</p>
          <h1 className="mt-3 text-[clamp(44px,7vw,76px)] leading-[0.94] font-black tracking-[-0.045em]">{t("notFound.title")}</h1>
          <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-white/60">{t("notFound.body")}</p>
          <p className="mt-5 inline-block max-w-full truncate rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[12.5px] text-white/55">
            {location.pathname}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="/"
              className="press inline-flex h-11 items-center rounded-[10px] bg-[#ff6b00] px-5 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#eb6300] active:bg-[#d95b00]"
            >
              {t("notFound.backHome")}
            </a>
            <a
              href="/app"
              className="press inline-flex h-11 items-center rounded-[10px] border border-white/12 bg-white/[0.05] px-5 text-[14.5px] font-semibold text-white/85 transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              {t("notFound.openWeb")}
            </a>
          </div>
        </section>

        <footer className="flex flex-wrap items-center gap-5 text-[13px] text-white/40">
          <a href="/privacy" className="transition-colors hover:text-white/75">Privacy</a>
          <a href="/terms" className="transition-colors hover:text-white/75">Terms</a>
        </footer>
      </div>
    </main>
  );
}
