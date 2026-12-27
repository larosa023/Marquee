// Small animated pieces adapted from the animation hub (larosa023.github.io/animation-hub):
// cover shelf, taste shape, calendar flip, add-on plug, star pop, letter rise, word rotate,
// deal cards, drawn check, undo ring, rolling numbers and confetti. Each one respects the
// Motion setting (Full / Reduced / Off) and Windows' own "Animation effects" switch.
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { img } from '@/lib/img';
import type { Card } from '@/lib/types';
import { Icon, mediaIcon } from './icons';
import { cx } from './primitives';

/**
 * False while the window is hidden (minimized, or closed to the tray), so carousels and rotating
 * words stop ticking and Marquee uses no CPU in the background.
 */
export function useWindowVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

/** True when motion should be skipped: the in-app setting is Off or Reduced, or Windows asks for less. */
export function useCalm(): boolean {
  const reduce = useReducedMotion();
  const mode = typeof document === 'undefined' ? 'full' : document.documentElement.dataset.motion;
  return !!reduce || mode === 'off' || mode === 'reduced';
}

// ------------------------------------------------------------------ letter rise

/** A heading whose letters rise into place one after another ("Letter rise"). */
export function RiseText({ text, className, delay = 0, as: Tag = 'h1' }: { text: string; className?: string; delay?: number; as?: 'h1' | 'h2' | 'span' }) {
  const calm = useCalm();
  if (calm) return <Tag className={className}>{text}</Tag>;
  // Words stay together so lines only break between them.
  const words = text.split(' ');
  let n = 0;
  return (
    <Tag className={className} aria-label={text}>
      {words.map((w, wi) => (
        <span key={wi} className="inline-block whitespace-nowrap" aria-hidden="true">
          {[...w].map((ch, ci) => {
            const i = n++;
            return (
              <span key={ci} className="inline-block overflow-hidden pb-[0.12em] align-bottom leading-[inherit]">
                <motion.span className="inline-block" initial={{ y: '108%', rotate: 12 }} animate={{ y: 0, rotate: 0 }} transition={{ duration: 0.62, ease: [0.2, 1, 0.2, 1], delay: delay + i * 0.028 }}>
                  {ch}
                </motion.span>
              </span>
            );
          })}
          {wi < words.length - 1 && <span className="inline-block">&nbsp;</span>}
        </span>
      ))}
    </Tag>
  );
}

// ------------------------------------------------------------------ word rotate

/** One word in a sentence that cycles through a list ("Word rotate"). */
export function WordRotate({ words, interval = 2200, className }: { words: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  const calm = useCalm();
  const visible = useWindowVisible();
  useEffect(() => {
    if (calm || !visible || words.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % words.length), interval);
    return () => clearInterval(t);
  }, [calm, visible, words.length, interval]);
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), '');
  return (
    <span className={cx('relative inline-grid overflow-hidden align-bottom', className)}>
      {/* Reserves the width of the longest word so the sentence doesn't jump. */}
      <span className="invisible col-start-1 row-start-1">{longest}</span>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={words[i]} className="col-start-1 row-start-1" initial={{ y: '100%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-100%', opacity: 0 }} transition={{ duration: 0.5, ease: [0.7, 0, 0.2, 1] }}>
          {words[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

// ------------------------------------------------------------------ rolling number

/** A number whose digits roll to their new value ("Rolling number"). */
export function Odometer({ value, text: given, className, format = (n: number) => n.toLocaleString() }: { value?: number; text?: string; className?: string; format?: (n: number) => string }) {
  const calm = useCalm();
  const text = given ?? format(value ?? 0);
  if (calm) return <span className={cx('tnum', className)}>{text}</span>;
  return (
    <span className={cx('tnum inline-flex overflow-hidden leading-none', className)}>
      <span className="sr-only">{text}</span>
      {[...text].map((ch, i) => {
        const d = Number(ch);
        if (Number.isNaN(d) || ch === ' ')
          return (
            <span key={`${i}-${ch}`} aria-hidden="true">
              {ch}
            </span>
          );
        return (
          <span key={i} className="relative inline-block h-[1em] overflow-hidden" aria-hidden="true">
            <motion.span className="flex flex-col" initial={{ y: '0em' }} animate={{ y: `${-d}em` }} transition={{ duration: 0.9, ease: [0.2, 1, 0.2, 1], delay: (text.length - i) * 0.05 }}>
              {Array.from({ length: 10 }, (_, k) => (
                <span key={k} className="h-[1em] leading-none">
                  {k}
                </span>
              ))}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}

// ------------------------------------------------------------------ drawn check

/** A check mark that draws itself, inside a circle that pops in ("Drawn check"). */
export function DrawnCheck({ size = 18, className }: { size?: number; className?: string }) {
  const calm = useCalm();
  return (
    <motion.svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" initial={calm ? false : { scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 18 }}>
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.18" />
      <motion.path d="M7 12.5l3.3 3.3L17 9" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={calm ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.12, ease: 'easeOut' }} />
    </motion.svg>
  );
}

// ------------------------------------------------------------------ undo ring

/** A ring that empties over `seconds`: how long an Undo stays available ("Undo countdown"). */
export function UndoRing({ seconds, size = 22 }: { seconds: number; size?: number }) {
  const calm = useCalm();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="-rotate-90 text-accent" aria-hidden="true">
      <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="4" />
      <motion.circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 1 }} animate={{ pathLength: calm ? 1 : 0 }} transition={{ duration: seconds, ease: 'linear' }} />
    </svg>
  );
}

// ------------------------------------------------------------------ star pop

/** Eight dots that burst out from a point, for a rating or a save ("Star pop"). Re-fires when `trigger` changes. */
export function Burst({ trigger, size = 56, className }: { trigger: number; size?: number; className?: string }) {
  const calm = useCalm();
  if (calm || trigger === 0) return null;
  return (
    <span key={trigger} className={cx('pointer-events-none absolute left-1/2 top-1/2', className)} aria-hidden="true">
      {Array.from({ length: 8 }, (_, k) => (
        <span key={k} className="absolute left-0 top-0" style={{ transform: `rotate(${k * 45}deg)` } as CSSProperties}>
          <motion.i className="absolute -ml-[3px] -mt-[3px] block h-1.5 w-1.5 rounded-full bg-accent" initial={{ opacity: 1, y: -size * 0.22, scale: 1 }} animate={{ opacity: 0, y: -size * 0.62, scale: 0.3 }} transition={{ duration: 0.6, ease: 'easeOut' }} />
        </span>
      ))}
    </span>
  );
}

// ------------------------------------------------------------------ calendar flip

/** A desk-calendar tile whose page flips over when the date changes ("Release calendar flip"). */
export function DateFlip({ day, month, className }: { day: number; month: string; className?: string }) {
  const calm = useCalm();
  return (
    <div className={cx('relative h-14 w-13 shrink-0 select-none [perspective:400px]', className)} aria-hidden="true">
      <div className="absolute inset-x-0 top-0 z-10 grid h-4.5 place-items-center rounded-t-[10px] bg-accent text-[9px] font-bold uppercase tracking-wider text-on-accent">{month}</div>
      <AnimatePresence initial={false}>
        <motion.div
          key={`${month}-${day}`}
          className="tnum absolute inset-x-0 bottom-0 top-4.5 grid place-items-center rounded-b-[10px] bg-white text-[24px] font-bold leading-none text-[#0b2440] shadow-card"
          style={{ transformOrigin: '50% 0%' }}
          initial={calm ? { opacity: 0 } : { opacity: 1 }}
          animate={{ opacity: 1, rotateX: 0 }}
          exit={calm ? { opacity: 0 } : { rotateX: 105, y: -6, opacity: 0, zIndex: 5, transition: { duration: 0.55, ease: [0.5, 0, 0.8, 0.6] } }}
        >
          {day}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ add-on plug

/** Two halves of a puzzle piece snapping together, with a spark: a service just connected ("Add-on plugs in"). */
export function PlugIn({ size = 120 }: { size?: number }) {
  const calm = useCalm();
  return (
    <svg viewBox="0 0 200 110" width={size} height={size * 0.55} className="overflow-visible" aria-hidden="true">
      <motion.path d="M10 10H90V38C96 32 112 34 112 55S96 78 90 72V100H10z" fill="var(--surface-strong)" stroke="var(--surface-strong)" strokeWidth="6" strokeLinejoin="round" initial={false} animate={calm ? {} : { x: [0, 0, -7, 0] }} transition={{ duration: 1.4, times: [0, 0.75, 0.85, 1] }} />
      <motion.path
        d="M96 10H190V100H96V80C108 82 120 72 120 55S108 28 96 30z"
        fill="var(--accent)"
        stroke="var(--accent)"
        strokeWidth="6"
        strokeLinejoin="round"
        initial={calm ? false : { x: 90, y: -20, rotate: 14, opacity: 0 }}
        animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
        transition={{ duration: 0.9, delay: 0.2, ease: [0.7, -0.3, 0.3, 1] }}
      />
      {!calm && (
        <motion.g fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" initial={{ opacity: 0, y: 14 }} animate={{ opacity: [0, 1, 0], y: [14, 0, -10] }} transition={{ duration: 0.5, delay: 1.05 }}>
          <path d="M104 -8V-20M82 -4L74 -13M126 -4L134 -13" />
        </motion.g>
      )}
    </svg>
  );
}

// ------------------------------------------------------------------ confetti

/** A one-shot confetti burst over the window ("Confetti burst"). Call `fire()` from anywhere. */
export function fireConfetti(origin?: { x: number; y: number }) {
  const mode = document.documentElement.dataset.motion;
  if (mode === 'off' || mode === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '90' });
  document.body.append(c);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  const x = c.getContext('2d');
  if (!x) return c.remove();
  x.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const colors = [css.getPropertyValue('--accent').trim() || '#f2c14e', css.getPropertyValue('--text').trim() || '#fff', '#ffffff', css.getPropertyValue('--series-1').trim() || '#3987e5'];
  const ox = origin?.x ?? innerWidth / 2;
  const oy = origin?.y ?? innerHeight * 0.75;
  const parts = Array.from({ length: 110 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const v = 260 + Math.random() * 420;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, s: 6 + Math.random() * 7, vr: (Math.random() - 0.5) * 14, k: i % colors.length };
  });
  let last = performance.now();
  const start = last;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    x.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of parts) {
      p.vy += 620 * dt;
      p.vx *= 1 - 1.1 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      if (p.y > innerHeight + 30) continue;
      alive++;
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.r);
      x.scale(1, Math.cos(p.r * 2));
      x.fillStyle = colors[p.k];
      x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
      x.restore();
    }
    if (alive && now - start < 4000) requestAnimationFrame(tick);
    else c.remove();
  };
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ deal cards

/** Up to three covers fanned like a dealt hand; they deal in on mount and spread on hover ("Deal cards"). */
export function DealStack({ covers, className, fanned }: { covers: { poster: string | null; media: string; title: string }[]; className?: string; fanned?: boolean }) {
  const calm = useCalm();
  const spots = [
    { x: -26, r: -11 },
    { x: 26, r: 11 },
    { x: 0, r: 0 },
  ];
  const shown = covers.slice(0, 3);
  // The best match sits on top, in the middle.
  const order = shown.length === 3 ? [1, 2, 0] : shown.map((_, i) => i);
  return (
    <div className={cx('relative h-28 w-24', className)} aria-hidden="true">
      {order.map((ci, slot) => {
        const c = shown[ci];
        const spot = shown.length === 1 ? spots[2] : spots[slot];
        return (
          <motion.div
            key={`${c.title}-${ci}`}
            className="absolute inset-0 overflow-hidden rounded-[10px] border-2 border-bg bg-strong shadow-lg"
            style={{ transformOrigin: '50% 130%' }}
            initial={calm ? false : { x: 140, y: -120, rotate: 120, opacity: 0 }}
            animate={fanned ? { x: spot.x, rotate: spot.r * 1.5, y: spot.x === 0 ? -8 : 0, opacity: 1 } : { x: spot.x * 0.55, y: 0, rotate: spot.r, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 20, delay: calm ? 0 : 0.08 * slot }}
          >
            {c.poster ? (
              <img src={img(c.poster)} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />
            ) : (
              <span className="grid h-full w-full place-items-center text-faint">
                <Icon name={mediaIcon[c.media] ?? 'film'} size={20} />
              </span>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ cover shelf

/** Covers in a 3D row that turns to bring one to the front ("Cover shelf"). Auto-advances until pointed at. */
export function CoverShelf({ cards, onOpen, onActive, interval = 4200 }: { cards: Card[]; onOpen: (card: Card) => void; onActive?: (card: Card) => void; interval?: number }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const calm = useCalm();
  const n = cards.length;
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const visible = useWindowVisible();
  useEffect(() => {
    if (paused || calm || !visible || n < 2) return;
    const t = setInterval(() => setAt((a) => a + 1), interval);
    return () => clearInterval(t);
  }, [paused, calm, visible, n, interval]);
  const current = n ? cards[((at % n) + n) % n] : null;
  useEffect(() => {
    if (current) onActive?.(current);
  }, [current, onActive]);
  if (!n) return null;
  return (
    <div
      className="relative h-[330px] w-full touch-pan-y select-none [perspective:900px]"
      role="listbox"
      aria-label="Top picks"
      aria-activedescendant={current ? `shelf-${current.id}` : undefined}
      tabIndex={0}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          setAt((a) => a + (e.key === 'ArrowRight' ? 1 : -1));
        }
        if (e.key === 'Enter' && current) onOpen(current);
      }}
      onPointerDown={(e) => (drag.current = { x: e.clientX, moved: false })}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > 40) setAt((a) => a + (dx < 0 ? 1 : -1));
      }}
      style={{ transformStyle: 'preserve-3d' }}
    >
      {cards.map((c, k) => {
        let d = (((k - at) % n) + n) % n;
        if (d > n / 2) d -= n;
        const a = Math.abs(d);
        const s = Math.sign(d);
        const front = d === 0;
        return (
          <motion.button
            key={c.id}
            id={`shelf-${c.id}`}
            type="button"
            role="option"
            aria-selected={front}
            aria-label={c.title}
            tabIndex={-1}
            className="absolute left-1/2 top-1/2 -ml-[95px] -mt-[142px] h-[284px] w-[190px] overflow-hidden rounded-card bg-surface shadow-[0_24px_60px_rgb(0_0_0/0.55)]"
            style={{ zIndex: 20 - a, pointerEvents: a > 2 ? 'none' : 'auto' }}
            initial={false}
            animate={{
              x: front ? 0 : s * (120 + a * 92),
              z: front ? 60 : -90 - a * 50,
              rotateY: front ? 0 : -s * 48,
              opacity: a > 3 ? 0 : a === 3 ? 0.35 : 1,
              filter: front ? 'brightness(1)' : `brightness(${1 - a * 0.16})`,
            }}
            transition={calm ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 24, mass: 0.9 }}
            onClick={() => (front ? onOpen(c) : setAt(at + d))}
          >
            {c.poster ? <img src={img(c.poster)} alt="" className={cx('h-full w-full', c.media === 'album' ? 'object-contain bg-black' : 'object-cover')} draggable={false} loading={a <= 2 ? 'eager' : 'lazy'} /> : <span className="grid h-full w-full place-items-center p-4 text-center text-subtext">{c.title}</span>}
            {front && !calm && <motion.span className="pointer-events-none absolute inset-0 bg-linear-to-tr from-transparent via-white/14 to-transparent" initial={{ x: '-120%' }} animate={{ x: '120%' }} transition={{ duration: 1.1, ease: 'easeInOut' }} />}
          </motion.button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ taste shape

export interface ShapeAxis {
  label: string;
  /** One value per series, 0..1. */
  values: Record<string, number>;
}

/** A radar of up to eight axes that springs from one shape to another as you switch series ("Taste shape"). */
export function TasteShape({ axes, series, size = 300 }: { axes: ShapeAxis[]; series: string; size?: number }) {
  const calm = useCalm();
  const n = axes.length;
  const R = size * 0.32;
  const c = size / 2;
  const at = (i: number, r: number) => [c + Math.sin((i * 2 * Math.PI) / n) * r * R, c - Math.cos((i * 2 * Math.PI) / n) * r * R] as const;
  const target = axes.map((a) => Math.max(0.06, Math.min(1, a.values[series] ?? 0)));
  return (
    <svg width="100%" viewBox={`0 0 ${size} ${size}`} className="max-w-[340px] overflow-visible" role="img" aria-label={`Taste shape: ${axes.map((a, i) => `${a.label} ${Math.round(target[i] * 100)}%`).join(', ')}`}>
      {[0.34, 0.67, 1].map((r) => (
        <polygon key={r} points={axes.map((_, i) => at(i, r).join(',')).join(' ')} fill="none" stroke="var(--text)" strokeOpacity="0.14" strokeWidth="1.2" />
      ))}
      {axes.map((_, i) => (
        <line key={i} x1={c} y1={c} x2={at(i, 1)[0]} y2={at(i, 1)[1]} stroke="var(--text)" strokeOpacity="0.1" strokeWidth="1.2" />
      ))}
      <ShapeFill target={target} at={at} calm={calm} />
      {axes.map((a, i) => {
        const [x, y] = at(i, 1.2);
        const anchor = Math.abs(x - c) < 8 ? 'middle' : x > c ? 'start' : 'end';
        return (
          <text key={a.label} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className="fill-subtext text-[11px] font-medium">
            {a.label}
          </text>
        );
      })}
    </svg>
  );
}

function ShapeFill({ target, at, calm }: { target: number[]; at: (i: number, r: number) => readonly [number, number]; calm: boolean }) {
  // One animated value per axis, springing to its target.
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (calm) {
      from.current = target;
      setShown(target);
      return;
    }
    const controls = animate(0, 1, {
      type: 'spring',
      stiffness: 150,
      damping: 14,
      onUpdate: (t) => {
        const next = target.map((v, i) => (start[i] ?? 0) + (v - (start[i] ?? 0)) * t);
        from.current = next;
        setShown(next);
      },
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.join(','), calm]);
  const pts = shown.map((r, i) => at(i, Math.max(0, r)));
  return (
    <g>
      <polygon points={pts.map((p) => p.join(',')).join(' ')} fill="var(--accent)" fillOpacity="0.32" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4.5" fill="var(--text)" />
      ))}
    </g>
  );
}
