import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// A line too long for its space slides across to show the rest, and back, like the song in Apple Music's
// mini player. With reduced motion it wraps instead (index.css .slide).
export function Slide({ className = "", children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [by, setBy] = useState(0);
  useEffect(() => {
    const el = box.current!, text = el.firstElementChild as HTMLElement;
    const o = new ResizeObserver(() => setBy(Math.max(0, text.offsetWidth - el.clientWidth)));
    [el, text].forEach((e) => o.observe(e));
    return () => o.disconnect();
  }, []);
  return (
    <div ref={box} className={`slide -mx-2 overflow-hidden ${by ? "[mask-image:linear-gradient(90deg,transparent,#000_8px,#000_calc(100%-8px),transparent)]" : ""} ${className}`}>
      <div className="w-fit px-2" style={by ? ({ animation: `marquee ${3 + by / 15}s ease-in-out infinite`, "--by": `-${by}px` } as CSSProperties) : undefined}>{children}</div>
    </div>
  );
}
