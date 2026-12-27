// Discover: ways in besides "best match first". A 3D shelf of top picks, moods to browse, rows
// built from your favourites, the people behind what you love, hidden gems and something
// different. A mood, genre or person opens its own page (/discover/<feature>).
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { discoverPath } from '@/lib/discover';
import { credit, noun, releaseLabel } from '@/lib/format';
import { img } from '@/lib/img';
import type { Card, Filters, Media } from '@/lib/types';
import { useApp } from '@/state/app';
import { CoverShelf, DealStack, Odometer, RiseText, WordRotate, useCalm } from '@/ui/anim';
import { CardGrid, GridSkeleton, MatchRing, TypeBadge } from '@/ui/Card';
import { useCardMenu } from '@/ui/CardMenu';
import { Icon, mediaIcon } from '@/ui/icons';
import { MenuButton } from '@/ui/overlays';
import { Button, EmptyState, ErrorState, PageHeader, Segmented, Select, Skeleton, cx } from '@/ui/primitives';
import { Row, RowSkeleton } from '@/ui/Row';
import { useOverride } from '../taste/Taste';
import { useAutoLoad } from '../shell/scrolling';

interface Mood {
  feature: string;
  label: string;
  count: number;
  liked: boolean;
  covers: { id: number; poster: string | null; media: string; title: string }[];
}
interface Person {
  feature: string;
  name: string;
  role: string;
  photo: string | null;
  poster: string | null;
  total: number;
  unseen: number;
}
interface Overview {
  personal: boolean;
  shelf: Card[];
  fresh?: Card[];
  moods: Mood[];
  because: { seed: Card; cards: Card[] }[];
  crossover?: { feature: string; label: string; media: Media; cards: Card[] }[];
  people: Person[];
  gems: Card[];
  different: Card[];
  archive: Card[];
}

const CROSS_NOUN: Record<Media, string> = { movie: 'films', tv: 'shows', game: 'games', album: 'music' };

const ROLE: Record<string, string> = { director: 'Director', writer: 'Writer', creator: 'Creator', composer: 'Composer', studio: 'Studio', network: 'Network', developer: 'Developer', publisher: 'Publisher', artist: 'Artist', label: 'Label', cast: 'Actor' };

export default function Discover({ feature }: { feature?: string }) {
  return feature ? <Browse key={feature} feature={feature} /> : <Overview />;
}

// ------------------------------------------------------------------ overview

function Overview() {
  const { data, error, refetch, isPending } = useQuery({ queryKey: ['discover'], queryFn: () => api<Overview>('discover') });
  const menu = useCardMenu();
  const navigate = useApp((s) => s.navigate);
  return (
    <div className="pb-6">
      <header className="px-(--pad) pb-2 pt-2">
        <RiseText text="Discover" className="display text-[30px] font-bold leading-tight" />
        <p className="mt-1 text-[17px] text-subtext">
          Find your next <WordRotate words={['film', 'show', 'game', 'album', 'anime', 'obsession']} className="font-semibold text-accent" />
        </p>
      </header>
      <div className="mx-(--pad) mb-4 mt-3 flex flex-wrap gap-2">
        <Button icon="sparkles" variant="primary" onClick={() => navigate(`/search/${encodeURIComponent('vibe:')}`)}>
          Describe a mood
        </Button>
        <Button icon="dice" onClick={() => useApp.getState().navigate('/pick')}>
          Pick for me
        </Button>
        <Button icon="play" onClick={() => navigate('/reel')}>
          Trailer reel
        </Button>
        <Button icon="star" onClick={() => navigate('/for-you/rate')}>
          Quick Rate
        </Button>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isPending || !data ? (
        <>
          <Skeleton className="mx-(--pad) mb-8 h-[330px] rounded-card!" />
          <RowSkeleton />
          <RowSkeleton />
        </>
      ) : data.shelf.length === 0 && data.moods.length === 0 ? (
        <EmptyState
          icon="compass"
          title="Nothing to explore yet"
          action={
            <Button variant="primary" icon="sync" onClick={() => void api('sync')}>
              Sync now
            </Button>
          }
        >
          Discover fills up from the titles Marquee knows about. Sync to bring in new and upcoming releases.
        </EmptyState>
      ) : (
        <>
          {data.shelf.length > 0 && <Shelf cards={data.shelf} />}
          {(data.fresh?.length ?? 0) > 0 && <Row id="discover-fresh" title="Just out, for you" subtitle="Released in the last three weeks and a good fit" cards={data.fresh!} onContext={menu.onContext} />}
          {data.moods.length > 0 && <Moods moods={data.moods} />}
          {data.because.map((b) => (
            <Row
              key={b.seed.id}
              id={`because-${b.seed.id}`}
              title={`Because you loved ${b.seed.title}`}
              subtitle="Shares its mood, themes and the people who made it"
              cards={b.cards}
              onContext={menu.onContext}
              action={
                <Button size="sm" variant="ghost" onClick={() => useApp.getState().openItem(b.seed.id, `because-seed-${b.seed.id}`)}>
                  Open {b.seed.media === 'album' ? 'album' : 'title'}
                </Button>
              }
            />
          ))}
          {data.crossover?.map((x) => (
            <Row
              key={x.feature}
              id={`cross-${x.feature}`}
              title={`${x.label[0].toUpperCase()}${x.label.slice(1)}, in ${CROSS_NOUN[x.media]}`}
              subtitle={`You love ${x.label}. You haven't tried much of it in ${CROSS_NOUN[x.media]} yet.`}
              cards={x.cards}
              onContext={menu.onContext}
              action={
                <Button size="sm" variant="ghost" onClick={() => navigate(discoverPath(x.feature))}>
                  More {x.label}
                </Button>
              }
            />
          ))}
          {data.people.length > 0 && <People people={data.people} />}
          {data.gems.length > 0 && <Row id="discover-gems" title="Hidden gems" subtitle="Strong matches that flew under the radar" cards={data.gems} onContext={menu.onContext} />}
          {data.different.length > 0 && <Row id="discover-different" title="Something different" subtitle="Well loved, a little outside what you usually pick" cards={data.different} onContext={menu.onContext} />}
          {data.archive.length > 0 && <Row id="discover-archive" title="From the archive" subtitle="Older titles that fit your taste" cards={data.archive} onContext={menu.onContext} />}
          {!data.personal && <p className="mx-(--pad) mt-2 rounded-card bg-surface px-5 py-4 text-subtext">Rate a few things (or connect a service) and Discover adds rows built from your favourites and the people you like.</p>}
        </>
      )}
      {menu.element}
    </div>
  );
}

/** The 3D shelf, with the front title's details beside it. */
function Shelf({ cards }: { cards: Card[] }) {
  const openItem = useApp((s) => s.openItem);
  const [active, setActive] = useState<Card | null>(cards[0] ?? null);
  const onActive = useCallback((c: Card) => setActive(c), []);
  const calm = useCalm();
  return (
    <section aria-label="Top picks for you" className="relative mx-(--pad) mb-10 overflow-hidden rounded-[calc(var(--radius)+6px)] bg-surface">
      {/* The front cover's art, blurred, as the backdrop. */}
      <AnimatePresence initial={false}>{active?.poster && <motion.img key={active.id} src={img(active.poster)} alt="" aria-hidden="true" className="soft-art opacity-30" initial={{ opacity: 0 }} animate={{ opacity: 0.3 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.6 }} />}</AnimatePresence>
      <div className="absolute inset-0 bg-linear-to-r from-bg/80 via-bg/30 to-bg/70" aria-hidden="true" />
      <div className="relative grid items-center gap-2 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(260px,340px)]">
        <CoverShelf cards={cards} onOpen={(c) => openItem(c.id, 'discover-shelf')} onActive={onActive} />
        <div className="min-h-44 px-7 pb-2 lg:pr-8" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {active && (
              <motion.div key={active.id} initial={calm ? { opacity: 0 } : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={calm ? { opacity: 0 } : { opacity: 0, x: -10 }} transition={{ duration: 0.25 }}>
                <div className="mb-2 flex items-center gap-2">
                  <TypeBadge card={active} />
                  <span className="tnum text-[13px] text-subtext">{releaseLabel(active.release_date)}</span>
                </div>
                <h2 className="display clamp-2 text-[26px] font-bold leading-tight">{active.title}</h2>
                {credit(active) && <p className="mt-1 truncate text-subtext">{credit(active)}</p>}
                {active.why[0] && <p className="clamp-2 mt-3 text-[14px] text-subtext">{active.why[0].replaceAll('*', '')}</p>}
                <div className="mt-4 flex items-center gap-3">
                  <Button variant="primary" icon="play" onClick={() => openItem(active.id, 'discover-shelf')}>
                    Details
                  </Button>
                  {active.match_pct != null && <MatchRing pct={active.match_pct} size={40} />}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <p className="mt-5 text-[12px] text-faint">Drag, click a side cover, or use ← → to turn the shelf.</p>
        </div>
      </div>
    </section>
  );
}

function Moods({ moods }: { moods: Mood[] }) {
  const navigate = useApp((s) => s.navigate);
  const [all, setAll] = useState(false);
  const extra = useQuery({ queryKey: ['discover', 'moods', 'all'], queryFn: () => api<Mood[]>('discover.moods', { limit: 60 }), enabled: all });
  const shown = all && extra.data ? extra.data : moods;
  return (
    <section aria-label="Browse by mood" className="mb-10 px-(--pad)">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[19px] font-semibold">Browse by mood</h2>
          <p className="mt-0.5 text-[13px] text-faint">Every medium at once: a mood you love in films finds games and albums too</p>
        </div>
        {!all && (
          <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
            All moods
          </Button>
        )}
      </div>
      <motion.ul className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(264px, 1fr))' }} initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.03 } } }}>
        {shown.map((m) => (
          <MoodTile key={m.feature} mood={m} onOpen={() => navigate(discoverPath(m.feature))} />
        ))}
      </motion.ul>
    </section>
  );
}

function MoodTile({ mood, onOpen }: { mood: Mood; onOpen: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <motion.li variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}>
      <button
        type="button"
        onClick={onOpen}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        className="hover-lift hairline group flex h-36 w-full items-center gap-3 overflow-hidden rounded-card bg-surface pl-4 pr-2 text-left transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-hover"
        aria-label={`${mood.label}, ${mood.count} ${noun(mood.count, 'title', 'titles')}`}
      >
        <span className="min-w-0 flex-1">
          <span className="clamp-2 block text-[17px] font-semibold capitalize leading-snug">{mood.label}</span>
          <span className="tnum mt-1 block text-[13px] text-faint">
            {mood.count} {noun(mood.count, 'title', 'titles')}
          </span>
          {mood.liked && (
            <span className="mt-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent/14 px-2 py-0.5 text-[11px] font-semibold text-accent">
              <Icon name="heart" size={11} /> You like this
            </span>
          )}
        </span>
        {mood.covers.length > 0 && (
          <span className="grid w-32 shrink-0 place-items-center">
            <DealStack covers={mood.covers} fanned={hover} className="scale-[0.8]" />
          </span>
        )}
      </button>
    </motion.li>
  );
}

function People({ people }: { people: Person[] }) {
  const navigate = useApp((s) => s.navigate);
  return (
    <section aria-label="People you keep coming back to" className="mb-10 px-(--pad)">
      <h2 className="text-[19px] font-semibold">People you keep coming back to</h2>
      <p className="mb-3 mt-0.5 text-[13px] text-faint">Directors, actors, studios, developers and artists behind what you love</p>
      <motion.ul className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }} initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.03 } } }}>
        {people.map((p) => (
          <motion.li key={p.feature} variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}>
            <button type="button" onClick={() => navigate(discoverPath(p.feature))} className="hover-lift hairline flex w-full items-center gap-3 rounded-card bg-surface p-3 text-left transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-hover">
              <Avatar name={p.name} photo={p.photo} poster={p.poster} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block truncate text-[13px] text-subtext">{ROLE[p.role] ?? 'Creator'}</span>
                <span className="tnum block text-[12px] text-faint">
                  {p.total} {noun(p.total, 'title', 'titles')}
                  {p.unseen > 0 ? ` · ${p.unseen} new to you` : ''}
                </span>
              </span>
              <Icon name="chevronRight" size={16} className="text-faint" />
            </button>
          </motion.li>
        ))}
      </motion.ul>
    </section>
  );
}

function Avatar({ name, photo, poster, size = 52 }: { name: string; photo: string | null; poster?: string | null; size?: number }) {
  const src = photo ?? poster ?? null;
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-strong text-[18px] font-semibold text-subtext" style={{ width: size, height: size }}>
      {src ? <img src={img(src)} alt="" className={cx('h-full w-full object-cover', !photo && 'opacity-80')} loading="lazy" /> : name[0]}
    </span>
  );
}

// ------------------------------------------------------------------ a mood, genre or person

interface BrowsePage {
  feature: string;
  cards: Card[];
  next: number | null;
  label?: string;
  role?: string;
  photo?: string | null;
  total?: number;
  by_media?: Partial<Record<Media, number>>;
  seen?: number;
  rated?: number;
  average?: number | null;
  weight?: number | null;
  mode?: 'pin' | 'block' | null;
  related?: { feature: string; label: string }[];
}

const MEDIA_NAME: Record<Media, string> = { movie: 'Movies', tv: 'TV', game: 'Games', album: 'Music' };

function Browse({ feature }: { feature: string }) {
  const person = feature.startsWith('c:');
  const [media, setMedia] = useState<'all' | Media>('all');
  const [sort, setSort] = useState(person ? 'date_desc' : 'match');
  const [hideDone, setHideDone] = useState(false);
  const navigate = useApp((s) => s.navigate);
  const menu = useCardMenu();
  const setOverride = useOverride();
  const filters: Filters = { media: media === 'all' ? undefined : [media], sort, hide_done: hideDone };
  const q = useInfiniteQuery({
    queryKey: ['discover', 'browse', feature, filters],
    queryFn: ({ pageParam }) => api<BrowsePage>('discover.browse', { feature, filters, offset: pageParam, limit: 60 }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next,
    placeholderData: (prev) => prev,
  });
  // The header facts (name, counts, related moods) don't change with the filters.
  const head = useQuery({ queryKey: ['discover', 'head', feature], queryFn: () => api<BrowsePage>('discover.browse', { feature, filters: {}, offset: 0, limit: 1 }) });
  const h = head.data;
  const sentinel = useRef<HTMLDivElement>(null);
  useAutoLoad(sentinel, !!q.hasNextPage, () => {
    if (!q.isFetchingNextPage) void q.fetchNextPage();
  });
  const cards = q.data?.pages.flatMap((p) => p.cards) ?? [];
  const label = h?.label ?? feature.slice(2).replace(/-/g, ' ');
  const kinds = (Object.keys(h?.by_media ?? {}) as Media[]).filter((m) => (h?.by_media?.[m] ?? 0) > 0);

  return (
    <>
      <div className="px-(--pad) pt-1">
        <button type="button" onClick={() => (history.length > 1 ? history.back() : navigate('/discover'))} className="mb-3 inline-flex items-center gap-1.5 rounded-control px-1 text-[13px] text-subtext hover:text-text">
          <Icon name="arrowLeft" size={15} /> Discover
        </button>
      </div>
      <PageHeader
        title={label}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{person ? (ROLE[h?.role ?? ''] ?? 'Creator') : feature.startsWith('g:') ? 'Genre' : 'Mood'}</span>
            {h?.total != null && (
              <span className="tnum">
                <Odometer value={h.total} /> {noun(h.total, 'title', 'titles')}
              </span>
            )}
            {!person && (
              <span className="tnum">
                <Odometer value={kinds.reduce((n, m) => n + (h?.by_media?.[m] ?? 0), 0)} /> to explore
              </span>
            )}
            {(h?.seen ?? 0) > 0 && <span className="tnum">{h!.seen} seen or played</span>}
            {h?.average != null && <span className="tnum">You rate them {h.average}★ on average</span>}
          </span>
        }
      >
        {person && h?.photo !== undefined && <Avatar name={label} photo={h.photo ?? null} size={64} />}
        <MenuButton
          label="Show more or less of this"
          items={[
            { id: 'pin', label: h?.mode === 'pin' ? 'Unpin' : 'Pin: show me more', icon: 'pin', checked: h?.mode === 'pin', run: () => void setOverride(feature, label, h?.mode === 'pin' ? null : 'pin').then(() => head.refetch()) },
            { id: 'block', label: h?.mode === 'block' ? 'Unblock' : 'Block: never recommend', icon: 'ban', checked: h?.mode === 'block', danger: h?.mode !== 'block', run: () => void setOverride(feature, label, h?.mode === 'block' ? null : 'block').then(() => head.refetch()) },
          ]}
        >
          {(open, isOpen) => (
            <Button icon={h?.mode === 'pin' ? 'pin' : h?.mode === 'block' ? 'ban' : 'heart'} onClick={open} aria-expanded={isOpen} aria-haspopup="menu">
              {h?.mode === 'pin' ? 'Pinned' : h?.mode === 'block' ? 'Blocked' : 'Tune'}
            </Button>
          )}
        </MenuButton>
      </PageHeader>
      {h?.related && h.related.length > 0 && (
        <div className="mx-(--pad) -mt-2 mb-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] text-faint">Goes well with</span>
          {h.related.map((r) => (
            <button key={r.feature} type="button" onClick={() => navigate(discoverPath(r.feature))} className="hairline rounded-full bg-surface px-3 py-1 text-[13px] capitalize text-subtext transition-colors hover:bg-hover hover:text-text">
              {r.label}
            </button>
          ))}
        </div>
      )}
      <div className="mx-(--pad) mb-5 flex flex-wrap items-center gap-3">
        {kinds.length > 1 && <Segmented label="Kind" size="sm" value={media} onChange={setMedia} options={[{ value: 'all', label: 'Everything' }, ...kinds.map((m) => ({ value: m, label: `${MEDIA_NAME[m]} ${h?.by_media?.[m] ?? ''}`, icon: mediaIcon[m] }))]} />}
        <label className="inline-flex items-center gap-2 text-[13px] text-subtext">
          <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-(--accent)" />
          Hide what I've seen
        </label>
        <Select
          label="Sort"
          className="ml-auto w-44"
          value={sort}
          onChange={setSort}
          options={[
            { value: 'match', label: 'Best match' },
            { value: 'date_desc', label: 'Newest first' },
            { value: 'date', label: 'Oldest first' },
            { value: 'popularity', label: 'Most popular' },
            { value: 'rating', label: 'Highest rated' },
          ]}
        />
      </div>
      {q.isPending ? (
        <GridSkeleton />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : cards.length === 0 ? (
        <EmptyState icon="compass" title="Nothing here yet">
          {hideDone || media !== 'all' ? 'Loosen a filter.' : 'Marquee doesn\u2019t know any titles for this yet. A sync brings in more.'}
        </EmptyState>
      ) : (
        <>
          <CardGrid cards={cards} origin={`discover-${feature}`} onContext={menu.onContext} showWhy={!person} />
          <div ref={sentinel} className="h-px" />
          {q.isFetchingNextPage && (
            <div className="mt-7">
              <GridSkeleton count={7} />
            </div>
          )}
        </>
      )}
      {menu.element}
    </>
  );
}
