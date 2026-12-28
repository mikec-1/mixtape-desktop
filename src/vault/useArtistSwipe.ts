import { useEffect, useRef, type PointerEvent, type MouseEvent } from "react";

// Keep the drag on the compositor. React only sees a committed single-artist step.
export function useArtistSwipe(step: (direction: number) => void) {
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{id:number; x:number; y:number; locked:boolean} | null>(null);
  const blockClick = useRef(false);
  const lastMove = useRef(-Infinity);
  const hover = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancelHover = () => { clearTimeout(hover.current); hover.current = undefined; };
  const move = (d: number) => {
    cancelHover();
    lastMove.current = performance.now();
    step(d);
  };

  useEffect(() => {
    const el = strip.current!;
    let distance = 0, last = 0, latched = false;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || !e.deltaX || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (e.timeStamp - last > 160) { distance = 0; latched = false; }
      last = e.timeStamp;
      if (latched) return;
      distance += e.deltaX * (e.deltaMode === 1 ? 16 : 1);
      if (Math.abs(distance) < 44) return;
      latched = true;
      move(Math.sign(distance));
    }
    el.addEventListener("wheel",wheel,{passive:false});
    return () => { cancelHover(); el.removeEventListener("wheel",wheel); };
  }, [step]);

  function release() {
    drag.current = null;
    strip.current?.style.removeProperty("--drag");
    strip.current?.removeAttribute("data-dragging");
  }

  return {
    move, cancelHover,
    preview: (choose: () => void) => {
      if (drag.current || hover.current || performance.now() - lastMove.current < 200) return;
      hover.current = setTimeout(() => { hover.current = undefined; choose(); }, 48);
    },
    handlers: {
      ref: strip,
      onPointerDown(e: PointerEvent<HTMLDivElement>) {
        if (!e.isPrimary || e.button !== 0) return;
        cancelHover();
        blockClick.current = false;
        drag.current = {id:e.pointerId, x:e.clientX, y:e.clientY, locked:false};
      },
      onPointerMove(e: PointerEvent<HTMLDivElement>) {
        const start = drag.current;
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (!start.locked) {
          if (Math.max(Math.abs(dx),Math.abs(dy)) < 7) return;
          if (Math.abs(dx) <= Math.abs(dy)) return release();
          start.locked = true;
          blockClick.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.setAttribute("data-dragging","");
        }
        e.currentTarget.style.setProperty("--drag", Math.min(66,Math.max(-66,dx * .52))+"px");
      },
      onPointerUp(e: PointerEvent<HTMLDivElement>) {
        const start = drag.current;
        if (!start || e.pointerId !== start.id) return;
        const dx = start.x - e.clientX;
        if (start.locked && Math.abs(dx) >= 38) move(Math.sign(dx));
        release();
      },
      onPointerLeave() {
        cancelHover();
        if (!drag.current?.locked) release();
      },
      onPointerCancel: release,
      onLostPointerCapture: release,
      onClickCapture(e: MouseEvent<HTMLDivElement>) {
        if (!blockClick.current || e.detail === 0) return;
        blockClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
