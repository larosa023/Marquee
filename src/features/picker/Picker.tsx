// "Pick for me": a random movie, show, anime, game, album or song you'd probably like, narrowed
// by mood, length, decade and where you can watch it, or something you loved, for a rewatch.
// The pick lands at the end of a spinning reel of posters, slot-machine style.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, openUrl } from '@/lib/api';
import { discoverPath, personFeature } from '@/lib/discover';
import { credit, releaseLabel, runtimeLabel } from '@/lib/format';
import { img } from '@/lib/img';
import type { Card } from '@/lib/types';
import { setting, useApp } from '@/state/app';
import { Reason } from '@/features/home/Home';
import { useQuickAdd } from '@/ui/actions';
import { Burst, RiseText, useCalm } from '@/ui/anim';
import { MatchRing, TypeBadge } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/icons';
import { Button, Chip, Select, cx } from '@/ui/primitives';

export type Kind = 'movie' | 'tv' | 'anime' | 'game' | 'album' | 'song' | 'any';

const KINDS: { value: Kind; label: string; icon: IconName }[] = [
  { value: 'movie', label: 'Movie', icon: 'film' },
  { value: 'tv', label: 'Show', icon: 'tv' },
  { value: 'anime', label: 'Anime', icon: 'anime' },
  { value: 'game', label: 'Game', icon: 'gamepad' },
  { value: 'album', label: 'Album', icon: 'music' },
  { value: 'song', label: 'Song', icon: 'note' },
  { value: 'any', label: 'Anything', icon: 'dice' },
];

/** What Short, Medium and Long mean for each kind, shown on the buttons. */
const LENGTHS: Record<Kind, [string, string, string]> = {
  movie: ['Under 1h40', '1h40–2h20', 'Over 2h20'],
  anime: ['Under 1h40', '1h40–2h20', 'Over 2h20'],
  tv: ['Mini-series', '2–3 seasons', '4+ seasons'],
  game: ['Quick', 'Medium', 'Epic'],
  album: ['Under 35 min', '35–60 min', 'Over an hour'],
  song: ['Short album', 'Medium album', 'Long album'],
  any: ['Quick', 'Medium', 'Big'],
};

const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960];

interface Song {
  title: string;
  n: number | null;
  ms: number | null;
  artist: string;
  spotify: string;
  youtube: string;
}
interface PickResult {
  pick: Card | null;
  reel: Card[];
  total: number;
  song: Song | null;
}
interface Facet {
  feature: string;
  label: string;
  count: number;
  liked: boolean;
}

export default function Picker({ initial }: { initial?: string }) {
  const start = (KINDS.some((k) => k.value === initial) ? initial : 'any') as Kind;
  const [kind, setKind] = useState<Kind>(start);
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [length, setLength] = useState<'any' | 'short' | 'medium' | 'long'>('any');
  const [mode, setMode] = useState<'new' | 'again'>('new');
  const [services, setServices] = useState(false);
  const [upcoming, setUpcoming] = useState(false);
  const [decade, setDecade] = useState('any');
  const [wild, setWild] = useState<number | null>(null);
  const [result, setResult] = useState<PickResult | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<{ card: Card; song: Song | null }[]>([]);
  const [shown, setShown] = useState<{ card: Card; song: Song | null } | null>(null);
  const [landed, setLanded] = useState(0);
  const seen = useRef<number[]>([]);
  const qc = useQueryClient();
  // The genres and moods that exist for this kind: horror and comedy for films, RPGs and co-op
  // for games, funk and dreamy for music.
  const facets = useQuery({ queryKey: ['picker', 'facets', kind], queryFn: () => api<{ genres: Facet[]; moods: Facet[] }>('picker.facets', { kind }), staleTime: 300_000, placeholderData: (prev) => prev });
  const chooseKind = (k: Kind) => {
    if (k === kind) return;
    // A film genre means nothing for an album; start the new kind clean.
    setGenres([]);
    setMoods([]);
    setKind(k);
  };
  const myServices = useApp((s) => setting<number[]>(s.boot?.settings, 'my_providers', []).length);
  const watchable = kind === 'movie' || kind === 'tv' || kind === 'anime' || kind === 'any';

  // A filter changed mid-spin: spin again with it as soon as this one lands.
  const again = useRef(false);
  const spin = useCallback(async () => {
    if (spinning) {
      again.current = true;
      return;
    }
    setSpinning(true);
    setError(null);
    try {
      const params = { kind, genres, moods, length, mode, services: services && watchable, upcoming, decade: decade === 'any' ? null : Number(decade), wild, skip: seen.current };
      let r = await api<PickResult>('pick', params);
      if (!r.pick && seen.current.length) {
        // Out of fresh ones: start the cycle again.
        seen.current = [];
        r = await api<PickResult>('pick', { ...params, skip: [] });
      }
      if (r.pick) {
        seen.current = [r.pick.id, ...seen.current].slice(0, 40);
        // Fetch the cast (and the rest of the title's page) while the reel spins.
        if (r.pick.media === 'movie' || r.pick.media === 'tv') void qc.prefetchQuery({ queryKey: ['item', r.pick.id], queryFn: () => api('item', { id: r.pick!.id }), staleTime: 60_000 });
      }
      setResult(r);
      if (!r.pick) {
        setSpinning(false);
        setShown(null);
      }
    } catch (e) {
      setError(errorMessage(e));
      setSpinning(false);
    }
  }, [spinning, kind, genres, moods, length, mode, services, watchable, upcoming, decade, wild, qc]);

  // A new pick whenever a filter changes.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      void spin();
      return;
    }
    const t = setTimeout(() => void spin(), 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, genres, moods, length, mode, services, upcoming, decade, wild]);

  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    if (!spinning && again.current) {
      again.current = false;
      void spinRef.current();
    }
  }, [spinning]);

  const onLanded = useCallback(() => {
    setSpinning(false);
    if (!result?.pick) return;
    const entry = { card: result.pick, song: result.song };
    setShown(entry);
    setLanded((n) => n + 1);
    setHistory((h) => [entry, ...h.filter((x) => x.card.id !== entry.card.id)].slice(0, 8));
  }, [result]);

  // Space or R spins again.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || useApp.getState().item != null) return;
      if (e.key === 'r' || e.key === 'R' || (e.key === ' ' && (t === document.body || t.id === 'main'))) {
        e.preventDefault();
        void spin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spin]);

  const toggle = (set: typeof setMoods) => (f: string) => set((m) => (m.includes(f) ? m.filter((x) => x !== f) : [...m, f]));
  const lengths = LENGTHS[kind];
  const empty = result && !result.pick;

  return (
    <div className="px-(--pad) pb-10">
      <header className="mb-5 pt-2">
        <RiseText text="Pick for me" className="display text-[30px] font-bold leading-tight" />
        <p className="mt-1 text-subtext">Can't decide? Spin for something you'd probably like, or something you already loved.</p>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Your pick" className="min-w-0">
          <div className="mb-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                role="radio"
                aria-checked={kind === k.value}
                onClick={() => chooseKind(k.value)}
                className={cx('inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition-colors', kind === k.value ? 'bg-accent text-on-accent' : 'hairline bg-surface text-subtext hover:bg-hover hover:text-text')}
              >
                <Icon name={k.icon} size={15} />
                {k.label}
              </button>
            ))}
          </div>

          <div className="relative overflow-hidden rounded-[calc(var(--radius)+6px)] bg-surface">
            <Backdrop card={shown?.card ?? null} />
            <div className="relative grid gap-6 p-6 md:grid-cols-[220px_minmax(0,1fr)]">
              <Reel result={result} spinning={spinning} onLanded={onLanded} landed={landed} />
              <div className="flex min-h-[330px] min-w-0 flex-col" aria-live="polite" aria-busy={spinning}>
                {error ? (
                  <div className="m-auto max-w-sm text-center text-subtext">
                    <Icon name="alert" size={26} className="mx-auto mb-2 text-warn" />
                    {error}
                  </div>
                ) : empty ? (
                  <div className="m-auto max-w-sm text-center text-subtext">
                    <Icon name="dice" size={30} className="mx-auto mb-3 text-faint" />
                    <p className="font-medium text-text">Nothing fits all of that</p>
                    <p className="mt-1">Loosen a filter{mode === 'new' && !upcoming ? ', include upcoming,' : ''} or sync to bring in more titles.</p>
                  </div>
                ) : shown && !spinning ? (
                  <Result entry={shown} />
                ) : (
                  <div className="m-auto text-center text-subtext">
                    <p className="text-[15px]">Spinning…</p>
                  </div>
                )}
              </div>
            </div>
            <div className="relative flex flex-wrap items-center gap-3 border-t border-white/8 px-6 py-4">
              <Button variant="primary" size="lg" icon="dice" busy={spinning} onClick={() => void spin()}>
                {shown ? `Spin again` : 'Spin'}
              </Button>
              <span className="text-[13px] text-faint">
                Press <kbd>R</kbd> or <kbd>Space</kbd> to spin.{' '}
                {result && result.total > 0 && (
                  <span className="tnum">
                    {result.total.toLocaleString()} {result.total === 1 ? 'title fits' : 'titles fit'}.
                  </span>
                )}
              </span>
            </div>
          </div>

          {history.length > 1 && (
            <div className="mt-5">
              <h2 className="mb-2 text-[13px] font-semibold text-subtext">Earlier picks</h2>
              <ul className="flex flex-wrap gap-2">
                {history.slice(1).map((h) => (
                  <li key={h.card.id}>
                    <button type="button" onClick={() => setShown(h)} title={h.song ? `${h.song.title} · ${h.card.title}` : h.card.title} className="hairline block h-24 w-16 overflow-hidden rounded-control bg-strong transition-transform hover:-translate-y-0.5">
                      {h.card.poster && <img src={img(h.card.poster)} alt={h.card.title} className="h-full w-full object-cover" loading="lazy" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside aria-label="Narrow it down" className="flex flex-col gap-5 rounded-card bg-surface p-5">
          <Group title="What kind of pick">
            <div className="grid grid-cols-2 gap-1.5">
              <Chip selected={mode === 'new'} onClick={() => setMode('new')} icon="sparkles">
                New to me
              </Chip>
              <Chip selected={mode === 'again'} onClick={() => setMode('again')} icon="heart">
                Loved before
              </Chip>
            </div>
          </Group>
          <FacetGroup title="Genre" items={facets.data?.genres} chosen={genres} onToggle={toggle(setGenres)} onClear={() => setGenres([])} />
          <FacetGroup title="Mood" items={facets.data?.moods} chosen={moods} onToggle={toggle(setMoods)} onClear={() => setMoods([])} />
          <Group title="Length">
            <div className="grid grid-cols-2 gap-1.5">
              <Chip selected={length === 'any'} onClick={() => setLength('any')}>
                Any length
              </Chip>
              {(['short', 'medium', 'long'] as const).map((l, i) => (
                <Chip key={l} selected={length === l} onClick={() => setLength(l)}>
                  {lengths[i]}
                </Chip>
              ))}
            </div>
          </Group>
          <Group title="When">
            <Select label="Decade" value={decade} onChange={setDecade} options={[{ value: 'any', label: 'Any year' }, ...DECADES.map((d) => ({ value: String(d), label: `The ${String(d).slice(2)}s` }))]} />
            {mode === 'new' && (
              <label className="mt-2 flex items-center gap-2 text-[13px] text-subtext">
                <input type="checkbox" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} className="accent-(--accent)" />
                Include what isn't out yet
              </label>
            )}
          </Group>
          {watchable && (
            <Group title="Where">
              <label className={cx('flex items-center gap-2 text-[13px]', myServices ? 'text-subtext' : 'text-faint')}>
                <input type="checkbox" checked={services} disabled={!myServices} onChange={(e) => setServices(e.target.checked)} className="accent-(--accent)" />
                Only what's streaming on my services
              </label>
              {!myServices && (
                <button type="button" className="mt-1 text-left text-[12px] text-accent hover:underline" onClick={() => useApp.getState().navigate('/settings/streaming')}>
                  Choose your services in Settings
                </button>
              )}
            </Group>
          )}
          <Group title="How adventurous" hint={wild == null ? 'Follows your taste dial' : wild < 0.34 ? 'Close to your taste' : wild > 0.66 ? 'Anything that fits' : 'A bit of both'}>
            <input type="range" min={0} max={1} step={0.05} value={wild ?? 0.4} onChange={(e) => setWild(Number(e.target.value))} aria-label="How adventurous" className="w-full accent-(--accent)" />
            <div className="mt-1 flex justify-between text-[11px] text-faint">
              <span>Safe bets</span>
              <span>Wildcards</span>
            </div>
          </Group>
        </aside>
      </div>
    </div>
  );
}

/** A set of genre or mood chips: any of the chosen ones will do. Shows ten, with the rest a click away. */
function FacetGroup({ title, items, chosen, onToggle, onClear }: { title: string; items: Facet[] | undefined; chosen: string[]; onToggle: (f: string) => void; onClear: () => void }) {
  const [more, setMore] = useState(false);
  if (items && items.length === 0) return null;
  const shown = more ? (items ?? []) : (items ?? []).slice(0, 10);
  // Anything chosen stays visible even when the list is folded.
  const hidden = (items ?? []).filter((f) => chosen.includes(f.feature) && !shown.includes(f));
  return (
    <Group title={title} hint={chosen.length ? (chosen.length === 1 ? '1 chosen' : `${chosen.length} chosen: any of them`) : 'Any'}>
      <div className="flex flex-wrap gap-1.5">
        {!items && Array.from({ length: 6 }, (_, i) => <span key={i} className="skeleton h-8 w-20 rounded-full" />)}
        {[...shown, ...hidden].map((f) => (
          <Chip key={f.feature} selected={chosen.includes(f.feature)} onClick={() => onToggle(f.feature)}>
            <span className="capitalize">{f.label}</span>
            {f.liked && <Icon name="heart" size={11} className="ml-1 opacity-70" />}
          </Chip>
        ))}
        {(items?.length ?? 0) > 10 && (
          <button type="button" className="px-2 text-[13px] text-subtext hover:text-text" onClick={() => setMore((m) => !m)}>
            {more ? 'Fewer' : `${items!.length - 10} more`}
          </button>
        )}
        {chosen.length > 0 && (
          <button type="button" className="px-2 text-[13px] text-subtext hover:text-text" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
    </Group>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-faint">{title}</h3>
        {hint && <span className="text-[12px] text-faint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** The pick's art, blurred, behind the whole panel. */
function Backdrop({ card }: { card: Card | null }) {
  return <AnimatePresence initial={false}>{card?.poster && <motion.img key={card.id} src={img(card.poster)} alt="" aria-hidden="true" className="soft-art pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: 0.22 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} />}</AnimatePresence>;
}

const TILE = 330;

/**
 * A column of posters that spins and slows to a stop on the pick. The strip is the reel's other
 * candidates, repeated, with the pick last; it starts a few screens up and eases down onto it.
 */
function Reel({ result, spinning, onLanded, landed }: { result: PickResult | null; spinning: boolean; onLanded: () => void; landed: number }) {
  const calm = useCalm();
  const y = useMotionValue(0);
  const [strip, setStrip] = useState<Card[]>([]);
  const done = useRef(onLanded);
  done.current = onLanded;

  useEffect(() => {
    if (!result?.pick || !spinning) return;
    const others = result.reel.length ? result.reel : [result.pick];
    const filler: Card[] = [];
    const count = calm ? 0 : 14;
    for (let i = 0; i < count; i++) filler.push(others[i % others.length]);
    const next = [...filler, result.pick];
    setStrip(next);
    const end = -(next.length - 1) * TILE;
    if (calm) {
      y.set(end);
      done.current();
      return;
    }
    y.set(0);
    const controls = animate(y, end, { duration: 1.9, ease: [0.12, 0.8, 0.18, 1], onComplete: () => done.current() });
    return () => controls.stop();
  }, [result, spinning, calm, y]);

  const pick = result?.pick;
  return (
    <div className="relative mx-auto h-[330px] w-[220px] shrink-0">
      <div className="relative h-full w-full overflow-hidden rounded-card bg-strong shadow-[0_24px_60px_rgb(0_0_0/0.5)]" style={{ maskImage: spinning && !calm ? 'linear-gradient(transparent, #000 14%, #000 86%, transparent)' : undefined }}>
        <motion.div style={{ y }} className="will-change-transform">
          {strip.map((c, i) => (
            <div key={`${c.id}-${i}`} style={{ height: TILE }} className="grid place-items-center">
              {c.poster ? <img src={img(c.poster)} alt="" className={cx('h-full w-full', c.media === 'album' ? 'object-contain' : 'object-cover')} draggable={false} /> : <span className="p-4 text-center text-subtext">{c.title}</span>}
            </div>
          ))}
        </motion.div>
        {!pick && !spinning && (
          <div className="absolute inset-0 grid place-items-center text-faint">
            <Icon name="dice" size={40} />
          </div>
        )}
        {!spinning && pick && !calm && <motion.span key={landed} className="pointer-events-none absolute inset-0 bg-linear-to-tr from-transparent via-white/18 to-transparent" initial={{ x: '-120%' }} animate={{ x: '120%' }} transition={{ duration: 0.9, ease: 'easeInOut' }} />}
      </div>
      {!spinning && <Burst trigger={landed} size={260} />}
    </div>
  );
}

/**
 * The pick's top-billed cast, with headshots. Uses the same data as the title's page (fetched
 * while the reel spins), so opening the title afterwards is instant. A name opens that person's
 * page in Discover.
 */
function Cast({ id }: { id: number }) {
  const { data, isPending } = useQuery({ queryKey: ['item', id], queryFn: () => api<{ item: { data: Record<string, any> } }>('item', { id }), staleTime: 60_000 });
  const navigate = useApp((s) => s.navigate);
  const cast: { id?: number; name: string; character?: string; photo?: string | null }[] = (data?.item?.data?.cast ?? []).slice(0, 6);
  if (!isPending && cast.length === 0) return null;
  return (
    <div className="mt-1">
      <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-faint">Starring</h3>
      <ul className="flex flex-wrap gap-x-4 gap-y-3" aria-busy={isPending}>
        {isPending
          ? Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex w-16 flex-col items-center gap-1.5">
                <span className="skeleton h-14 w-14 rounded-full" />
                <span className="skeleton h-2.5 w-12 rounded" />
              </li>
            ))
          : cast.map((p) => (
              <li key={p.id ?? p.name} className="w-16">
                <button type="button" onClick={() => navigate(discoverPath(personFeature(p.name)))} title={p.character ? `${p.name} as ${p.character}` : p.name} className="group flex w-full flex-col items-center text-center">
                  {p.photo ? (
                    <img src={img(p.photo)} alt="" className="h-14 w-14 rounded-full object-cover ring-2 ring-transparent transition-shadow group-hover:ring-accent" loading="lazy" />
                  ) : (
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-strong text-lg font-semibold text-faint ring-2 ring-transparent group-hover:ring-accent">{p.name[0]}</span>
                  )}
                  <span className="mt-1.5 line-clamp-2 text-[12px] font-medium leading-tight group-hover:text-accent">{p.name}</span>
                  {p.character && <span className="line-clamp-1 w-full text-[11px] leading-tight text-faint">{p.character}</span>}
                </button>
              </li>
            ))}
      </ul>
    </div>
  );
}

function Result({ entry }: { entry: { card: Card; song: Song | null } }) {
  const { card, song } = entry;
  const openItem = useApp((s) => s.openItem);
  const quickAdd = useQuickAdd();
  const calm = useCalm();
  const sub = credit(card);
  const facts = [releaseLabel(card.release_date), runtimeLabel(card)].filter(Boolean);
  return (
    <motion.div key={`${card.id}-${song?.title ?? ''}`} initial={calm ? { opacity: 0 } : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 340, damping: 30 }} className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-2">
        <TypeBadge card={card} />
        <span className="tnum text-[13px] text-subtext">{facts.join(' · ')}</span>
      </div>
      {song ? (
        <>
          <h2 className="display text-[28px] font-bold leading-tight">{song.title}</h2>
          <p className="text-subtext">
            {song.artist}
            {song.n ? ` · track ${song.n} on ` : ' · from '}
            <button type="button" className="font-medium text-text hover:underline" onClick={() => openItem(card.id, 'picker')}>
              {card.title}
            </button>
            {song.ms ? (
              <span className="tnum">
                {' '}
                · {Math.floor(song.ms / 60000)}:{String(Math.round((song.ms % 60000) / 1000)).padStart(2, '0')}
              </span>
            ) : null}
          </p>
        </>
      ) : (
        <>
          <h2 className="display text-[28px] font-bold leading-tight">{card.title}</h2>
          {sub && <p className="text-subtext">{sub}</p>}
        </>
      )}
      {card.match_pct != null && (
        <div className="flex items-center gap-2 text-[13px] text-subtext">
          <MatchRing pct={card.match_pct} size={32} stroke={3} />
          match for you
        </div>
      )}
      {card.why.slice(0, 2).map((w) => (
        <Reason key={w} text={w} className="text-[14px] text-subtext" />
      ))}
      {card.overview && !song && <p className="clamp-3 text-[14px] text-subtext">{card.overview}</p>}
      {(card.media === 'movie' || card.media === 'tv') && !song && <Cast id={card.id} />}
      <div className="mt-auto flex flex-wrap gap-2 pt-3">
        {song ? (
          <>
            <Button variant="primary" icon="play" onClick={() => void openUrl(song.spotify)}>
              Play on Spotify
            </Button>
            <Button icon="external" onClick={() => void openUrl(song.youtube)}>
              YouTube Music
            </Button>
            <Button icon="chevronRight" onClick={() => openItem(card.id, 'picker')}>
              Album
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" icon="chevronRight" onClick={() => openItem(card.id, 'picker')}>
              Open
            </Button>
            {!card.done && (
              <Button icon={card.saved ? 'check' : 'plus'} onClick={() => void quickAdd(card)}>
                {card.saved ? 'Saved' : 'Save for later'}
              </Button>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}
