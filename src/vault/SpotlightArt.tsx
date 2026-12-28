import { useEffect, useRef } from "react";
import { calm } from "../store";
import covers from "./eraArt.json";
import portraits from "./portraits.json";

export const features = [
  { name: "Travis Scott", tint: "#be4622", focus: "50% 40%" },
  { name: "Playboi Carti", tint: "#ab1027", focus: "40% 35%" },
  { name: "Drake", tint: "#47798e", focus: "38% 35%" },
  { name: "Juice WRLD", tint: "#995aa4", focus: "50% 35%" },
  { name: "Kanye West", tint: "#868887", focus: "24% 17%" },
  { name: "The Weeknd", tint: "#c31c38", focus: "50% 34%" },
  { name: "Kendrick Lamar", tint: "#bd853b", focus: "50% 35%" },
  { name: "SZA", tint: "#188f96", focus: "50% 34%" },
  { name: "Future", tint: "#375acb", focus: "50% 34%" },
].map(f => ({ ...f, image: f.name === "Travis Scott" ? covers["Travis Scott"].Birds : portraits[f.name as keyof typeof portraits] }));

export function portraitFor(name: string) {
  return features.find(f => f.name === name)?.image ?? (portraits as Record<string, string>)[name];
}

export function PhotoCredit() {
  return <a className="vh-credit-photo" href="https://commons.wikimedia.org/wiki/File:Kanye_West_2011.jpg" target="_blank" rel="noreferrer" title="Kanye West 2011 by U2Soul · cropped and colour treated · CC BY-SA 2.0">U2Soul · CC BY-SA 2.0</a>;
}

// Move only the artwork. The hit area, title and carousel controls stay still.
export function aimLight(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType === "touch" || calm()) return;
  const el = e.currentTarget, rect = el.getBoundingClientRect();
  el.style.setProperty("--dx", String((e.clientX - rect.left) / rect.width - .5));
  el.style.setProperty("--dy", String((e.clientY - rect.top) / rect.height - .5));
}

export function SpotlightArt({ feature }: { feature: { name: string; image: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver==="undefined") return;
    const observer = new IntersectionObserver(([entry])=>entry.target.toggleAttribute("data-offscreen",!entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className="vh-art" data-artist={feature.name} aria-hidden="true">
    <div key={feature.name} className="vh-camera">
      <img draggable={false} src={feature.image} alt=""/>
      <img draggable={false} className="vh-fringe" src={feature.image} alt=""/>
    </div>
    <div className="vh-light"/>
    <div className="vh-dust"/>
  </div>;
}
