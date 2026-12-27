//! "Pick for me": one random title (or song) you'd probably like, narrowed by kind, mood,
//! length, decade and where you can watch it. It can also pick something you've already loved,
//! for a rewatch or a replay. Picks lean toward your best matches without making the top one a
//! sure thing, and a wildness setting widens the pool.

use crate::catalog;
use crate::ctx::Ctx;
use crate::error::{Error, Result};
use crate::feeds::{has_taste, in_list, IS_ANIME, NOT_DONE};
use crate::model::*;
use crate::store::{self, cards, CARD_FROM};
use crate::taste::{self, vocab};
use rand::seq::SliceRandom;
use rand::Rng;
use rusqlite::types::Value as Sql;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Debug, Default, Clone, Deserialize)]
#[serde(default)]
pub struct PickOptions {
    /// movie, tv, anime, game, album, song or any.
    pub kind: String,
    /// Genre features (`g:horror`); a pick needs at least one of them.
    pub genres: Vec<String>,
    /// Mood features (`t:cozy`); a pick needs at least one of them too.
    pub moods: Vec<String>,
    /// any, short, medium or long. What that means depends on the kind.
    pub length: String,
    /// Only what's streaming on the services you have (movies and shows).
    pub services: bool,
    /// new (not seen yet), again (something you loved) or any.
    pub mode: String,
    /// Include titles that aren't out yet (new picks only).
    pub upcoming: bool,
    /// 0 = only your closest matches, 1 = anything that fits. Defaults to the taste dial.
    pub wild: Option<f64>,
    /// A decade, by its first year (1990 for the 90s).
    pub decade: Option<i32>,
    /// Recent picks to avoid.
    pub skip: Vec<i64>,
}

fn t(s: &str) -> Sql {
    Sql::Text(s.to_string())
}

/// What `length` means for each kind of title.
fn length_clause(kind: &str, length: &str) -> Option<String> {
    let clause = match (kind, length) {
        (_, "" | "any") => return None,
        ("movie" | "anime", "short") => "i.runtime IS NOT NULL AND i.runtime < 100",
        ("movie" | "anime", "medium") => "i.runtime BETWEEN 100 AND 140",
        ("movie" | "anime", "long") => "i.runtime > 140",
        // For shows: a short one is a mini-series or quick episodes; a long one has years to dig into.
        ("tv", "short") => "(COALESCE(json_extract(i.data, '$.seasons_count'), 9) <= 1 OR (i.runtime IS NOT NULL AND i.runtime <= 30))",
        ("tv", "medium") => "COALESCE(json_extract(i.data, '$.seasons_count'), 0) BETWEEN 2 AND 3",
        ("tv", "long") => "COALESCE(json_extract(i.data, '$.seasons_count'), 0) >= 4",
        ("game", "short") => "EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature = 't:short')",
        ("game", "long") => "EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature IN ('t:epic', 't:open-world'))",
        ("game", "medium") => "NOT EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature IN ('t:short', 't:epic', 't:open-world'))",
        ("album" | "song", "short") => "i.runtime IS NOT NULL AND i.runtime < 35",
        ("album" | "song", "medium") => "i.runtime BETWEEN 35 AND 60",
        ("album" | "song", "long") => "i.runtime > 60",
        // "Anything": a quick one or a big one, by a rough sense of time.
        (_, "short") => "((i.media IN ('movie') AND i.runtime < 100) OR (i.media = 'tv' AND COALESCE(json_extract(i.data, '$.seasons_count'), 9) <= 1) OR (i.media = 'album' AND i.runtime < 40) OR (i.media = 'game' AND EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature = 't:short')))",
        (_, "long") => "((i.media = 'movie' AND i.runtime > 140) OR (i.media = 'tv' AND COALESCE(json_extract(i.data, '$.seasons_count'), 0) >= 4) OR (i.media = 'album' AND i.runtime > 60) OR (i.media = 'game' AND EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature IN ('t:epic', 't:open-world'))))",
        _ => return None,
    };
    Some(clause.to_string())
}

/// Adds the clause for a kind of title (movie, tv, anime, game, album, song or any).
fn kind_clause(kind: &str, sql: &mut Vec<String>, args: &mut Vec<Sql>) -> Result<()> {
    match kind {
        "" | "any" => {}
        "anime" => sql.push(format!("i.media IN ('tv', 'movie') AND {IS_ANIME}")),
        "song" => sql.push("i.media = 'album'".into()),
        k => {
            let m = Media::parse(k).ok_or_else(|| Error::msg("Unknown kind of title."))?;
            sql.push("i.media = ?".into());
            args.push(t(m.as_str()));
            if m == Media::Tv {
                sql.push(format!("NOT COALESCE({IS_ANIME}, 0)"));
            }
        }
    }
    Ok(())
}

/// The WHERE clause and its arguments for a set of options.
fn filter(ctx: &Ctx, o: &PickOptions) -> Result<(String, Vec<Sql>)> {
    let mut sql = vec!["i.media != 'artist'".to_string(), "i.poster IS NOT NULL".into()];
    sql.push("NOT EXISTS (SELECT 1 FROM user_events e WHERE e.item_id = i.id AND e.kind = 'dismiss')".into());
    let mut args: Vec<Sql> = vec![];
    kind_clause(&o.kind, &mut sql, &mut args)?;
    // Short films (under 40 minutes) aren't what anyone means by "a movie".
    sql.push("NOT (i.media = 'movie' AND i.runtime > 0 AND i.runtime < 40)".into());
    match o.mode.as_str() {
        // Something you loved: rated well or liked, or for music, played a lot.
        "again" => sql.push("(EXISTS (SELECT 1 FROM user_events e WHERE e.item_id = i.id AND ((e.kind = 'rating' AND e.value >= 3.5) OR e.kind = 'like' OR (e.kind = 'play' AND e.value >= 20))))".into()),
        "any" => {}
        _ => {
            sql.push(NOT_DONE.into());
            if !o.upcoming {
                sql.push("i.release_date IS NOT NULL AND i.release_date <= ?".into());
                args.push(t(&today()));
            }
        }
    }
    // Any of the chosen genres, and any of the chosen moods.
    for set in [&o.genres, &o.moods] {
        if !set.is_empty() {
            sql.push(format!("EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature IN ({}))", in_list(set.len())));
            args.extend(set.iter().map(|m| t(m)));
        }
    }
    if let Some(c) = length_clause(&o.kind, &o.length) {
        sql.push(c);
    }
    if o.services {
        let mine: Vec<i64> = store::setting_or(&ctx.db, "my_providers", vec![]);
        if mine.is_empty() {
            return Err(Error::msg("Choose your streaming services in Settings → Streaming services first."));
        }
        sql.push(format!("EXISTS (SELECT 1 FROM json_each(i.data, '$.providers.stream') p WHERE json_extract(p.value, '$.id') IN ({}))", mine.iter().map(|m| m.to_string()).collect::<Vec<_>>().join(",")));
    }
    if let Some(d) = o.decade {
        sql.push("i.release_date >= ? AND i.release_date < ?".into());
        args.push(t(&format!("{d:04}-01-01")));
        args.push(t(&format!("{:04}-01-01", d + 10)));
    }
    if !o.skip.is_empty() {
        sql.push(format!("i.id NOT IN ({})", in_list(o.skip.len())));
        args.extend(o.skip.iter().map(|id| Sql::Integer(*id)));
    }
    Ok((sql.join(" AND "), args))
}

/// Picks one. Returns the pick, a reel of other candidates for the spinning animation, how many
/// titles fit, and for songs, the track.
pub async fn pick(ctx: &Ctx, o: &PickOptions) -> Result<Value> {
    let (where_sql, args) = filter(ctx, o)?;
    let personal = has_taste(ctx);
    let wild = o.wild.unwrap_or_else(|| taste::TasteSettings::load(&ctx.db).dial).clamp(0.0, 1.0);
    // Familiar draws from the top 40; wild from the top 600.
    let pool_size = (40.0 + 560.0 * wild) as i64;
    let order = match (personal, o.mode.as_str()) {
        // Among things you loved, your highest ratings come first.
        (_, "again") => "(SELECT max(e.value) FROM user_events e WHERE e.item_id = i.id AND e.kind = 'rating') DESC, s.score DESC",
        (true, _) => "s.score DESC, i.popularity DESC",
        (false, _) => "i.popularity DESC",
    };
    let (ids, total): (Vec<i64>, i64) = {
        let conn = ctx.db.lock();
        let total: i64 = conn.query_row(&format!("SELECT count(*) FROM {CARD_FROM} WHERE {where_sql}"), rusqlite::params_from_iter(args.iter()), |r| r.get(0))?;
        let mut stmt = conn.prepare(&format!("SELECT i.id FROM {CARD_FROM} WHERE {where_sql} ORDER BY {order} LIMIT {pool_size}"))?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args.iter()), |r| r.get(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
        (rows, total)
    };
    if ids.is_empty() {
        return Ok(json!({ "pick": null, "reel": [], "total": 0, "song": null }));
    }
    let pick_id = weighted(&ids, 10.0 + 40.0 * wild);
    // The reel: other candidates (or anything with art, if the pool is tiny) to spin past.
    let mut others: Vec<i64> = ids.iter().copied().filter(|id| *id != pick_id).collect();
    others.shuffle(&mut rand::thread_rng());
    others.truncate(15);
    let (pick, reel) = {
        let conn = ctx.db.lock();
        let pick = cards(&conn, "WHERE i.id = ?1", &[&pick_id])?.into_iter().next();
        let mut reel = store::cards_by_ids(&conn, &others)?;
        if reel.len() < 8 {
            let more = cards(&conn, "WHERE i.poster IS NOT NULL AND i.media != 'artist' ORDER BY random() LIMIT 12", &[])?;
            reel.extend(more.into_iter().filter(|c| c.id != pick_id));
        }
        (pick, reel)
    };
    let song = if o.kind == "song" { song_from(ctx, pick_id).await? } else { None };
    Ok(json!({ "pick": pick, "reel": reel, "total": total, "song": song }))
}

/// The genres and moods that actually occur for a kind of title, most common first, so the
/// picker offers horror and comedy for films, RPGs and co-op for games, and shoegaze and
/// groove for music, rather than one list for everything.
pub fn facets(ctx: &Ctx, kind: &str) -> Result<Value> {
    let mut sql = vec!["i.media != 'artist'".to_string(), "i.poster IS NOT NULL".into()];
    let mut args: Vec<Sql> = vec![];
    kind_clause(kind, &mut sql, &mut args)?;
    let conn = ctx.db.lock();
    let mut stmt = conn.prepare(&format!(
        "SELECT f.feature, count(*) AS n, COALESCE((SELECT weight FROM taste_profile p WHERE p.feature = f.feature), 0) AS w
         FROM item_features f JOIN items i ON i.id = f.item_id
         WHERE (f.feature LIKE 'g:%' OR f.feature LIKE 't:%') AND f.feature NOT IN ('t:short', 't:anime', 'g:anime', 'g:animation') AND {}
         GROUP BY f.feature HAVING n >= 3 ORDER BY n DESC",
        sql.join(" AND ")
    ))?;
    let rows: Vec<(String, i64, f64)> = stmt.query_map(rusqlite::params_from_iter(args.iter()), |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<rusqlite::Result<_>>()?;
    let entry = |(f, n, w): &(String, i64, f64)| json!({ "feature": f, "label": vocab::label(f), "count": n, "liked": *w > 0.0 });
    let genres: Vec<Value> = rows.iter().filter(|r| r.0.starts_with("g:")).take(18).map(entry).collect();
    // Moods: the ones you like first among the common ones, so the list is about you.
    let mut moods: Vec<&(String, i64, f64)> = rows.iter().filter(|r| r.0.starts_with("t:")).take(30).collect();
    moods.sort_by(|a, b| (b.2 > 0.0).cmp(&(a.2 > 0.0)).then(b.1.cmp(&a.1)));
    let moods: Vec<Value> = moods.into_iter().take(16).map(entry).collect();
    Ok(json!({ "genres": genres, "moods": moods }))
}

/// A random index from `ids`, weighted toward the front. `spread` is how many ranks it takes for
/// the weight to halve: small keeps to the very top, large is nearly even.
fn weighted(ids: &[i64], spread: f64) -> i64 {
    let weights: Vec<f64> = (0..ids.len()).map(|i| 1.0 / (1.0 + i as f64 / spread)).collect();
    let total: f64 = weights.iter().sum();
    let mut roll = rand::thread_rng().gen_range(0.0..total);
    for (id, w) in ids.iter().zip(&weights) {
        if roll < *w {
            return *id;
        }
        roll -= w;
    }
    ids[ids.len() - 1]
}

/// A track from an album: its tracklist is fetched first if it isn't known yet. Very short
/// tracks (intros, interludes) are skipped when there's anything longer.
async fn song_from(ctx: &Ctx, album: i64) -> Result<Option<Value>> {
    let has_tracks = |ctx: &Ctx| -> Result<bool> {
        let item = store::get_item(&ctx.db.lock(), album)?;
        Ok(item.data["tracks"].as_array().map(|a| !a.is_empty()).unwrap_or(false))
    };
    if !has_tracks(ctx)? {
        // Offline, or no tracklist anywhere: fall back to the album alone.
        let _ = catalog::ensure_detail(ctx, album).await;
    }
    let item = store::get_item(&ctx.db.lock(), album)?;
    let tracks: Vec<Value> = item.data["tracks"].as_array().cloned().unwrap_or_default();
    if tracks.is_empty() {
        return Ok(None);
    }
    let long: Vec<&Value> = tracks.iter().filter(|t| t["ms"].as_i64().unwrap_or(0) >= 75_000).collect();
    let choices: Vec<&Value> = if long.is_empty() { tracks.iter().collect() } else { long };
    let track = choices.choose(&mut rand::thread_rng()).copied().cloned().unwrap_or(Value::Null);
    let title = track["title"].as_str().unwrap_or_default().to_string();
    let artist = item.data["artist"].as_str().unwrap_or_default().to_string();
    let q = urlencoding::encode(&format!("{artist} {title}")).into_owned();
    Ok(Some(json!({
        "title": title,
        "n": track["n"],
        "ms": track["ms"],
        "artist": artist,
        "spotify": format!("https://open.spotify.com/search/{q}"),
        "youtube": format!("https://music.youtube.com/search?q={q}"),
    })))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ctx::testing::ctx;

    fn add(t: &crate::ctx::testing::TestCtx, media: Media, title: &str, runtime: Option<i64>, tags: &[&str], days: i64) -> i64 {
        let mut d = ItemDraft::new(media, title).id("test", title);
        d.poster = Some(format!("https://example.test/{title}.jpg"));
        d.runtime = runtime;
        d.tags = tags.iter().map(|s| s.to_string()).collect();
        d.release_date = Some(days_from_today(days));
        d.detail_level = 1;
        store::upsert_item(&t.ctx.db.lock(), &d).unwrap()
    }

    #[tokio::test]
    async fn filters_narrow_the_pick() {
        let t = ctx();
        let short = add(&t, Media::Movie, "Short Cozy", Some(85), &["cozy"], -10);
        add(&t, Media::Movie, "Long Cozy", Some(170), &["cozy"], -10);
        add(&t, Media::Movie, "Short Dark", Some(90), &["dark"], -10);
        add(&t, Media::Game, "A Game", None, &["cozy"], -10);
        add(&t, Media::Movie, "Not Out", Some(80), &["cozy"], 30);
        add(&t, Media::Movie, "A Cartoon Short", Some(9), &["cozy"], -10);
        crate::sync::rescore(&t.ctx).unwrap();
        let o = PickOptions { kind: "movie".into(), moods: vec!["t:cozy".into()], length: "short".into(), ..Default::default() };
        for _ in 0..10 {
            let r = pick(&t.ctx, &o).await.unwrap();
            assert_eq!(r["pick"]["id"], short);
            assert_eq!(r["total"], 1);
            assert!(!r["reel"].as_array().unwrap().is_empty(), "the reel is filled out for the animation");
        }
    }

    #[tokio::test]
    async fn again_picks_only_what_you_loved() {
        let t = ctx();
        let loved = add(&t, Media::Movie, "Loved", Some(100), &[], -400);
        let meh = add(&t, Media::Movie, "Meh", Some(100), &[], -400);
        add(&t, Media::Movie, "Unseen", Some(100), &[], -400);
        {
            let conn = t.ctx.db.lock();
            conn.execute("INSERT INTO user_events (item_id, source, kind, value, at) VALUES (?1, 'marquee', 'rating', 5, '2026-01-01T00:00:00Z')", [loved]).unwrap();
            conn.execute("INSERT INTO user_events (item_id, source, kind, value, at) VALUES (?1, 'marquee', 'rating', 2, '2026-01-01T00:00:00Z')", [meh]).unwrap();
        }
        crate::sync::rescore(&t.ctx).unwrap();
        let o = PickOptions { kind: "movie".into(), mode: "again".into(), ..Default::default() };
        for _ in 0..8 {
            assert_eq!(pick(&t.ctx, &o).await.unwrap()["pick"]["id"], loved);
        }
    }

    #[tokio::test]
    async fn a_song_comes_from_the_albums_tracklist_skipping_interludes() {
        let t = ctx();
        let mut d = ItemDraft::new(Media::Album, "Dive").id("test", "dive");
        d.poster = Some("https://example.test/dive.jpg".into());
        d.release_date = Some(days_from_today(-100));
        d.detail_level = 2;
        d.set("artist", "Tycho");
        d.set("tracks", json!([{ "n": 1, "title": "Intro", "ms": 30_000 }, { "n": 2, "title": "A Walk", "ms": 300_000 }]));
        store::upsert_item(&t.ctx.db.lock(), &d).unwrap();
        t.net.set_offline(true);
        crate::sync::rescore(&t.ctx).unwrap();
        let r = pick(&t.ctx, &PickOptions { kind: "song".into(), ..Default::default() }).await.unwrap();
        assert_eq!(r["song"]["title"], "A Walk");
        assert_eq!(r["song"]["artist"], "Tycho");
        assert!(r["song"]["spotify"].as_str().unwrap().contains("Tycho%20A%20Walk"));
    }

    #[tokio::test]
    async fn nothing_fits_is_an_empty_pick_not_an_error() {
        let t = ctx();
        let r = pick(&t.ctx, &PickOptions { kind: "game".into(), ..Default::default() }).await.unwrap();
        assert!(r["pick"].is_null());
        assert_eq!(r["total"], 0);
    }

    #[tokio::test]
    async fn each_kind_offers_its_own_genres_and_moods() {
        let t = ctx();
        for i in 0..3 {
            let mut d = ItemDraft::new(Media::Movie, format!("Scary {i}")).id("test", 300 + i);
            d.poster = Some("https://example.test/p.jpg".into());
            d.genres = vec!["Horror".into()];
            d.tags = vec!["dark".into()];
            store::upsert_item(&t.ctx.db.lock(), &d).unwrap();
            let mut d = ItemDraft::new(Media::Album, format!("Groovy {i}")).id("test", 400 + i);
            d.poster = Some("https://example.test/p.jpg".into());
            d.genres = vec!["Funk".into()];
            d.tags = vec!["groovy".into()];
            store::upsert_item(&t.ctx.db.lock(), &d).unwrap();
        }
        let movie = facets(&t.ctx, "movie").unwrap();
        let feats = |v: &Value, k: &str| v[k].as_array().unwrap().iter().map(|g| g["feature"].as_str().unwrap().to_string()).collect::<Vec<_>>();
        assert!(feats(&movie, "genres").contains(&"g:horror".to_string()));
        assert!(!feats(&movie, "genres").contains(&"g:funk".to_string()));
        assert!(!feats(&movie, "moods").iter().any(|f| f == "t:groovy"), "music moods stay out of films");
        let album = facets(&t.ctx, "song").unwrap();
        assert!(feats(&album, "genres").contains(&"g:funk".to_string()));
    }

    #[tokio::test]
    async fn genre_and_mood_must_both_match() {
        let t = ctx();
        let both = add(&t, Media::Movie, "Cozy Horror", Some(95), &["cozy"], -10);
        {
            let conn = t.ctx.db.lock();
            conn.execute("INSERT INTO item_features (item_id, feature, weight) VALUES (?1, 'g:horror', 1)", [both]).unwrap();
        }
        add(&t, Media::Movie, "Just Cozy", Some(95), &["cozy"], -10);
        crate::sync::rescore(&t.ctx).unwrap();
        let o = PickOptions { kind: "movie".into(), genres: vec!["g:horror".into()], moods: vec!["t:cozy".into()], ..Default::default() };
        for _ in 0..6 {
            assert_eq!(pick(&t.ctx, &o).await.unwrap()["pick"]["id"], both);
        }
    }

    #[test]
    fn the_streaming_filter_needs_services_chosen() {
        let t = ctx();
        assert!(filter(&t.ctx, &PickOptions { services: true, ..Default::default() }).is_err());
    }
}
