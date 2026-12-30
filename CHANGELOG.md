# Changelog

All notable changes to Marquee are listed here. Versions follow [Semantic Versioning](https://semver.org).

## 0.7.4

### Faster, with nothing changed on screen
Screens show the same titles, ranked the same way. Measured with a 20,000-title library:
- **Discover opens over three times faster** (about 850 ms of work down to 250 ms), and its mood tiles are ready about ten times sooner.
- **For You loads seven times faster** (about 125 ms down to 18 ms), and loading more is lighter too.
- **Quick Rate is three times faster**, and the start-up check Marquee runs before the first screen takes half the time.
- **Re-scoring after you rate something uses about 13% less CPU.**
- **Less to load at start-up:** the update dialog's code is only fetched the first time it opens.
- The first launch after updating spends a moment (about a quarter of a second on a large library) building a faster index. Rolling back to 0.7.3 still works.

## 0.7.3

### Pick for me
- **The cast shows up with the pick.** Movie, show and anime picks list the top six actors with headshots and the characters they play, under "Starring". Click a name to see everything of theirs in Discover.
- The cast and the rest of the title's page are fetched while the reel spins, so they're usually there when it lands, and opening the title afterwards is instant.

## 0.7.2

### More accurate picks and reasons
- **"Because you rated…" only cites titles that really resemble the pick.** To be cited, a favourite has to share a director, actor, studio or artist with it, or two of its moods, or a mood and a genre. Before, sharing a single mood was enough, which is how a 1937 cartoon short came out as "because you rated Fargo and Beck". When nothing you liked is that close, the reason names the moods and genres it matches instead.
- **Closer favourites are cited first.** Rare things in common (a director, "slow burn") count far more than common ones ("drama"). A title from the same medium is preferred, and a second example has to be nearly as close as the first.
- **Match percentages are more careful:**
  - Titles with little known about them (a genre or two and nothing else) can no longer score as a near-perfect match.
  - Short films under 40 minutes score lower, and Pick for me leaves them out of movie picks.
  - Poorly rated titles slip a little behind well-rated ones.
- Scores and reasons are redone the first time you open this version, so you don't have to wait for a sync.

## 0.7.1

### Pick for me
- **Genres and moods now match the kind you're picking.** Movies, shows and anime offer their own genres (horror, comedy, sci-fi…) and the moods that actually occur for them. Games offer RPGs, platformers, co-op and the like, and albums and songs offer music genres and sounds. Before, every kind got the same mixed list of moods, so a movie pick offered "groove" and "electronics".
- **A Genre group** sits above Mood. A pick matches any of the genres you choose *and* any of the moods, so Horror + Slow burns finds slow-burn horror.
- Genres and moods you like are marked with a heart. Each list shows ten, with the rest a click away, and switching kind starts the filters fresh.

## 0.7.0

### Pick for me
- **A new Pick for me screen** (Ctrl+G, and in the sidebar) replaces the old "Surprise me" dialog. Every "Surprise me" button and command now opens it.
  - **Movie, Show, Anime, Game, Album, Song or Anything.** A song pick chooses an album you'd like and a track from it (skipping intros and interludes), with buttons to play it on Spotify or YouTube Music.
  - **New to me or Loved before.** Loved before picks something you rated highly or played a lot, for a rewatch or replay.
  - **Narrow it down** by mood (any of several), length (what that means fits the kind: under 1h40, a mini-series, a quick game, a short album), decade, what's streaming on your services, and whether to include what isn't out yet.
  - **How adventurous:** from safe bets to wildcards. It follows your taste dial until you move it.
  - **A slot-machine reel** of posters spins and slows onto the pick, with a shine and a burst when it lands. It shows how many titles fit your filters. Earlier picks stay below so you can go back to one.
  - R or Space spins again. Recent picks are skipped, so you won't get the same one twice in a row.

### Better discovery
- **Just out, for you:** a Discover row of the last three weeks' releases that fit your taste.
- **Your moods in a new medium:** if you love melancholy films but rarely play melancholy games, Discover gives you a row of those. You get up to three of these rows, each in a different medium.
- **"Because you loved…" rows come from different media.** Your favourite film, show, game and album each get a turn, instead of four films.
- **No repeats across Discover.** A title shows up in one section only, so every row has something new.
- **Hidden gems are rated well** where a rating exists, not just obscure.
- **Mood tiles show their own covers**, not the same three hits on every tile.
- **People with something new to you come first**, and directors, actors, developers and artists come before studios, networks and labels.

### Smooth everywhere
Every page now scrolls at a steady 60 frames a second, measured on each screen with a large library.
- **Nothing on a moving page reacts to the pointer** until it stops: cards, list rows and buttons, not just posters. That fixed the stutter on the Backlog and other list pages.
- **Big grids are built a dozen cards per frame** instead of all at once, and the next page of results no longer freezes a frame when it arrives.
- **Rows of cards are only built when they're near the screen**, or during a quiet moment after the page opens. Home builds about half as much on startup.
- **Long lists (Backlog, Ratings) only draw the rows near the screen.**
- **Blurred art backdrops** (Discover's shelf, Pick for me, album pages, the Home hero without a backdrop) are drawn small and stretched on the graphics card, instead of being blurred full size. That was the cause of Discover dropping frames.
- **Back now always returns to where you were.** It could land halfway up a long grid when the page swapped in.

### Lighter
- **No background work while hidden:** the Home hero, Discover's shelf and rotating words stop when the window is minimized or closed to the tray.
- **Screens you've left are dropped from memory after three minutes** (it was ten).

## 0.6.1

### Scrolling on a title's page
- **The backdrop no longer slides against the page.** It used to stay put and drift *down* while the page scrolled up, moved by JavaScript a frame behind the scroll, which made the whole page feel wobbly. It now scrolls with the page, a little slower, and fades out. The drift runs on the browser's own scroll timeline, so it stays locked to the scroll.
- **A title's page opens below the title bar.** Search, notifications and the minimize, maximize and close buttons stay usable. The page no longer has a strip along its top that grabbed the mouse to drag the window, which used to swallow scrolling and clicks there.
- **Cards on a title's page stop reacting to the pointer while it scrolls**, as on the main pages, so "More like this" and the other rows don't start hover effects as they slide past.
- **A sideways swipe has to be mostly sideways to move a row.** A vertical trackpad swipe with a little drift scrolls the page instead of getting caught by a row.
- **Cast, seasons and gallery strips never scroll up and down a few pixels** when the wheel passes over them.
- **No yellow edge around the page** when it takes focus for keyboard scrolling.
- The scroll position of the page behind is kept exactly while a title is open and after closing it.

## 0.6.0

### Discover
- **A new Discover screen** in the sidebar (Ctrl+D), between For You and Calendar:
  - **Top picks on a 3D shelf.** Drag it, click a side cover or use ← → to turn it. The front title's details sit beside it.
  - **Browse by mood.** Tiles for the moods with the most to explore, the ones you like first. A mood covers every medium, so a mood you love in films finds games and albums too. "All moods" shows the full set.
  - **Because you loved…** rows, built from your recent favourites by shared mood, themes and the people who made them.
  - **People you keep coming back to:** the directors, actors, studios, developers and artists behind what you rate highly.
  - **Hidden gems**, **Something different** (well loved, a little outside your usual) and **From the archive** (older titles that fit).
- **Mood and person pages.** Each one lists every title with that mood, or by that person, with how many you've seen and how you rate them. You can filter by kind, hide what you've seen and sort. A mood page also suggests moods that go well with it. Pin or block a mood or person from its page.
- **Names and moods are links.** On a title's page, click a director, actor, developer or studio to see all their work, or a mood chip to browse it. On Your Taste, Favorite creators have "See all their work".
- **Vibe search understands everyday words**: scary, feel-good, chill, mind-bending, "with friends", "rainy day" and about a hundred more. It also handles "not": "a cozy show, not scary" leaves horror out.

### Local AI removed
- **Ollama is gone.** The AI settings, written "why" blurbs and local embeddings have been removed. Vibe search and every recommendation run on Marquee's own taste engine, entirely on your PC as before. Stored embeddings are deleted on upgrade.

### Smoother scrolling, everywhere
- **Long grids no longer stutter.** Cards stop reacting to the pointer while the page moves, so posters sliding under a still mouse don't each start a hover glow. Badges no longer blur what's behind them, and album covers no longer carry a blurred copy of themselves in grids. Movies, Music and For You scroll at full frame rate.
- **More loads as you scroll.** Movies, TV, Anime, Games, Music, For You, Ratings and the new Discover pages fetch the next batch a couple of screens before the end, instead of waiting for you to hit the bottom or click "Show more".
- **Page Up, Page Down, Home and End work after clicking the sidebar**, and Space and the arrow keys scroll when nothing in particular has focus.
- **Back returns to where you were** without fighting you: if you start scrolling while the page is still loading, it stops trying to restore. Moving to another screen also waits for the old one to fade out, so it no longer snaps to the top first.
- **A back-to-top button** appears once you're a couple of screens down.
- **Sideways strips work with a mouse.** Cast, seasons, the gallery and the episode heatmap show arrows on hover when there's more to see, fade at the edges and can be dragged.

### Motion
New touches, from the animation hub. All of them follow the Motion setting (Full / Reduced / Off) and Windows' own animation switch.
- **Star pop:** setting a rating pops the star and throws off a few sparks.
- **Your taste shape** on Your Taste: a radar of your strongest moods that springs into each medium's own shape as you switch between them.
- **Calendar flip:** the calendar's date tile flips its page as you move through months and weeks.
- **Add-on plug:** a service that has just connected shows its two halves snapping together.
- **Drawn check** on success messages, and an **undo countdown** ring on anything you can undo.
- **Rolling numbers** for your ratings count and your year in review.
- **Letter rise** and **word rotate** on Discover and the welcome screen, **deal cards** on mood tiles, and **confetti** when your first feed is ready or you finish a Quick Rate round.

## 0.5.0

### Faster
- **Syncing is quicker.** All your connected services now sync at the same time instead of one after another, so a big Steam library or Trakt history no longer holds up the rest. Title details, tracked shows and followed games are also fetched several at a time.
- **Ratings feel instant.** Working out whether a title is anime no longer happens on every rating, only when new titles arrive. A full re-score of 20,000 titles takes about a quarter of a second.
- **Smoother big grids.** The hover stars added in 0.4.0 are only built for cards you point at, instead of for every card on the page.

### Refinements
- **Rate with the keyboard.** Point at any card (or tab to it) and press 1–5 to rate, Shift+1–5 for a half star, 0 to clear, or S to save it for later.
- **"Hide what I've seen"** filter on Movies, TV, Anime, Games and Music.

### New
- **Your notes.** Every title page has a private notes box that saves as you type. Notes stay on this PC and are included in the Letterboxd export.
- **Price alerts for games.** On a game's page, "Alert me when it's under $X" sends a notification as soon as the price drops to your target (once per new price).
- **Film series.** A film that's part of a series shows the whole series in order, with how many you've seen. Marquee fetches the other films in any series you've started.
- **Complete the Collection**, a new Home row: the films you haven't seen yet in series you've started.
- **Export for Letterboxd.** Settings → Storage → "Film ratings for Letterboxd" saves every film you've watched or rated (here, on Trakt or anywhere else) with your rating, date and notes, in the file Letterboxd's importer reads.

## 0.4.0

### Build your taste
- A new **Build your taste** screen (Taste → Build your taste, or Ctrl+K) lets you shape your profile directly, on top of what Marquee learns from your history. It has five steps:
  1. **Genres** for Movies, TV, Anime, Games and Music.
  2. **Moods and themes** that cross every medium (cozy, melancholic, cyberpunk…).
  3. **Creators**: directors, developers, studios and artists, with search.
  4. **Rate titles**: things you've watched or played but never rated come first, then popular titles. Rate what you know, or skip with "Haven't seen it".
  5. **Adventure**: the taste dial.
- Click a chip to cycle **Like → Love → Dislike → Never → no preference** (right-click clears it). *Like* lifts it, *Love* puts it at the top, *Dislike* pushes it down without banning it, and *Never* hides it entirely. A dot marks what your history already leans toward.
- A **"Your top picks now"** panel beside the steps updates as you make changes.

### Ratings
- **Rate from any card**: hover a poster and stars appear along the bottom; click for a rating (halves work), click the same star again to clear it. Rated cards show your stars.
- A new **Ratings** screen in the sidebar lists everything you've rated, here and from Letterboxd, Trakt and MyAnimeList. It shows your total, your average and a chart of how you spread your stars. You can filter by medium, sort by recent, highest, lowest or title, and change or remove ratings in place.

### Anime vs shows, everywhere
- **Surprise me** and the **trailer reel** have their own Anime tab, and "Show" now only rolls TV shows (it was mostly rolling anime).

## 0.3.1

### Many more movies
- Movies now fetches about 500 films each sync instead of about 160: the last four months (it was six weeks, while the screen shows four months), the next six months, TMDB's in-cinemas-now and coming-soon lists, and the trending week.
- **Your favourite genres get their own deep pull.** Marquee looks at the genres of the films you've watched, rated and saved, and fetches up to 100 more films in each of your top five, worldwide rather than only your region. Filtering by Horror (or whatever you watch most) now has real depth.
- TV fetches twice as many premieres and airing shows from TMDB.

## 0.3.0

### Anime and TV are separate
- **Anime has its own screen** in the sidebar (and Ctrl+Shift+5), between TV and Games: this season's and next season's anime, with Everything / Series / Films, the usual filters, and "Anime you're watching" with next-episode countdowns.
- **TV no longer shows anime.** It's back to shows: premieres, new seasons and the shows you're watching.
- Anime means anything from MyAnimeList, or animated and Japanese (or tagged anime). Western animation like *Arcane* stays on TV. Cards say "Anime" instead of "TV".

### TV works with no setup
- Without a TMDB key, TV now fills itself from **TVmaze**, which needs no key: season and series premieres from six weeks of network and streaming schedules, brand-new shows, posters, details, cast, next-episode dates (with finales marked), and episode ratings for the heatmap.
- Shows from your Trakt or Letterboxd history get posters and details the same way, matched by IMDb or TheTVDB id, or by title and year.
- Returning shows count as new when their new season premieres, not by their first-ever air date, so new seasons of older shows appear on TV.
- If you add a TMDB key later, the TVmaze and TMDB copies of a show are folded into one, keeping your ratings, plays and list places.

### Faster and smoother
- New database indexes for the lookups every screen makes (is it on a list, is it followed, best matches first). Each screen's query now runs in about 10 ms with 20,000 titles.
- A larger SQLite cache, in-memory sorting, and a statistics refresh after each sync.
- **Back returns to where you were scrolled** on the previous screen; following a link still starts at the top.
- **Filters stick** on Movies, TV, Anime, Games and Music while the app is open, so leaving a screen and coming back doesn't reset them.

### Fixed
- Albums and films from your history that have no release date no longer fill Movies and Music as "TBA" new releases. Undated titles only show when a catalog lists them as announced but undated.
- Items stored twice under different ids (one from one service, one from another) are merged automatically as soon as a shared id turns up.

## 0.2.1

### Changed
- **Trailers start muted.** The trailer reel now plays every trailer with the sound off. Turn it on with the Sound button at the top or the M key; sound stays on for the rest of that visit, and toggling it doesn't restart the trailer.
- **Album covers fill their cards.** Albums now get square cards, so the whole cover shows edge to edge instead of sitting at the top of a tall poster box over a blurred copy of itself.

## 0.2.0

### Game backlog
- A new Backlog screen (Games → Backlog, or Ctrl+K → "Game backlog") lists every game you saved to Play Later or own and have played for under an hour.
- Each game shows how long it takes to beat (rushed, main story, 100%) from IGDB's player-reported times, plus its match and any discount. The total main-story hours are shown at the top.
- Sort by start next, shortest, longest, best match or biggest discount; filter to Play Later or owned-and-unplayed.
- **Start next** picks one released game for you: a strong match you can finish soon, nudged up if it's on sale, with the reason spelled out. Mark games as beaten straight from the list.
- Lengths are looked up during sync (up to 300 games, rechecked monthly); Steam games are matched to IGDB by their store links.

### Marquee Wrapped
- Your year in review at Taste → "Your year in review" (or Ctrl+K → "Marquee Wrapped"): total hours, titles and ratings; films, episodes and hours watched; hours played per game; plays, hours and top artists from Last.fm; your favourites in each medium; your busiest month; the genres and themes you were into (with the ones that are new since last year); the creators you kept coming back to; your boldest pick; and your first title of the year.
- Look back at earlier years from the year picker.
- **Share** draws a portrait image of your year to copy or save.
- Marquee now logs Steam playtime each day it syncs, so hours played can be counted per year.
- In December and January, Home shows a shortcut to your year.

### New-episode alerts with where to watch
- A new notification for every new episode of a show you're watching (an episode seen in the last 60 days, or followed). Settings → Notifications → New episodes turns it off.
- Episode, premiere and finale alerts say where to watch, preferring a service you have, and the notification in the bell has a "Where to watch" button.

### Wishlist deals
- A weekly "Wishlist deals" notification on your digest day listing wishlisted games at, or within 10% of, their lowest price on record (Settings → Notifications → Weekly wishlist deals).
- A new Home row, "Wishlist Deals at Their Lowest", and a "Near all-time low" filter on the Games screen.

### Trailer reel
- A full-screen reel of trailers for new and upcoming titles you'd probably like, best matches first and mixed across movies, shows and games (Home → Trailer reel, the Trailers button on Movies, TV and Games, or Ctrl+K).
- Next and back with the arrow keys or the scroll wheel; it moves on by itself when a trailer ends. S saves, X marks "not for me" (and won't show it again), Enter opens the title, and an "Up next" strip lets you jump ahead.
- Opening a title pauses the reel; closing it brings you back.

## 0.1.7

### Fixed
- Signing in to Spotify (or MyAnimeList) a second time no longer fails with "Couldn't listen on 127.0.0.1:43117… os error 10048". The first attempt kept the sign-in port open for up to five minutes, waiting for a redirect that never came (for example after Spotify showed an error page). A new attempt now takes the port over from the old one, and the replaced attempt no longer reports an error.

## 0.1.6

### Smoother browsing
- Grids and detail pages no longer stutter or jump. Every card carried a shared-element animation id, so a grid of a hundred cards was re-measured on every update and cards slid around when the order changed. Now only the card you open morphs into its detail page.
- Nothing reshuffles while a sync runs: grids and the open title refresh once when the sync finishes (Home's short rows still fill in as posters arrive). Before, every batch of posters and every rescore reloaded the page you were on.
- The detail page's backdrop is much cheaper to scroll: the blended tint layer that repainted on every scroll frame is now a plain translucent gradient, and the parallax image is GPU-composited.
- Image placeholders are a still tint instead of an animated shimmer behind every poster.

### Steam games show their real names and art
- Wishlist games that showed as "Steam app 4928450" now get their name, release date, studio and artwork, looked up 100 at a time from the Steam store on every Steam sync.
- Newer games keep their portrait art under a different address. Marquee now reads the right one, and falls back to the game's wide header art if Steam has none.

## 0.1.5

### Surprise me
- New "Surprise me" dialog: roll a random movie, show, game, album or anything at all, for when you need a spark.
- Picks come from titles you'd probably like and haven't seen, played or heard yet, leaning toward your best matches. The taste dial widens the pool: Comfort rolls from your top 60, Adventurous from your top 400.
- Each pick shows its poster, match and reason, with Open and Save for later. Roll again (or press R) for a new one; re-rolls don't repeat your last 30 picks. Out-now only by default, with a switch to include upcoming titles.
- Find it in the "Need a spark?" strip on Home, the Surprise me button on Movies, TV, Games and Music, and the command palette (Ctrl+K → "Surprise me").

### Fixed
- Text on gold (primary) buttons was near-white instead of dark, which made it hard to read. It now has full contrast in every theme.

## 0.1.4

### Posters load much faster
- Marquee now downloads artwork ahead of time during each sync: your top 240 picks, this month's releases and the Home hero backdrops are already saved on your PC before you open a page, so they show instantly.
- Posters appear while a sync is still running: titles are filled in in batches of 48, and each batch shows up on screen within a couple of seconds instead of at the end.
- A new image no longer waits for the database while a sync is writing; its cache entry is recorded as soon as the database is free.
- Artwork downloads run up to 150 a second (was 40), and the cache size check runs every 64 images instead of on every one.
- A shorter fade-in (150 ms).

## 0.1.3

### Faster, smoother artwork
- Posters and covers fade in over a shimmer placeholder instead of popping in, and art that's already cached shows straight away.
- Grids load TMDB's 342 px posters (sharp on high-DPI screens, about a third the size); detail pages and Quick Rate still use full-size art.
- Cached images are served straight from disk without waiting on the database, so scrolling a full grid no longer stalls.
- The hero and detail artwork are fetched first.

### Missing posters and "TBA" dates fixed
- Titles from your Letterboxd, Trakt and Steam history are now looked up eight at a time, and more of them are filled in each sync.
- Titles skipped because a catalog key was missing were wrongly marked "not found" for a week. They are now retried on this update and whenever you add a key.
- Saving a TMDB, IGDB or Last.fm key starts a sync at once.
- Movies, TV, Games and Music show a banner with a shortcut to Settings → API keys when the key that fills them is missing.

## 0.1.2

### New

- **MyAnimeList.** Connect with your username to bring your anime list, scores and Plan to Watch into your taste profile, or sign in to also add anime to Plan to Watch, mark them completed and score them from Marquee. Each season's new anime appears in the feeds and calendar, and anime pages link to MyAnimeList with its score.
- **IMDb episode ratings, the data SeriesGraph charts.** Show heatmaps now use IMDb's episode ratings, downloaded from IMDb's public datasets once a week and kept on your PC. The show's IMDb rating appears beside the heatmap. Turn it off in Settings → General.
- Anime genres and themes (slice of life, isekai, shounen, iyashikei and more) now feed the cross-media taste, so a love of anime can surface games and music with the same mood.

### Fixed

- The "View episode ratings graph on SeriesGraph" button now opens the show's page in SeriesGraph's own address format.
- The "What's new" dialog for an update now shows the full release notes instead of one line.

## 0.1.1

The first release. (There is no 0.1.0 build: that tag was taken before the code was ready.)

### Your feed

- Home, "Now Showing": a hero carousel of the week's biggest releases for your taste, and rows for Out This Week, Coming Soon, New Seasons of Shows You Watch, New From Artists You Love, Games You Wishlisted Are Out or On Sale, Trending, and Hidden Gems For You.
- For You: an endless mixed feed with filters for type, genre, released or upcoming, length, your streaming services, and price or on sale.
- Quick Rate: rapid-fire cards to rate or skip, by mouse or keyboard.
- Movies, TV, Games and Music hubs with filters and sorting. TV tracks the shows you watch with next-episode countdowns; Games shows Steam price, discount, lowest price and Steam Deck status; Music shows albums, EPs and singles from artists you follow and artists like them.
- Release Calendar with month, week and agenda views, follows for titles, artists and franchises, and export to an .ics file (one-off, or a file kept up to date for your calendar app to subscribe to).
- Detail pages with trailer, cast and crew, gallery, where to watch, buy or listen, why you would like it, similar titles from every medium, and an episode-rating heatmap for shows with a link to SeriesGraph.
- Global search across every medium and your lists, and vibe search: describe a mood and get matches across media.
- Ctrl+K command palette for search, navigation, adding to lists, switching theme and syncing.

### Your taste

- A taste engine that runs entirely on your PC. It turns ratings, likes, playtime, scrobbles, history and wishlists into one profile, with a shared vocabulary of moods and themes so a film you love can suggest a game or an album.
- Every pick has a match percentage and one or two reasons drawn from your own history.
- Not interested (seen it, not my genre, dislike this creator) and More like this, both of which change your picks straight away.
- A taste dial from Comfort to Adventurous.
- Your Taste: top genres and themes per medium, a cross-media taste DNA chart, favorite creators, decades, how adventurous you are, hours per month, your top of the year, streaks, and controls to pin, block, re-weight or forget.
- Optional local AI through Ollama: natural-language vibe search, written "why you'd like this" blurbs and local embeddings. Nothing leaves your machine.

### Connections

- Steam: sign in through Steam, read your library, playtime and wishlist. Adding to the wishlist opens the store page and is confirmed on the next sync.
- Trakt: device-code sign-in; reads history, ratings, watchlist and collection; writes watchlist, watched and ratings.
- Spotify: sign-in with PKCE; reads top artists and tracks, saved albums, followed artists and playlists; saves albums, follows artists, adds to playlists and keeps a "Marquee Picks" playlist.
- Last.fm: reads scrobbles, top artists and albums, loved tracks and tags from your username; optional sign-in to love tracks.
- Letterboxd: reads your public RSS feed and imports your full data export. Adding to the watchlist opens the film page.
- Import anything from CSV or JSON with a column mapper; IMDb, RateYourMusic, Trakt, Letterboxd and Serializd files are recognised automatically.

### Lists

- Watchlist, Play Later, Listen Later and Favorites, plus any number of custom mixed-media lists.
- A list can mirror your Trakt watchlist, your Steam wishlist or a Spotify playlist, with a sync state on every entry.
- Drag to reorder, bulk actions, sort and filter, and share a list as an image card or Markdown.

### The app

- Windows toast notifications for release days, new seasons, new albums, wishlist sales over a threshold you choose, and a weekly digest, with quiet hours and an in-app notification center.
- A tray icon with a mini panel: today's releases, quick search, sync now and quit. Optional launch at startup, minimized to the tray.
- Eight built-in themes (Marquee, Midnight, Cinema Red, Slate Light, Pure Light, OLED Black, Synthwave, Forest) plus Follow Windows, a live theme editor, and .marqueetheme import and export.
- Motion settings (Full, Reduced, Off), three densities, and UI scale from 90% to 150%. Full keyboard navigation and rebindable shortcuts.
- Works offline from what it has saved, and queues list adds and ratings until you reconnect.
- Backup and restore to a single .marqueebackup file, automatic backups, full library export to CSV or JSON, and a "Delete all my data" button.
- Built-in signed updater with Stable and Beta channels, "Install now" or "On next launch", and automatic rollback if a new version fails to start.
- Hangar integration: follows the suite theme, lets Hangar trigger updates, backups and restores, and defers update prompts to Hangar when it is managing them.
- Sign-ins and API keys are stored in Windows Credential Manager. There is no Marquee server and no telemetry.
