// A sideways-scrolling strip (cast, seasons, gallery, the episode heatmap) that a mouse can use:
// arrow buttons appear on hover when there's more to see, the edges fade where content continues,
// and it can be dragged. Trackpads and Shift+wheel scroll it natively.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton, cx } from './primitives';

interface Props {
  children: ReactNode;
  /** Classes for the scrolling element itself (usually `flex gap-3`). */
  className?: string;
  as?: 'ul' | 'div';
  label: string;
}

export function HScroll({ children, className, as = 'div', label }: Props) {
  const el = useRef<HTMLElement | null>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const measure = () => setEdges({ start: node.scrollLeft > 2, end: node.scrollLeft < node.scrollWidth - node.clientWidth - 2 });
    measure();
    node.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    for (const child of Array.from(node.children)) ro.observe(child);
    return () => {
      node.removeEventListener('scroll', measure);
      ro.disconnect();
    };
  }, [children]);

  const page = (dir: 1 | -1) => {
    const node = el.current;
    if (!node) return;
    const smooth = document.documentElement.dataset.motion !== 'off' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    node.scrollBy({ left: dir * node.clientWidth * 0.8, behavior: smooth ? 'smooth' : 'auto' });
  };

  const mask = edges.start && edges.end ? 'linear-gradient(90deg, transparent, #000 48px, #000 calc(100% - 48px), transparent)' : edges.start ? 'linear-gradient(90deg, transparent, #000 48px)' : edges.end ? 'linear-gradient(90deg, #000 calc(100% - 48px), transparent)' : undefined;
  const Tag = as;
  return (
    <div className="group/hs relative" role="group" aria-label={label}>
      <Tag
        ref={(n: HTMLElement | null) => {
          el.current = n;
        }}
        className={cx('no-scrollbar overflow-x-auto overflow-y-hidden overscroll-x-contain', className)}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0 || !el.current) return;
          drag.current = { x: e.clientX, left: el.current.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !el.current) return;
          const dx = e.clientX - d.x;
          if (!d.moved && Math.abs(dx) < 6) return;
          if (!d.moved) el.current.setPointerCapture(e.pointerId);
          d.moved = true;
          el.current.scrollLeft = d.left - dx;
        }}
        onPointerUp={() => {
          // A drag shouldn't count as a click on whatever it ended over.
          if (drag.current?.moved) {
            const swallow = (ev: Event) => {
              ev.stopPropagation();
              ev.preventDefault();
            };
            window.addEventListener('click', swallow, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
          }
          drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        {children}
      </Tag>
      {edges.start && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 opacity-0 transition-opacity group-hover/hs:opacity-100 focus-within:opacity-100">
          <IconButton icon="chevronLeft" label={`Scroll ${label} back`} className="bg-black/70! text-white! shadow-lg hover:bg-black/85!" onClick={() => page(-1)} />
        </div>
      )}
      {edges.end && (
        <div className="absolute right-0 top-1/2 -translate-y-1/2 opacity-0 transition-opacity group-hover/hs:opacity-100 focus-within:opacity-100">
          <IconButton icon="chevronRight" label={`Scroll ${label} forward`} className="bg-black/70! text-white! shadow-lg hover:bg-black/85!" onClick={() => page(1)} />
        </div>
      )}
    </div>
  );
}
