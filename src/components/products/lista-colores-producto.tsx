"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";

interface ProductColorStripProps {
  children: ReactNode;
  selectedKey?: string;
  scrollable?: boolean;
}

// Una sola fila de colores: desplazamiento nativo en táctil y arrastre con ratón.
export function ProductColorStrip({ children, selectedKey, scrollable = true }: ProductColorStripProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; scrollLeft: number; dragging: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const [edges, setEdges] = useState({ before: false, after: false });
  const count = Children.count(children);

  useEffect(() => {
    const strip = stripRef.current;
    if (!scrollable || !strip) return;
    const updateEdges = () => {
      const before = strip.scrollLeft > 2;
      const after = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2;
      setEdges((current) => current.before === before && current.after === after ? current : { before, after });
    };
    updateEdges();
    strip.addEventListener("scroll", updateEdges, { passive: true });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(strip);
    if (trackRef.current) observer.observe(trackRef.current);
    return () => { strip.removeEventListener("scroll", updateEdges); observer.disconnect(); };
  }, [count, scrollable]);

  useEffect(() => {
    const strip = stripRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!scrollable || !strip || !selected) return;
    const bounds = strip.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    const left = item.left < bounds.left ? item.left - bounds.left
      : item.right > bounds.right ? item.right - bounds.right : 0;
    if (left) strip.scrollBy({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selectedKey, scrollable]);

  if (!scrollable) {
    return <div role="group" aria-label="Colores disponibles" className="mt-2 flex flex-wrap gap-2">{children}</div>;
  }

  return (
    <div className="relative mt-2 min-w-0 max-w-full">
      <div
        ref={stripRef}
        role="group"
        aria-label="Colores disponibles"
        tabIndex={0}
        className="min-w-0 max-w-full cursor-grab overflow-x-auto overscroll-x-contain rounded-md [scrollbar-width:none] active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-scrollbar]:hidden"
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          suppressClickRef.current = false;
          if (event.pointerType !== "mouse" || event.button !== 0) return;
          dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, scrollLeft: event.currentTarget.scrollLeft, dragging: false };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== event.pointerId) return;
          if (event.buttons !== 1) { dragRef.current = null; return; }
          const distance = event.clientX - drag.x;
          if (!drag.dragging && Math.abs(distance) > 6 && Math.abs(distance) > Math.abs(event.clientY - drag.y)) {
            drag.dragging = true;
            suppressClickRef.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          if (drag.dragging) {
            event.preventDefault();
            event.currentTarget.scrollLeft = drag.scrollLeft - distance;
          }
        }}
        onPointerUp={(event) => {
          dragRef.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={() => { dragRef.current = null; suppressClickRef.current = false; }}
        onLostPointerCapture={() => { dragRef.current = null; }}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          event.preventDefault();
          event.stopPropagation();
          suppressClickRef.current = false;
        }}
      >
        <div ref={trackRef} className="flex w-max min-w-full gap-2 p-1">{children}</div>
      </div>
      {edges.before ? <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-linear-to-r from-white to-transparent" /> : null}
      {edges.after ? <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-linear-to-l from-white to-transparent" /> : null}
    </div>
  );
}
