import { useEffect } from "react";
import { LangMenu } from "./flag";
import { useLang } from "./i18n";
import { LEGAL, LEGAL_UI, type LegalPath } from "./locales/legal";

// The website's privacy policy and terms of use (mixtaped.tech/privacy and /terms), drawn without the app
// like done.tsx. Written from what Mixtape actually does: change them when that changes, and the date.
const PATHS: LegalPath[] = ["/privacy", "/terms"];
export const isLegal = (path: string) => (PATHS as string[]).includes(path.replace(/\/$/, ""));

export default function Legal() {
  const lang = useLang();
  const path = location.pathname.replace(/\/$/, "") as LegalPath;
  const ui = LEGAL_UI[lang], pages = LEGAL[lang];
  const { title, short, sections } = pages[path];
  useEffect(() => {
    document.title = `${title} · Mixtape`;
  }, [title]);
  return (
    // Scrolls itself: the app's body never does (index.css). And its text can be selected, unlike the app's.
    <main className="dark h-dvh overflow-y-auto bg-[#0b0b0c] select-text px-[clamp(20px,6vw,88px)] pt-[clamp(40px,8vw,96px)] pb-24 text-white [color-scheme:dark]">
      <div className="mx-auto max-w-[1080px] animate-[rise_600ms_var(--ease-out)_both]">
        <nav className="mb-14 flex flex-wrap items-center gap-6 text-[15px] font-semibold">
          <a href="/" className="mr-auto"><img src="/favicon.svg" alt="Mixtape" className="size-9" /></a>
          {PATHS.map((to) => <a key={to} href={to} aria-current={to === path ? "page" : undefined} className="text-white/45 transition-colors hover:text-white aria-[current=page]:text-white">{pages[to].title}</a>)}
          <LangMenu label={ui.switchLanguage} variant="legal" />
        </nav>
        <h1 className="text-[clamp(48px,8vw,104px)] leading-[0.9] font-black tracking-[-0.05em]">{title}</h1>
        <p className="mt-5 text-[15px] text-white/45">{ui.updatedPrefix} {ui.updatedDate}</p>
        {ui.governingNote && <p className="mt-1.5 text-[13px] text-white/40">{ui.governingNote}</p>}

        <div className="mt-14 grid gap-14 lg:grid-cols-[200px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-10 lg:self-start">
            <ol className="flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-white/45 lg:flex-col">
              {sections.map(([id, heading]) => <li key={id}><a href={`#${id}`} className="transition-colors hover:text-white">{heading}</a></li>)}
            </ol>
          </aside>
          <div className="max-w-[68ch]">
            <section className="rounded-3xl bg-gradient-to-br from-white/[0.09] to-white/[0.03] p-7 ring-1 ring-white/10">
              <h2 className="text-[13px] font-bold tracking-[0.08em] text-white/50 uppercase">{ui.shortVersion}</h2>
              <ul className="mt-4 flex flex-col gap-2.5 text-[17px] leading-snug">{short.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </section>
            {/* Long-form text: links underlined, lists bulleted, subheads small. */}
            <div className="text-[16px] leading-[1.65] text-white/70 [&_a]:text-white [&_a]:underline [&_a]:decoration-white/30 [&_a]:underline-offset-[3px] [&_a:hover]:decoration-white [&_h3]:mt-6 [&_h3]:mb-1.5 [&_h3]:font-semibold [&_h3]:text-white [&_li]:mt-2 [&_p]:mt-3 [&_strong]:font-semibold [&_strong]:text-white [&_ul]:list-disc [&_ul]:pl-5">
              {sections.map(([id, heading, body]) => (
                <section key={id} id={id} className="mt-14 scroll-mt-10">
                  <h2 className="text-[clamp(26px,3vw,34px)] leading-tight font-extrabold tracking-[-0.03em] text-white"><a href={`#${id}`} className="!no-underline">{heading}</a></h2>
                  {body}
                </section>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
