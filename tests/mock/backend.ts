// A small fake engine for UI tests and for working on screens in a browser.
// It is only compiled into builds made with VITE_MOCK=1 and into the test runner; the release
// build never contains it. Everything here is invented test data, clearly not from any service.

import type { Card, ListEntry, ListInfo, Media, Notification, SourceStatus, Theme } from '../../src/lib/types';

type Handler = (payload: any) => void;

function poster(title: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 60% 42%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360} 55% 18%)"/></linearGradient></defs><rect width="300" height="450" fill="url(#g)"/><text x="24" y="400" font-family="sans-serif" font-size="26" font-weight="700" fill="white">${title.replace(/&/g, '&amp;').slice(0, 18)}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function day(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function theme(id: string, name: string, mode: 'dark' | 'light', background: string, surface: string, text: string, accent: string): Theme {
  const dark = mode === 'dark';
  return {
    schema: 1,
    id,
    name,
    description: `${name} test theme`,
    mode,
    backdrop: 'mica',
    transparency: 0.18,
    surfaceOpacity: 1,
    colors: { background, sidebar: background, surface, surfaceHover: surface, surfaceStrong: dark ? '#28282E' : '#DADDE3', text, subtext: dark ? '#B9B4AA' : '#3D4350', faint: dark ? '#898680' : '#5A6170', accent },
    marquee: { radius: 14, controlRadius: 10, blur: 24, shadow: 0.6, font: 'Inter Variable', displayFont: 'Inter Variable', motion: 1, glow: 0.5 },
    builtin: true,
  };
}

interface MockOptions {
  onboarded?: boolean;
  hasTaste?: boolean;
  offline?: boolean;
  /** Adds this many extra made-up titles, for testing long pages and scrolling. */
  big?: number;
}

export function createBackend(options: MockOptions = (globalThis as any).__MOCK_STATE__ ?? {}) {
  const listeners = new Map<string, Set<Handler>>();
  const emit = (event: string, payload: unknown) => listeners.get(event)?.forEach((h) => h(payload));
  const calls: { method: string; params: any }[] = [];
  const notes = new Map<number, string>();
  const targetsSet = new Map<number, number>();

  let nextId = 1;
  const mk = (media: Media, title: string, days: number, extra: Partial<Card> = {}): Card => {
    const id = nextId++;
    return {
      id,
      media,
      title,
      year: new Date(day(days)).getFullYear(),
      release_date: day(days),
      poster: poster(title, (id * 47) % 360),
      backdrop: null,
      overview: `${title} is a made-up ${media} used to test Marquee's screens.`,
      runtime: media === 'movie' ? 116 : media === 'tv' ? 48 : null,
      rating: 7.8,
      popularity: 100 - id,
      match_pct: 96 - id * 3,
      why: id % 2 ? ['Because you rated *Test Arrival* 5★'] : ['Because you play a lot of *Fixture Wilds*'],
      genres: media === 'album' ? ['Electronic'] : ['Science Fiction', 'Drama'],
      meta: media === 'album' ? { artist: 'The Fixtures', album_type: 'album' } : media === 'game' ? { platforms: ['PC'], price: { cents: 2499, currency: 'USD' }, discount: 0, trailer: { site: 'youtube', key: 'fixture' }, ttb: { quick: 6, main: 9.5, full: 22 } } : { trailer: { site: 'youtube', key: 'fixture' } },
      user_rating: null,
      done: false,
      saved: false,
      ...extra,
    };
  };
  const catalog: Card[] = [
    mk('movie', 'Signal From Europa', 2),
    mk('tv', 'The Long Orbit', -1, { meta: { seasons_count: 2, network: 'Test+' } }),
    mk('game', 'Hollow Lanterns', 5),
    mk('album', 'Neon Rain', 0),
    mk('movie', 'Paper Lighthouse', -3),
    mk('game', 'Tidewalker', 12, { meta: { platforms: ['PC'], price: { cents: 1999, currency: 'USD' }, discount: 40 } }),
    mk('tv', 'Quiet Harbor', 9),
    mk('album', 'Static Bloom', -6),
    mk('movie', 'Midnight Cartographers', 20),
    mk('game', 'Ember Atlas', -10),
    mk('album', 'Glass Weather', 15),
    mk('tv', 'Northlight', 30),
    mk('tv', 'Starlit Blade', 6, { meta: { anime: true, network: 'MAPPA' } }),
  ];
  const kinds: Media[] = ['movie', 'tv', 'game', 'album'];
  for (let i = 0; i < (options.big ?? 0); i++) catalog.push(mk(kinds[i % 4], `Fixture Title ${i + 1}`, (i % 120) - 60, { match_pct: 40 + (i % 55) }));
  const byId = (id: number) => catalog.find((c) => c.id === id);

  const settings: Record<string, any> = { onboarded: options.onboarded ?? true, region: 'US' };
  let hasTaste = options.hasTaste ?? true;
  const lists: { info: ListInfo; items: { id: number; sync_state: ListEntry['sync_state']; added_at: string }[] }[] = [
    ['watchlist', 'Watchlist'],
    ['play-later', 'Play Later'],
    ['listen-later', 'Listen Later'],
    ['favorites', 'Favorites'],
  ].map(([slug, name], i) => ({ info: { id: i + 1, slug, name, kind: 'system', mirror: null, count: 0, covers: [] }, items: [] }));
  const themes: Theme[] = [theme('marquee', 'Marquee', 'dark', '#0A0A0C', '#151518', '#F6F2EA', '#F2C14E'), theme('midnight', 'Midnight', 'dark', '#0B1020', '#141B30', '#EEF2FF', '#7AA2FF'), theme('pure-light', 'Pure Light', 'light', '#FFFFFF', '#F3F4F6', '#111318', '#B45309')];
  const sources: SourceStatus[] = [
    ['steam', 'Steam'],
    ['trakt', 'Trakt'],
    ['spotify', 'Spotify'],
    ['lastfm', 'Last.fm'],
    ['letterboxd', 'Letterboxd'],
    ['mal', 'MyAnimeList'],
    ['serializd', 'Serializd'],
    ['import', 'File import'],
  ].map(([id, name]) => ({ id, name, status: 'disconnected', account: null, last_sync: null, error: null, config: {}, configured: true, reads: ['History'], writes: id === 'trakt' ? ['Watchlist'] : [], note: `${name} test connection.` }));
  const notifications: Notification[] = [{ id: 1, kind: 'release', title: 'Neon Rain is out today', body: 'New album from The Fixtures', item_id: 4, created_at: new Date().toISOString(), read: false }];
  const overrides: { feature: string; label: string; mode: 'pin' | 'block' }[] = [];
  const dismissed = new Set<number>();

  const refresh = () => {
    for (const l of lists) {
      l.info.count = l.items.length;
      l.info.covers = l.items.slice(0, 4).map((i) => byId(i.id)?.poster ?? '');
    }
    for (const c of catalog) c.saved = lists.some((l) => l.items.some((i) => i.id === c.id));
  };
  const visible = () => catalog.filter((c) => !dismissed.has(c.id)).map((c) => (hasTaste ? c : { ...c, match_pct: null, why: [] }));
  const bootstrap = () => {
    refresh();
    return {
      version: '0.1.0',
      settings: { ...settings },
      sources: sources.map((s) => ({ ...s })),
      keys: ['tmdb', 'igdb_client_id', 'igdb_client_secret', 'lastfm_key', 'lastfm_secret', 'spotify_client_id', 'trakt_client_id', 'trakt_client_secret', 'steam', 'itad', 'mal_client_id', 'mal_client_secret'].map((name) => ({
        name,
        what: `Test key for ${name}`,
        url: 'https://example.test',
        set: name !== 'itad',
        custom: false,
        built_in: name !== 'itad',
      })),
      lists: lists.map((l) => ({ ...l.info })),
      themes: themes.map((t) => ({ ...t })),
      system_light: themes[2],
      unread: notifications.filter((n) => !n.read).length,
      pending_writes: 0,
      has_taste: hasTaste,
      onboarded: !!settings.onboarded,
      data_dir: 'C:\\Users\\test\\AppData\\Roaming\\Marquee',
    };
  };
  const fail = (kind: string, message: string) => Promise.reject({ kind, message });

  async function call(method: string, p: any): Promise<any> {
    calls.push({ method, params: p });
    if (options.offline && ['search', 'providers', 'taste.seeds'].includes(method)) return method === 'search' ? { cards: [], offline: true } : fail('offline', "You're offline.");
    switch (method) {
      case 'bootstrap':
        return bootstrap();
      case 'settings.set':
        settings[p.key] = p.value;
        return null;
      case 'keys.set':
        return bootstrap().keys;
      case 'home': {
        const cards = visible();
        return {
          hero: cards.slice(0, 3),
          rows: [
            { id: 'week', title: 'Out This Week', subtitle: 'Fresh releases that fit your taste', cards: cards.filter((c) => c.release_date! <= day(7) && c.release_date! >= day(-7)) },
            { id: 'soon', title: 'Coming Soon', subtitle: 'On the way', cards: cards.filter((c) => c.release_date! > day(7)) },
          ],
          personal: hasTaste,
          counts: { items: catalog.length, events: hasTaste ? 12 : 0 },
        };
      }
      case 'for_you': {
        const media: string[] | undefined = p.filters?.media;
        const cards = visible().filter((c) => !media?.length || media.includes(c.media));
        const at = p.offset ?? 0;
        const size = p.limit ?? 40;
        return { cards: cards.slice(at, at + size), next: at + size < cards.length ? at + size : null, total: cards.length };
      }
      case 'hub': {
        const all = visible().filter((c) => (p.media === 'anime' ? !!c.meta?.anime && (!p.filters?.media?.length || p.filters.media.includes(c.media)) : c.media === p.media && !(p.media === 'tv' && c.meta?.anime)));
        const at = p.offset ?? 0;
        const size = p.limit ?? 60;
        return {
          cards: all.slice(at, at + size),
          next: at + size < all.length ? at + size : null,
          genres: [{ id: 'Science Fiction', count: 3 }],
          platforms: p.media === 'game' ? ['PC'] : [],
        };
      }
      case 'discover': {
        const cards = visible();
        const mood = (feature: string, label: string) => ({ feature, label, count: cards.length, liked: feature === 't:cozy', covers: cards.slice(0, 3).map((c) => ({ id: c.id, poster: c.poster, media: c.media, title: c.title })) });
        return {
          personal: hasTaste,
          shelf: cards.filter((c) => !c.done).slice(0, 9),
          moods: [mood('t:cozy', 'cozy vibes'), mood('t:melancholic', 'melancholy'), mood('t:space', 'space'), mood('t:mystery', 'mysteries')],
          fresh: cards.slice(3, 9),
          because: hasTaste ? [{ seed: cards[0], cards: cards.slice(1, 9) }] : [],
          crossover: hasTaste ? [{ feature: 't:melancholic', label: 'melancholy', media: 'album', cards: cards.slice(0, 7) }] : [],
          people: hasTaste ? [{ feature: 'c:test-director', name: 'Test Director', role: 'director', photo: null, poster: cards[0]?.poster ?? null, total: 4, unseen: 3, weight: 1 }] : [],
          gems: hasTaste ? cards.slice(2, 10) : [],
          different: hasTaste ? cards.slice(4, 12) : [],
          archive: [],
        };
      }
      case 'discover.moods':
        return [
          { feature: 't:cozy', label: 'cozy vibes', count: 6, liked: true, covers: [] },
          { feature: 't:melancholic', label: 'melancholy', count: 5, liked: false, covers: [] },
          { feature: 't:space', label: 'space', count: 4, liked: true, covers: [] },
        ];
      case 'discover.browse': {
        const media: string[] | undefined = p.filters?.media;
        const all = visible().filter((c) => !media?.length || media.includes(c.media));
        const at = p.offset ?? 0;
        const size = p.limit ?? 60;
        const person = String(p.feature).startsWith('c:');
        const by: Record<string, number> = {};
        for (const c of visible()) by[c.media] = (by[c.media] ?? 0) + 1;
        return {
          feature: p.feature,
          cards: all.slice(at, at + size),
          next: at + size < all.length ? at + size : null,
          label: person ? 'Test Director' : 'cozy vibes',
          role: person ? 'director' : undefined,
          photo: person ? null : undefined,
          total: person ? visible().length : undefined,
          by_media: by,
          seen: 2,
          rated: 1,
          average: 4.5,
          weight: 0.8,
          mode: null,
          related: person ? undefined : [{ feature: 't:melancholic', label: 'melancholy' }],
        };
      }
      case 'picker.facets': {
        const music = p.kind === 'album' || p.kind === 'song';
        const games = p.kind === 'game';
        const f = (feature: string, label: string, liked = false) => ({ feature, label, count: 5, liked });
        return {
          genres: music ? [f('g:funk', 'funk'), f('g:shoegaze', 'shoegaze')] : games ? [f('g:rpg', 'RPGs'), f('g:platformer', 'platformer')] : [f('g:horror', 'horror', true), f('g:comedy', 'comedy'), f('g:sci-fi', 'sci-fi')],
          moods: music ? [f('t:groovy', 'groove'), f('t:dreamy', 'dreamy moods')] : games ? [f('t:co-op', 'co-op'), f('t:cozy', 'cozy vibes')] : [f('t:dark', 'dark tone', true), f('t:slow-burn', 'slow burns')],
        };
      }
      case 'pick': {
        const pool = visible().filter((c) => (p.kind === 'any' || !p.kind ? true : p.kind === 'song' ? c.media === 'album' : p.kind === 'anime' ? !!c.meta?.anime : c.media === p.kind) && !(p.skip ?? []).includes(c.id) && (p.mode === 'again' ? c.done : !c.done));
        const pick = pool[0] ?? null;
        return {
          pick,
          reel: visible()
            .filter((c) => c.id !== pick?.id)
            .slice(0, 10),
          total: pool.length,
          song: p.kind === 'song' && pick ? { title: 'A Walk', n: 2, ms: 300000, artist: 'Test Artist', spotify: 'https://open.spotify.com/search/x', youtube: 'https://music.youtube.com/search?q=x' } : null,
        };
      }
      case 'tracked_shows':
        return [];
      case 'calendar':
        return visible()
          .filter((c) => c.release_date! >= p.from && c.release_date! <= p.to)
          .map((card) => ({ date: card.release_date, kind: 'release', label: card.title, card, pinned: false }));
      case 'reel': {
        const skip: number[] = p.skip ?? [];
        return visible()
          .filter((c) => c.meta?.trailer && !c.done && !skip.includes(c.id) && (p.media == null || p.media === 'any' || c.media === p.media))
          .slice(0, 12);
      }
      case 'backlog': {
        const games = visible().filter((c) => c.media === 'game' && !c.done);
        const sorted = p.sort === 'shortest' ? [...games].sort((a, b) => (a.meta?.ttb?.main ?? 1e9) - (b.meta?.ttb?.main ?? 1e9)) : games;
        const hours = games.reduce((n, c) => n + (c.meta?.ttb?.main ?? 0), 0);
        return {
          cards: sorted,
          next: sorted[0] ? { card: sorted[0], reason: 'A strong match you can finish this weekend.' } : null,
          counts: { all: games.length, play_later: games.filter((c) => c.saved).length, unplayed: 0 },
          hours,
          with_length: games.filter((c) => c.meta?.ttb?.main).length,
          lengths_available: true,
        };
      }
      case 'wrapped': {
        const pick = (m: string) =>
          visible()
            .filter((c) => c.media === m)
            .slice(0, 5);
        const year = p.year ?? new Date().getFullYear();
        return {
          year,
          years: [year, year - 1],
          complete: year < new Date().getFullYear(),
          totals: { hours: 612, titles: 148, rated: 97, avg_rating: 3.8 },
          movies: { count: 64, hours: 121, best: pick('movie') },
          tv: { shows: 18, episodes: 214, hours: 160, best: pick('tv') },
          games: { count: 22, hours: 331, top: pick('game').map((card, i) => ({ card, hours: 90 - i * 15 })), best: [], hours_since: `${year}-01-01` },
          music: {
            best: pick('album'),
            source: 'lastfm',
            scrobbles: 8420,
            hours: 491,
            top_artists: [
              { name: 'Boards of Canada', plays: 612 },
              { name: 'Vangelis', plays: 401 },
            ],
            top_albums: [],
            artists_count: 310,
          },
          months: [8, 12, 30, 22, 14, 9, 11, 16, 25, 19, 13, 7],
          busiest: { month: 3, count: 30 },
          creators: [
            { name: 'Denis Villeneuve', role: 'director', count: 4 },
            { name: 'Supergiant Games', role: 'developer', count: 2 },
          ],
          taste: [
            { feature: 'g:sci-fi', label: 'sci-fi', weight: 1, new: false },
            { feature: 't:melancholic', label: 'melancholic', weight: 0.7, new: true },
          ],
          adventurous: pick('movie')[1] ?? null,
          first: pick('movie')[0] ?? null,
        };
      }
      case 'surprise': {
        const skip: number[] = p.skip ?? [];
        const today = new Date().toISOString().slice(0, 10);
        const pool = visible().filter((c) => !c.done && c.poster && (p.media == null || p.media === 'any' || (p.media === 'anime' ? !!c.meta?.anime : c.media === p.media && !(p.media === 'tv' && c.meta?.anime))) && !skip.includes(c.id) && (p.upcoming || (c.release_date ?? '9') <= today));
        return pool[Math.floor(Math.random() * pool.length)] ?? null;
      }
      case 'quick_rate':
        return visible()
          .filter((c) => c.user_rating == null)
          .slice(0, p.limit ?? 24);
      case 'today':
        return visible().filter((c) => c.release_date === day(0));
      case 'note.set':
        if (p.text) notes.set(p.id, p.text);
        else notes.delete(p.id);
        return null;
      case 'price_target.set':
        if (p.cents) targetsSet.set(p.id, p.cents);
        else targetsSet.delete(p.id);
        return null;
      case 'export.letterboxd':
        return { count: 3 };
      case 'item': {
        const card = byId(p.id);
        if (!card) return fail('error', "That title isn't in Marquee anymore.");
        refresh();
        const targets = [
          card.media === 'movie' && { id: 'letterboxd:watchlist', label: 'Letterboxd watchlist', hint: 'Opens the film page', ready: true },
          (card.media === 'movie' || card.media === 'tv') && { id: 'trakt:watchlist', label: 'Trakt watchlist', ready: sources[1].status === 'connected' },
          card.media === 'game' && { id: 'steam:wishlist', label: 'Steam wishlist', hint: 'Opens the store page', ready: sources[0].status === 'connected' },
          card.media === 'album' && { id: 'spotify:library', label: 'Spotify library', ready: sources[2].status === 'connected' },
        ].filter(Boolean);
        return {
          item: {
            id: card.id,
            media: card.media,
            title: card.title,
            year: card.year,
            release_date: card.release_date,
            poster: card.poster,
            backdrop: null,
            overview: card.overview,
            runtime: card.runtime,
            rating: card.rating,
            data: {
              genres: card.genres,
              artist: card.meta.artist,
              creators: [{ name: 'Test Director', role: 'director' }],
              cast:
                card.media === 'movie' || card.media === 'tv'
                  ? [
                      { id: 1, name: 'Ada Lead', character: 'The Hero', photo: poster('Ada', 120) },
                      { id: 2, name: 'Ben Second', character: 'The Friend', photo: null },
                    ]
                  : [],
              seasons: card.media === 'tv' ? [{ number: 1, name: 'Season 1', episodes: 2, air_date: day(-400), poster: null }] : undefined,
            },
            ids: card.media === 'tv' ? { tmdb: '900' } : {},
            detail_level: 2,
          },
          card: { ...card },
          match_pct: hasTaste ? card.match_pct : null,
          why: hasTaste ? card.why : [],
          where:
            card.media === 'game'
              ? { price: card.meta.price, discount: card.meta.discount, store_url: 'https://example.test/store' }
              : card.media === 'album'
                ? { spotify: 'https://example.test/spotify', lastfm: 'https://example.test/lastfm' }
                : { providers: { stream: [{ id: 8, name: 'Test+', logo: null }], rent: [], buy: [], free: [], link: 'https://example.test/watch' } },
          similar: { same: catalog.filter((c) => c.media === card.media && c.id !== card.id), cross: { game: catalog.filter((c) => c.media === 'game' && c.id !== card.id).slice(0, 2) } },
          in_lists: lists.flatMap((l) => l.items.filter((i) => i.id === card.id).map((i) => ({ list_id: l.info.id, sync_state: i.sync_state }))),
          following: { item: false, artist: card.media === 'album' ? false : null, franchise: null },
          events: card.user_rating ? [{ source: 'marquee', kind: 'rating', value: card.user_rating, at: new Date().toISOString() }] : [],
          moods: [{ feature: 't:space', label: 'Space', weight: 1 }],
          targets,
          seriesgraph: card.media === 'tv' ? 'https://seriesgraph.com/show/900' : null,
          my_note: notes.get(card.id) ?? null,
          price_target: targetsSet.get(card.id) ?? null,
          collection:
            card.media === 'movie'
              ? (() => {
                  const parts = catalog.filter((c) => c.media === 'movie').slice(0, 3);
                  return parts.some((c) => c.id === card.id) ? { id: 1, name: 'The Fixture Saga', seen: parts.filter((c) => c.done).length, total: parts.length, parts } : null;
                })()
              : null,
          letterboxd: card.media === 'movie' ? 'https://letterboxd.com/tmdb/900' : null,
          mal: null,
          offline: false,
          note: null,
        };
      }
      case 'item.episodes':
        return {
          seasons: [
            [
              { season: 1, number: 1, name: 'Pilot', air_date: day(-400), rating: 8.1, votes: 120 },
              { season: 1, number: 2, name: 'Drift', air_date: day(-393), rating: 6.4, votes: 98 },
            ],
          ],
          average: 7.3,
          source: 'IMDb',
          imdb: { rating: 8.4, votes: 52000, url: 'https://www.imdb.com/title/tt0000001/' },
          attribution: 'Information courtesy of IMDb (https://www.imdb.com). Used with permission.',
        };
      case 'search.local': {
        const q = String(p.query).toLowerCase();
        return { cards: catalog.filter((c) => c.saved && c.title.toLowerCase().includes(q)), lists: lists.filter((l) => l.info.name.toLowerCase().includes(q)).map((l) => ({ id: l.info.id, name: l.info.name })) };
      }
      case 'search': {
        const q = String(p.query).toLowerCase();
        return { cards: catalog.filter((c) => c.title.toLowerCase().includes(q) && (!p.media || c.media === p.media)), offline: false };
      }
      case 'vibe':
        return { cards: catalog.slice(0, 4), understood: ['cozy'], media: [], like: [] };
      case 'add': {
        const card = byId(p.id)!;
        const target = String(p.target);
        const def = { movie: 0, tv: 0, game: 1, album: 2 }[card.media];
        const list = target.startsWith('list:') ? lists.find((l) => l.info.id === Number(target.slice(5)))! : lists[def];
        if (!list.items.some((i) => i.id === card.id)) list.items.unshift({ id: card.id, sync_state: target.startsWith('list:') ? 'local' : 'pending', added_at: new Date().toISOString() });
        refresh();
        if (target === 'letterboxd:watchlist' || target === 'steam:wishlist') return { sync_state: 'pending', pushed: { state: 'opened', hint: `Opened ${card.title} so you can finish adding it.` } };
        return { sync_state: 'local', pushed: null };
      }
      case 'remove': {
        const list = lists.find((l) => l.info.id === p.list_id);
        if (list) list.items = list.items.filter((i) => i.id !== p.id);
        refresh();
        return { removed: true };
      }
      case 'rate': {
        const card = byId(p.id);
        if (card) card.user_rating = p.stars > 0 ? p.stars : null;
        hasTaste = true;
        return { pushed: [] };
      }
      case 'done': {
        const card = byId(p.id);
        if (card) card.done = !!p.done;
        return { pushed: [] };
      }
      case 'dismiss':
        if (p.reason !== 'seen') dismissed.add(p.id);
        return null;
      case 'undismiss':
        dismissed.delete(p.id);
        return null;
      case 'more_like':
      case 'follow':
      case 'unfollow':
        return null;
      case 'follows':
        return [];
      case 'lists':
        refresh();
        return lists.map((l) => ({ ...l.info }));
      case 'list': {
        refresh();
        const list = lists.find((l) => l.info.id === p.id);
        if (!list) return fail('error', "That list doesn't exist.");
        return { info: { ...list.info }, entries: list.items.map((i) => ({ ...byId(i.id)!, sync_state: i.sync_state, added_at: i.added_at, note: null })) };
      }
      case 'list.create': {
        const id = Math.max(...lists.map((l) => l.info.id)) + 1;
        lists.push({ info: { id, slug: `custom-${id}`, name: p.name, kind: 'custom', mirror: null, count: 0, covers: [] }, items: [] });
        return { id };
      }
      case 'list.rename':
        lists.find((l) => l.info.id === p.id)!.info.name = p.name;
        return null;
      case 'list.delete':
        lists.splice(
          lists.findIndex((l) => l.info.id === p.id),
          1,
        );
        return null;
      case 'list.reorder': {
        const list = lists.find((l) => l.info.id === p.id)!;
        list.items.sort((a, b) => p.item_ids.indexOf(a.id) - p.item_ids.indexOf(b.id));
        return null;
      }
      case 'list.mirror':
        lists.find((l) => l.info.id === p.id)!.info.mirror = p.mirror ?? null;
        return null;
      case 'list.bulk': {
        const list = lists.find((l) => l.info.id === p.id)!;
        if (p.action === 'remove' || p.action === 'move') list.items = list.items.filter((i) => !p.item_ids.includes(i.id));
        if (p.action === 'copy' || p.action === 'move') for (const id of p.item_ids) await call('add', { id, target: `list:${p.to}` });
        if (p.action === 'done') for (const id of p.item_ids) byId(id)!.done = true;
        refresh();
        return { count: p.item_ids.length };
      }
      case 'list.markdown': {
        const list = lists.find((l) => l.info.id === p.id)!;
        return `# ${list.info.name}\n\n${list.items.map((i) => `- **${byId(i.id)!.title}**`).join('\n')}\n`;
      }
      case 'taste.builder': {
        const chip = (feature: string, label: string, choice: string | null = null, extra = {}) => ({ feature, label, count: 12, choice, learned: feature === 'g:sci-fi' ? 0.8 : null, ...extra });
        const genres = [chip('g:sci-fi', 'sci-fi', 'love'), chip('g:horror', 'horror'), chip('g:drama', 'drama', 'like'), chip('g:comedy', 'comedy'), chip('g:romance', 'romance', 'dislike')];
        return {
          sections: { movie: { genres, rated: 3 }, tv: { genres, rated: 1 }, anime: { genres, rated: 0 }, game: { genres, rated: 2 }, album: { genres, rated: 0 } },
          themes: [chip('t:cozy', 'cozy'), chip('t:melancholic', 'melancholic', 'like'), chip('t:gore', 'gore', 'block')],
          creators: [chip('c:denis-villeneuve', 'Denis Villeneuve', 'love', { role: 'director', yours: 3 }), chip('c:supergiant-games', 'Supergiant Games', null, { role: 'developer', yours: 1 })],
          other: [],
          counts: { loved: 2, liked: 2, disliked: 1, blocked: 1 },
          dial: 0.5,
        };
      }
      case 'taste.creators':
        return [{ feature: 'c:hayao-miyazaki', label: 'Hayao Miyazaki', count: 4, choice: null, learned: null, role: 'director', yours: 0 }];
      case 'taste.to_rate':
        return visible()
          .filter((c) => !c.user_rating && !(p.skip ?? []).includes(c.id) && (p.section === 'anime' ? !!c.meta?.anime : c.media === p.section))
          .slice(0, p.limit ?? 24);
      case 'ratings': {
        const rated = visible().filter((c) => c.user_rating);
        return {
          items: rated.map((card) => ({ card, stars: card.user_rating, at: '2026-11-01T00:00:00Z', source: 'marquee' })),
          next: null,
          histogram: [0, 0, 0, 1, 0, 2, 1, 3, 1, 2],
          total: rated.length,
          average: 3.9,
          sections: { movie: rated.filter((c) => c.media === 'movie').length, tv: 0, anime: 0, game: 0, album: 0 },
        };
      }
      case 'taste':
        return {
          empty: !hasTaste,
          media: {
            movie: { genres: [{ feature: 'g:science-fiction', label: 'Science Fiction', weight: 1 }], themes: [{ feature: 't:space', label: 'Space', weight: 1 }] },
            tv: { genres: [], themes: [] },
            game: { genres: [{ feature: 'g:adventure', label: 'Adventure', weight: 1 }], themes: [{ feature: 't:space', label: 'Space', weight: 0.8 }] },
            album: { genres: [], themes: [] },
          },
          dna: [
            { feature: 't:space', label: 'Space', weight: 1, support: 4, media: { movie: 0.5, tv: 0, game: 0.5, album: 0 }, spans: 2 },
            { feature: 't:melancholic', label: 'melancholy', weight: 0.8, support: 3, media: { movie: 0.3, tv: 0.2, game: 0.1, album: 0.4 }, spans: 4 },
            { feature: 't:cozy', label: 'cozy vibes', weight: 0.7, support: 3, media: { movie: 0.1, tv: 0.2, game: 0.7, album: 0 }, spans: 3 },
            { feature: 't:mystery', label: 'mysteries', weight: 0.6, support: 2, media: { movie: 0.4, tv: 0.6, game: 0, album: 0 }, spans: 2 },
            { feature: 't:dreamy', label: 'dreamy moods', weight: 0.5, support: 2, media: { movie: 0, tv: 0, game: 0.2, album: 0.8 }, spans: 2 },
            { feature: 't:epic', label: 'epic scale', weight: 0.45, support: 2, media: { movie: 0.5, tv: 0, game: 0.5, album: 0 }, spans: 2 },
          ],
          creators: [{ feature: 'c:test-director', label: 'Test Director', role: 'director', weight: 1 }],
          decades: [{ decade: '2010s', media: { movie: 2, game: 1 }, total: 3 }],
          adventurous: 42,
          dial: settings.taste?.dial ?? 0.35,
          source_weights: settings.taste?.source_weights ?? {},
          sources: [{ source: 'marquee', events: 12 }],
          overrides: [...overrides],
          disliked: [],
          stats: {
            monthly: [{ month: day(0).slice(0, 7), watched: 6.5, listened: 12 }],
            played_hours: 120,
            played_recent_hours: 4.5,
            top_year: { movie: catalog.filter((c) => c.user_rating && c.media === 'movie'), tv: [], game: [], album: [] },
            year: new Date().getFullYear(),
            streak_weeks: 3,
            longest_streak_weeks: 5,
            counts: { rated: 12, watched: 30, games: 8, artists: 20 },
          },
          vocabulary: [
            { feature: 't:space', label: 'Space' },
            { feature: 't:cozy', label: 'Cozy' },
          ],
        };
      case 'taste.override': {
        const i = overrides.findIndex((o) => o.feature === p.feature);
        if (i >= 0) overrides.splice(i, 1);
        if (p.mode) overrides.push({ feature: p.feature, label: p.feature === 't:cozy' ? 'Cozy' : 'Space', mode: p.mode });
        return null;
      }
      case 'taste.reset':
        overrides.length = 0;
        return { removed: 3 };
      case 'taste.seeds':
        return { cards: catalog.map((c) => ({ ...c })), missing: [] };
      case 'taste.seed':
        hasTaste = hasTaste || (p.ids ?? []).length > 0;
        return { scored: catalog.length };
      case 'sources':
        return sources.map((s) => ({ ...s }));
      case 'connect.lastfm':
      case 'connect.letterboxd':
      case 'connect.steam_id':
      case 'connect.steam':
      case 'connect.spotify':
      case 'connect.mal': {
        const id = method.split('.')[1];
        const s = sources.find((x) => x.id === id)!;
        s.status = 'connected';
        s.account = p.username ?? p.steamid ?? 'tester';
        s.config = { username: p.username };
        emit('sources:changed', { id });
        return { account: s.account };
      }
      case 'connect.trakt.start':
        return { user_code: 'TEST1234', verification_url: 'https://trakt.tv/activate', device_code: 'device', interval: 5, expires_in: 600 };
      case 'connect.trakt.poll':
        return { account: null };
      case 'connect.lastfm.auth_start':
        return { token: 'tok' };
      case 'connect.lastfm.auth_finish':
        return { account: 'tester' };
      case 'connect.mal.signin': {
        const s = sources.find((x) => x.id === 'mal')!;
        Object.assign(s, { status: 'connected', account: 'tester', config: { username: 'tester', can_write: true } });
        return { account: 'tester' };
      }
      case 'imdb.refresh':
        return { episodes: 812345, storage: await call('storage', {}) };
      case 'imdb.remove':
        return call('storage', {});
      case 'disconnect': {
        const s = sources.find((x) => x.id === p.source)!;
        Object.assign(s, { status: 'disconnected', account: null, last_sync: null, config: {} });
        return null;
      }
      case 'sync': {
        emit('sync:progress', { label: 'Reading your history', pct: 0.3 });
        await new Promise((r) => setTimeout(r, 15));
        emit('sync:progress', { label: 'Scoring new releases', pct: 0.8 });
        await new Promise((r) => setTimeout(r, 15));
        settings.last_sync = { at: new Date().toISOString(), offline: !!options.offline };
        for (const s of sources) if (s.status === 'connected') s.last_sync = new Date().toISOString();
        emit('sync:progress', { label: 'Up to date', pct: 1 });
        emit('sync:done', { offline: !!options.offline, events: 0, warnings: [] });
        return { offline: !!options.offline, events: 0, scored: catalog.length, warnings: [] };
      }
      case 'spotify.playlists':
        return [];
      case 'spotify.create_playlist':
        return { id: 'new-playlist' };
      case 'letterboxd.export_steps':
        return ['Open letterboxd.com and sign in.', 'Go to Settings → Data.', 'Click "Export your data".', 'Drop that zip here.'];
      case 'import.preview':
        return {
          columns: ['Title', 'Rating'],
          sample: [['Fixture Wilds', '10']],
          rows: 1,
          mapping: { media: 'game', title: 'Title', year: null, date: null, rating: 'Rating', rating_scale: 'auto', artist: null, artist_extra: null, imdb_id: null, tmdb_id: null, steam_id: null, status: null, liked: null, as_wishlist: false },
          recognised: null,
        };
      case 'import.run':
        hasTaste = true;
        return { events: 1, wishlist: 0, skipped: 0 };
      case 'import.letterboxd':
        return { counts: { ratings: 2 } };
      case 'notifications':
        return notifications.map((n) => ({ ...n }));
      case 'notifications.read':
        for (const n of notifications) if (p.id == null || n.id === p.id) n.read = true;
        return null;
      case 'notifications.clear':
        notifications.length = 0;
        return null;
      case 'providers':
        return [
          { id: 8, name: 'Test+', logo: null },
          { id: 9, name: 'Fixtureflix', logo: null },
        ];
      case 'storage':
        return { images_bytes: 52_000_000, images: 310, image_cap_bytes: 1_073_741_824, database_bytes: 4_200_000, cached_responses: 88, backups_bytes: 0, imdb_bytes: 0, imdb_updated_at: null, data_dir: 'C:\\Users\\test\\AppData\\Roaming\\Marquee' };
      case 'cache.clear':
        return { images_bytes: 0, images: 0, image_cap_bytes: 1_073_741_824, database_bytes: 4_200_000, cached_responses: 0, backups_bytes: 0, imdb_bytes: 0, imdb_updated_at: null, data_dir: 'C:\\Users\\test\\AppData\\Roaming\\Marquee' };
      case 'diagnostics':
        return 'Marquee 0.1.0 (test)\n';
      case 'backup.list':
        return [];
      case 'backup.create':
        return { path: 'C:\\backups\\marquee-test.marqueebackup' };
      case 'backup.preview':
        return {
          manifest: { version: '0.1.0', created_at: new Date().toISOString(), automatic: false, counts: { items: 12, ratings: 3, events: 9, lists: 4, list_items: 2, follows: 0, connections: 0 } },
          themes: [],
          current: { items: 12, ratings: 3, events: 9, lists: 4, list_items: 2, follows: 0, connections: 0 },
          path: p.path,
        };
      case 'backup.restore':
      case 'export.library':
      case 'export.ics':
      case 'theme.export':
      case 'theme.delete':
        return null;
      case 'export.calendar_file':
        return { path: 'C:\\Users\\test\\Marquee\\marquee.ics' };
      case 'data.delete_all':
        if (p.confirm !== 'DELETE') return fail('error', 'Type DELETE to confirm.');
        settings.onboarded = false;
        hasTaste = false;
        for (const l of lists) l.items = [];
        return null;
      case 'themes':
        return themes.map((t) => ({ ...t }));
      case 'theme.duplicate': {
        const src = themes.find((t) => t.id === p.id)!;
        const copy = { ...src, id: `${src.id}-copy`, name: `${src.name} copy`, builtin: false, colors: { ...src.colors }, marquee: { ...src.marquee } };
        themes.push(copy);
        return copy;
      }
      case 'theme.save': {
        const t = p.theme as Theme;
        const i = themes.findIndex((x) => x.id === t.id);
        if (i >= 0) themes[i] = t;
        else themes.push(t);
        return t;
      }
      case 'theme.import':
        return themes[1];
      default:
        return fail('error', `Marquee doesn't have an action called "${method}".`);
    }
  }

  async function invoke(cmd: string, args: Record<string, any> = {}): Promise<any> {
    switch (cmd) {
      case 'call':
        return call(args.method, args.params ?? {});
      case 'system_info':
        return {
          version: '0.1.0',
          accent: '#3B82F6',
          portable: false,
          data_dir: 'C:\\Users\\test\\AppData\\Roaming\\Marquee',
          default_data_dir: 'C:\\Users\\test\\AppData\\Roaming\\Marquee',
          log_dir: 'C:\\Users\\test\\AppData\\Roaming\\Marquee\\logs',
          hangar_installed: false,
          deferred_to_hangar: false,
          crashed: null,
          platform: 'windows',
        };
      case 'update_state':
        return { available: null, channel: 'stable', last_check: null, hangar_installed: false, deferred_to_hangar: false, install_on_launch: null, skipped: [], can_roll_back: false, previous_version: null };
      case 'update_check':
        return null;
      case 'app_ready':
        return {};
      default:
        // Window, tray and updater commands have nothing to do outside the desktop app.
        return null;
    }
  }

  async function listen(event: string, handler: Handler): Promise<() => void> {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(handler);
    return () => listeners.get(event)?.delete(handler);
  }

  return { invoke, listen, emit, calls };
}
