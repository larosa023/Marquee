// How the main page scrolls: smooth while it moves, keyboard paging from anywhere, Back and
// Forward returning to where you were, auto-loading long grids, and a "back to top" button.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '@/ui/icons';

/** The app's main scroller, for components that need it (auto-loading grids, the back-to-top button). */
export function mainScroller(): HTMLElement | null {
  return document.getElementById('main');
}

/**
 * Marks a page (`#main`, a title's page) with `data-scrolling` while it moves. Everything on it
 * stops reacting to the pointer until it settles (see index.css), so cards, rows and buttons
 * sliding under a still mouse don't each start a hover effect: that was what made long pages
 * drop frames.
 */
export function useScrollingFlag() {
  useEffect(() => {
    const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
    const onScroll = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || !(el.id === 'main' || el.classList.contains('detail-scroller'))) return;
      if (!('scrolling' in el.dataset)) el.dataset.scrolling = '';
      clearTimeout(timers.get(el));
      timers.set(
        el,
        setTimeout(() => {
          delete el.dataset.scrolling;
          timers.delete(el);
        }, 140),
      );
    };
    // Scroll events don't bubble, but they can be caught on the way down.
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      for (const [el, t] of timers) {
        clearTimeout(t);
        delete el.dataset.scrolling;
      }
      document.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, []);
}

const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const OWN_KEYS = new Set(['slider', 'listbox', 'menu', 'menuitem', 'tablist', 'tab', 'radiogroup', 'radio', 'combobox', 'grid', 'option', 'spinbutton']);

/**
 * Page Up, Page Down, Home and End scroll the page wherever focus is: after clicking the sidebar,
 * focus sits on a sidebar button, which used to swallow them. Space and the arrow keys do the same
 * when nothing in particular has focus.
 */
export function useKeyboardScrolling(scroller: RefObject<HTMLElement | null>, blocked: () => boolean) {
  const reduce = useReducedMotion();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = scroller.current;
      if (!el || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || blocked()) return;
      const t = e.target as HTMLElement | null;
      if (t && (TYPING.has(t.tagName) || t.isContentEditable || OWN_KEYS.has(t.getAttribute('role') ?? '') || t.closest('[role="dialog"],[role="menu"],[role="listbox"]'))) return;
      // Inside the page the browser already scrolls it.
      if (t && el.contains(t) && t !== el) return;
      const idle = !t || t === document.body || t === el;
      const page = el.clientHeight * 0.85;
      let top: number | null = null;
      let by: number | null = null;
      switch (e.key) {
        case 'PageDown':
          by = page;
          break;
        case 'PageUp':
          by = -page;
          break;
        case 'Home':
          top = 0;
          break;
        case 'End':
          top = el.scrollHeight;
          break;
        case ' ':
          if (idle) by = e.shiftKey ? -page : page;
          break;
        case 'ArrowDown':
          if (idle) by = 80;
          break;
        case 'ArrowUp':
          if (idle) by = -80;
          break;
      }
      if (top == null && by == null) return;
      e.preventDefault();
      const behavior = reduce || document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth';
      if (top != null) el.scrollTo({ top, behavior });
      else el.scrollBy({ top: by!, behavior });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [scroller, blocked, reduce]);
}

/**
 * Scrolls `el` to `target` once the page is tall enough (its data may still be arriving), and
 * gives up the moment the user scrolls on their own, so it never yanks the page back.
 */
export function restoreScroll(el: HTMLElement, target: number): () => void {
  el.scrollTo({ top: Math.min(target, el.scrollHeight) });
  if (!target) return () => {};
  // Keep checking for a moment even once it's there: the page may still be swapping in, and a
  // shorter page clamps the position (that used to leave Back halfway up the page).
  let tries = 0;
  let steady = 0;
  const stop = () => {
    clearInterval(timer);
    el.removeEventListener('wheel', stop);
    el.removeEventListener('pointerdown', stop);
    window.removeEventListener('keydown', stop);
  };
  const timer = setInterval(() => {
    tries += 1;
    const reachable = el.scrollHeight - el.clientHeight >= target;
    if (reachable && Math.abs(el.scrollTop - target) > 1) {
      el.scrollTo({ top: target });
      steady = 0;
    } else if (reachable) {
      steady += 1;
    }
    if (steady >= 3 || tries > 30) {
      if (!reachable) el.scrollTo({ top: target });
      stop();
    }
  }, 60);
  el.addEventListener('wheel', stop, { passive: true });
  el.addEventListener('pointerdown', stop);
  window.addEventListener('keydown', stop);
  return stop;
}

/** Calls `load` when `sentinel` comes within a couple of screens of the bottom of the page. */
export function useAutoLoad(sentinel: RefObject<HTMLElement | null>, enabled: boolean, load: () => void) {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !enabled || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && latest.current(), { root: mainScroller(), rootMargin: '0px 0px 1400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [sentinel, enabled]);
}

/** A round button that appears once you're a couple of screens down a page. */
export function BackToTop({ scroller, path }: { scroller: RefObject<HTMLElement | null>; path: string }) {
  const [shown, setShown] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setShown(el.scrollTop > el.clientHeight * 1.6));
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', check);
    };
  }, [scroller, path]);
  return (
    <AnimatePresence>
      {shown && (
        <motion.button
          type="button"
          aria-label="Back to top"
          title="Back to top (Home)"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.8 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.8 }}
          whileHover={reduce ? undefined : { y: -3 }}
          whileTap={{ scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          onClick={() => scroller.current?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })}
          className="panel absolute bottom-6 right-7 z-20 grid h-11 w-11 place-items-center rounded-full! text-text hover:text-accent"
        >
          <Icon name="chevronUp" size={20} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
