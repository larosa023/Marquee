//! Discover: ways into the catalog other than "best match first". Browse by mood, follow the
//! people behind what you love, see what's like the things you rated highly, and step outside
//! your usual on purpose. Everything is read from the local database, so it works offline.

use crate::ctx::Ctx;
use crate::error::{Error, Result};
use crate::feeds::{diversity, has_taste, order_by, query_cards, spread, where_clause, Filters, NOT_DONE, VISIBLE};
use crate::model::*;
use crate::store;
use crate::taste::vocab;
use rusqlite::types::Value as Sql;
use serde_json::{json, Value};
use std::collections::HashMap;

/// How many titles a mood needs before it gets a tile.
const MIN_MOOD: i64 = 4;

fn t(s: &str) -> Sql {
    Sql::Text(s.to_string())
}

/// Keeps a title from showing up in more than one section of the screen.
#[derive(Default)]
struct Used(std::collections::HashSet<i64>);

impl Used {
    /// The first `n` cards not shown yet, which are then marked as shown.
    fn take(&mut self, cards: Vec<Card>, n: usize) -> Vec<Card> {
        let out: Vec<Card> = cards.into_iter().filter(|c| !self.0.contains(&c.id)).take(n).collect();
        self.0.extend(out.iter().map(|c| c.id));
        out
    }
}

/// The Discover screen: a shelf of top picks, fresh releases, mood tiles, "because you loved"
/// rows, your moods in a medium you haven't tried them in, the people you keep coming back to,
/// hidden gems, something different and older titles. A title appears in one section only, and
/// empty sections are left out.
pub fn overview(ctx: &Ctx) -> Result<Value> {
    let personal = has_taste(ctx);
    let today = today();
    let lambda = diversity(ctx);
    let best = if personal { "s.score DESC, i.popularity DESC" } else { "i.popularity DESC" };
    let mut used = Used::default();

    // The 3D shelf at the top: released, unseen, with artwork, mixed across media.
    let pool = query_cards(ctx, &format!("{VISIBLE} AND i.poster IS NOT NULL AND (i.release_date IS NULL OR i.release_date <= ?) AND {NOT_DONE}"), &[t(&today)], best, 60, 0)?;
    let shelf = used.take(spread(ctx, pool, 24, lambda.max(0.5))?, 12);

    // Just out: the last three weeks' releases that fit you.
    let fresh = query_cards(ctx, &format!("{VISIBLE} AND i.release_date BETWEEN ? AND ? AND {NOT_DONE}{}", if personal { " AND s.match_pct >= 60" } else { "" }), &[t(&days_from_today(-21)), t(&today)], best, 80, 0)?;
    let fresh = used.take(spread(ctx, fresh, 40, lambda)?, 20);

    let moods = moods(ctx, 18)?;
    let because = if personal { because(ctx, 4, &mut used)? } else { vec![] };
    let crossover = if personal { crossover(ctx, 3, &mut used)? } else { vec![] };
    let people = if personal { people(ctx, 14)? } else { vec![] };

    // Hidden gems: strong matches among the less popular 60% of each medium, that rate well
    // where there's a rating.
    let gems = if personal {
        let mut cutoffs = vec![];
        {
            let conn = ctx.db.lock();
            for m in Media::FEED {
                let cut: f64 = conn.query_row("SELECT popularity FROM items WHERE media = ?1 ORDER BY popularity DESC LIMIT 1 OFFSET (SELECT count(*) * 2 / 5 FROM items WHERE media = ?1)", [m.as_str()], |r| r.get(0)).unwrap_or(f64::MAX);
                cutoffs.push(format!("WHEN '{}' THEN {}", m.as_str(), if cut.is_finite() && cut < 1e12 { cut } else { 1e12 }));
            }
        }
        let list = query_cards(ctx, &format!("{VISIBLE} AND s.match_pct >= 70 AND {NOT_DONE} AND (i.rating IS NULL OR i.rating >= 6.6) AND i.popularity <= CASE i.media {} ELSE 1e12 END", cutoffs.join(" ")), &[], "s.score DESC", 100, 0)?;
        used.take(spread(ctx, list, 40, lambda.max(0.45))?, 20)
    } else {
        vec![]
    };

    // Something different: well-liked titles that sit in the middle of your taste, not the top.
    let different = if personal {
        let list = query_cards(ctx, &format!("{VISIBLE} AND s.match_pct BETWEEN 40 AND 66 AND i.rating >= 7.2 AND {NOT_DONE}"), &[], "i.rating DESC, i.popularity DESC", 100, 0)?;
        used.take(spread(ctx, list, 40, 0.7)?, 20)
    } else {
        vec![]
    };

    // From the archive: older titles (five years and up) that fit.
    let archive = query_cards(ctx, &format!("{VISIBLE} AND i.release_date < ? AND {NOT_DONE}"), &[t(&days_from_today(-5 * 365))], best, 80, 0)?;
    let archive = used.take(spread(ctx, archive, 40, lambda)?, 20);

    Ok(json!({
        "personal": personal,
        "shelf": shelf,
        "fresh": fresh,
        "moods": moods,
        "because": because,
        "crossover": crossover,
        "people": people,
        "gems": gems,
        "different": different,
        "archive": archive,
    }))
}

/// Your favourite moods in the medium where you've explored them least: if you love melancholy
/// films and have never played a melancholy game, here are some.
fn crossover(ctx: &Ctx, rows: usize, used: &mut Used) -> Result<Vec<Value>> {
    let top: Vec<String> = {
        let conn = ctx.db.lock();
        let mut stmt = conn.prepare("SELECT feature FROM taste_profile WHERE feature LIKE 't:%' AND feature NOT IN ('t:short', 't:anime') AND weight > 0 ORDER BY weight DESC LIMIT 8")?;
        let rows = stmt.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    let mut out = vec![];
    let mut media_used: Vec<Media> = vec![];
    for feature in top {
        if out.len() >= rows {
            break;
        }
        // How much of this mood you've done in each medium.
        let done: std::collections::HashMap<String, i64> = {
            let conn = ctx.db.lock();
            let mut stmt = conn.prepare(&format!("SELECT i.media, count(*) FROM item_features f JOIN items i ON i.id = f.item_id WHERE f.feature = ?1 AND NOT {NOT_DONE} GROUP BY i.media"))?;
            let rows = stmt.query_map([&feature], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?.collect::<rusqlite::Result<_>>()?;
            rows
        };
        let total: i64 = done.values().sum();
        if total < 2 {
            continue;
        }
        // The least explored medium that has enough to show, not already used by another row.
        let mut media: Vec<Media> = Media::FEED.into_iter().filter(|m| !media_used.contains(m)).collect();
        media.sort_by_key(|m| done.get(m.as_str()).copied().unwrap_or(0));
        for m in media {
            if done.get(m.as_str()).copied().unwrap_or(0) * 4 > total {
                break; // You already do this mood plenty in every medium left.
            }
            let list = query_cards(
                ctx,
                &format!("{VISIBLE} AND i.media = ? AND {NOT_DONE} AND EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature = ?)"),
                &[t(m.as_str()), t(&feature)],
                "s.score DESC, i.popularity DESC",
                40,
                0,
            )?;
            let cards = used.take(list, 18);
            if cards.len() >= 6 {
                media_used.push(m);
                out.push(json!({ "feature": feature, "label": vocab::label(&feature), "media": m, "cards": cards }));
                break;
            }
        }
    }
    Ok(out)
}

/// Mood and theme tags with enough unseen titles, the ones you like first, each with a few covers.
pub fn moods(ctx: &Ctx, limit: usize) -> Result<Vec<Value>> {
    let rows: Vec<(String, i64, f64)> = {
        let conn = ctx.db.lock();
        // The titles that count are worked out once, then each mood's tags are counted against
        // them (the range lets the tag index be used; every mood tag starts with "t:").
        let mut stmt = conn.prepare(&format!(
            "WITH ok AS MATERIALIZED (SELECT i.id FROM items i JOIN scores s ON s.item_id = i.id WHERE {VISIBLE} AND {NOT_DONE})
             SELECT f.feature, count(*) AS n, COALESCE((SELECT weight FROM taste_profile p WHERE p.feature = f.feature), 0) AS w
             FROM item_features f JOIN ok ON ok.id = f.item_id
             WHERE f.feature >= 't:' AND f.feature < 't;' AND f.feature LIKE 't:%' AND f.feature NOT IN ('t:short', 't:anime')
             GROUP BY f.feature HAVING n >= {MIN_MOOD}
             ORDER BY (w > 0) DESC, w DESC, n DESC LIMIT {limit}"
        ))?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    let mut out = vec![];
    // Each tile shows covers of its own, not the same three hits on every tile.
    let mut shown: std::collections::HashSet<i64> = Default::default();
    for (feature, count, weight) in rows {
        let candidates =
            query_cards(ctx, &format!("{VISIBLE} AND i.poster IS NOT NULL AND {NOT_DONE} AND EXISTS (SELECT 1 FROM item_features x WHERE x.item_id = i.id AND x.feature = ?)"), &[t(&feature)], "s.score DESC, i.popularity DESC", 12, 0)?;
        let (fresh, repeat): (Vec<Card>, Vec<Card>) = candidates.into_iter().partition(|c| !shown.contains(&c.id));
        let covers: Vec<Card> = fresh.into_iter().chain(repeat).take(3).collect();
        shown.extend(covers.iter().map(|c| c.id));
        out.push(json!({
            "feature": feature,
            "label": vocab::label(&feature),
            "count": count,
            "liked": weight > 0.0,
            "covers": covers.iter().map(|c| json!({ "id": c.id, "poster": c.poster, "media": c.media, "title": c.title })).collect::<Vec<_>>(),
        }));
    }
    Ok(out)
}

/// "Because you loved X": the titles most like your recent favourites, one row per favourite.
fn because(ctx: &Ctx, rows: usize, used: &mut Used) -> Result<Vec<Value>> {
    let recent: Vec<(i64, String)> = {
        let conn = ctx.db.lock();
        let mut stmt = conn.prepare(
            "SELECT e.item_id, i.media FROM user_events e JOIN items i ON i.id = e.item_id
             WHERE i.media != 'artist' AND ((e.kind = 'rating' AND e.value >= 4) OR e.kind = 'like')
             GROUP BY e.item_id ORDER BY max(e.at) DESC LIMIT 30",
        )?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    // Take favourites from different media in turn, so the rows aren't all films.
    let mut seeds: Vec<i64> = vec![];
    let mut by_media: Vec<Vec<i64>> = Media::FEED.iter().map(|m| recent.iter().filter(|(_, x)| x == m.as_str()).map(|(id, _)| *id).collect()).collect();
    by_media.sort_by_key(|v| std::cmp::Reverse(v.len()));
    let longest = by_media.iter().map(Vec::len).max().unwrap_or(0);
    for i in 0..longest {
        for list in &by_media {
            if let Some(id) = list.get(i) {
                seeds.push(*id);
            }
        }
    }
    let mut out = vec![];
    for seed in seeds {
        if out.len() >= rows {
            break;
        }
        let ids = like(ctx, seed, 40)?;
        let fresh: Vec<i64> = ids.into_iter().filter(|id| !used.0.contains(id)).collect();
        if fresh.len() < 6 {
            continue;
        }
        let cards = {
            let conn = ctx.db.lock();
            let list = store::cards_by_ids(&conn, &fresh)?;
            list.into_iter().filter(|c| !c.done && c.match_pct.is_some()).take(18).collect::<Vec<_>>()
        };
        if cards.len() < 6 {
            continue;
        }
        used.0.extend(cards.iter().map(|c| c.id));
        let seed_card = store::cards_by_ids(&ctx.db.lock(), &[seed])?.into_iter().next();
        if let Some(seed_card) = seed_card {
            out.push(json!({ "seed": seed_card, "cards": cards }));
        }
    }
    Ok(out)
}

/// Titles most like `id`: its stored similar titles first, then by shared moods, genres and
/// creators, across every medium.
fn like(ctx: &Ctx, id: i64, limit: i64) -> Result<Vec<i64>> {
    let conn = ctx.db.lock();
    let mut out: Vec<i64> = {
        let mut stmt = conn.prepare("SELECT similar_id FROM item_similar WHERE item_id = ?1 LIMIT 14")?;
        let rows = stmt.query_map([id], |r| r.get(0))?.collect::<rusqlite::Result<Vec<i64>>>()?;
        rows
    };
    // Overlap is added up from the feature index alone, and only the titles that share enough
    // are then looked up and ranked.
    let mut stmt = conn.prepare(&format!(
        "SELECT o.item_id FROM (
            SELECT f2.item_id AS item_id, sum(f1.weight * f2.weight * CASE substr(f1.feature, 1, 2) WHEN 't:' THEN 1.0 WHEN 'c:' THEN 1.2 ELSE 0.5 END) AS overlap
            FROM item_features f1 JOIN item_features f2 ON f2.feature = f1.feature
            WHERE f1.item_id = ?1 AND f2.item_id != ?1 AND (f1.feature LIKE 't:%' OR f1.feature LIKE 'g:%' OR f1.feature LIKE 'c:%')
            GROUP BY f2.item_id HAVING count(*) >= 2
         ) o JOIN items i ON i.id = o.item_id JOIN scores s ON s.item_id = i.id
         WHERE {VISIBLE} ORDER BY o.overlap * (0.6 + COALESCE(s.score, 0)) DESC LIMIT ?2"
    ))?;
    for row in stmt.query_map(rusqlite::params![id, limit], |r| r.get::<_, i64>(0))? {
        let row = row?;
        if !out.contains(&row) {
            out.push(row);
        }
    }
    Ok(out)
}

/// Directors, actors, developers, studios and artists you like, with how much of theirs is here.
fn people(ctx: &Ctx, limit: usize) -> Result<Vec<Value>> {
    let candidates: Vec<(String, f64)> = {
        let conn = ctx.db.lock();
        let mut stmt = conn.prepare("SELECT feature, weight FROM taste_profile WHERE feature LIKE 'c:%' AND weight > 0 ORDER BY weight DESC LIMIT 60")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    let mut found: Vec<(bool, bool, f64, Value)> = vec![];
    for (feature, weight) in candidates {
        if found.len() >= limit * 3 {
            break;
        }
        let who = identify(ctx, &feature)?;
        let Some(who) = who else { continue };
        if who.total < 2 {
            continue;
        }
        // People with something new to you come first, and people before companies.
        let company = matches!(who.role.as_str(), "studio" | "network" | "label" | "publisher");
        found.push((who.unseen == 0, company, -weight, json!({ "feature": feature, "name": who.name, "role": who.role, "photo": who.photo, "total": who.total, "unseen": who.unseen, "poster": who.poster, "weight": weight })));
    }
    found.sort_by(|a, b| (a.0, a.1).cmp(&(b.0, b.1)).then(a.2.total_cmp(&b.2)));
    Ok(found.into_iter().take(limit).map(|f| f.3).collect())
}

struct Who {
    name: String,
    role: String,
    photo: Option<String>,
    poster: Option<String>,
    total: i64,
    unseen: i64,
}

/// Works out a creator feature's real name, main role and photo from the titles that carry it.
fn identify(ctx: &Ctx, feature: &str) -> Result<Option<Who>> {
    let Some(key) = feature.strip_prefix("c:") else { return Ok(None) };
    let conn = ctx.db.lock();
    let (total, unseen): (i64, i64) =
        conn.query_row(&format!("SELECT count(*), COALESCE(sum({NOT_DONE}), 0) FROM item_features f JOIN items i ON i.id = f.item_id WHERE f.feature = ?1 AND i.media != 'artist'"), [feature], |r| Ok((r.get(0)?, r.get(1)?)))?;
    if total == 0 {
        return Ok(None);
    }
    let mut stmt = conn.prepare("SELECT i.data, i.poster FROM item_features f JOIN items i ON i.id = f.item_id WHERE f.feature = ?1 AND i.media != 'artist' ORDER BY i.popularity DESC LIMIT 25")?;
    let rows: Vec<(String, Option<String>)> = stmt.query_map([feature], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
    let mut name: Option<String> = None;
    let mut roles: HashMap<String, usize> = HashMap::new();
    let mut photo: Option<String> = None;
    let poster = rows.iter().find_map(|r| r.1.clone());
    for (data, _) in &rows {
        let data: Value = serde_json::from_str(data).unwrap_or(Value::Null);
        for c in data["creators"].as_array().into_iter().flatten() {
            if let Some(n) = c["name"].as_str().filter(|n| slug(n) == key) {
                name.get_or_insert_with(|| n.to_string());
                *roles.entry(c["role"].as_str().unwrap_or("").to_string()).or_default() += 1;
            }
        }
        if photo.is_none() {
            photo = data["cast"].as_array().into_iter().flatten().find(|c| c["name"].as_str().map(|n| slug(n) == key).unwrap_or(false)).and_then(|c| c["photo"].as_str().map(String::from));
        }
    }
    // Albums carry their artist as a field rather than a credit.
    if name.is_none() {
        for (data, _) in &rows {
            let data: Value = serde_json::from_str(data).unwrap_or(Value::Null);
            if let Some(a) = data["artist"].as_str().filter(|a| slug(a) == key) {
                name = Some(a.to_string());
                roles.insert("artist".into(), 1);
                break;
            }
        }
    }
    let name = name.unwrap_or_else(|| key.split('-').map(|w| w[..1].to_uppercase() + &w[1..]).collect::<Vec<_>>().join(" "));
    let role = roles.into_iter().max_by_key(|(_, n)| *n).map(|(r, _)| r).unwrap_or_default();
    Ok(Some(Who { name, role, photo, poster, total, unseen }))
}

/// A mood, genre or person page: every title carrying the feature, with optional filters.
pub fn browse(ctx: &Ctx, feature: &str, f: &Filters, offset: usize, limit: usize) -> Result<Value> {
    if !(feature.starts_with("t:") || feature.starts_with("g:") || feature.starts_with("c:")) {
        return Err(Error::msg("That isn't something Marquee can browse by."));
    }
    let person = feature.starts_with("c:");
    let mut f = f.clone();
    f.genres = vec![feature.to_string()];
    let (mut w, args) = where_clause(ctx, &f);
    if person {
        // A person's page shows everything of theirs, seen or not, scored or not.
        w = w.replacen(VISIBLE, "i.media != 'artist'", 1);
    }
    let sort = if f.sort.is_empty() {
        if person {
            "date_desc"
        } else {
            "match"
        }
    } else {
        f.sort.as_str()
    };
    let cards = query_cards(ctx, &w, &args, order_by(sort), limit as i64 + 1, offset as i64)?;
    let more = cards.len() > limit;
    let page: Vec<Card> = cards.into_iter().take(limit).collect();

    let mut out = json!({ "feature": feature, "cards": page, "next": if more { Some(offset + limit) } else { None } });
    if offset == 0 {
        // Header facts, only with the first page.
        let conn = ctx.db.lock();
        let scope = if person { "i.media != 'artist'".to_string() } else { VISIBLE.to_string() };
        let mut stmt = conn.prepare(&format!("SELECT i.media, count(*) FROM item_features f JOIN items i ON i.id = f.item_id LEFT JOIN scores s ON s.item_id = i.id WHERE f.feature = ?1 AND {scope} GROUP BY i.media"))?;
        let by_media: serde_json::Map<String, Value> = stmt.query_map([feature], |r| Ok((r.get::<_, String>(0)?, json!(r.get::<_, i64>(1)?))))?.collect::<rusqlite::Result<_>>()?;
        let (seen, rated, avg): (i64, i64, Option<f64>) = conn.query_row(
            "SELECT count(DISTINCT i.id),
                    count(DISTINCT CASE WHEN e.kind = 'rating' THEN i.id END),
                    avg(CASE WHEN e.kind = 'rating' THEN e.value END)
             FROM item_features f JOIN items i ON i.id = f.item_id JOIN user_events e ON e.item_id = i.id
             WHERE f.feature = ?1 AND e.kind IN ('watched', 'play', 'rating')",
            [feature],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        let weight: Option<f64> = conn.query_row("SELECT weight FROM taste_profile WHERE feature = ?1", [feature], |r| r.get(0)).ok();
        let mode: Option<String> = conn.query_row("SELECT mode FROM taste_overrides WHERE feature = ?1", [feature], |r| r.get(0)).ok();
        drop(stmt);
        drop(conn);
        out["by_media"] = Value::Object(by_media);
        out["seen"] = json!(seen);
        out["rated"] = json!(rated);
        out["average"] = json!(avg.map(|a| (a * 10.0).round() / 10.0));
        out["weight"] = json!(weight);
        out["mode"] = json!(mode);
        if person {
            if let Some(who) = identify(ctx, feature)? {
                out["label"] = json!(who.name);
                out["role"] = json!(who.role);
                out["photo"] = json!(who.photo);
                out["total"] = json!(who.total);
            } else {
                out["label"] = json!(vocab::label(feature));
                out["total"] = json!(0);
            }
        } else {
            out["label"] = json!(vocab::label(feature));
            // Neighbouring moods: the tags that most often appear alongside this one.
            let conn = ctx.db.lock();
            let mut stmt = conn.prepare(
                "SELECT b.feature, count(*) AS n FROM item_features a JOIN item_features b ON b.item_id = a.item_id
                 WHERE a.feature = ?1 AND b.feature LIKE 't:%' AND b.feature != ?1 AND b.feature NOT IN ('t:short', 't:anime')
                 GROUP BY b.feature ORDER BY n DESC LIMIT 10",
            )?;
            let related: Vec<Value> = stmt.query_map([feature], |r| r.get::<_, String>(0))?.filter_map(|r| r.ok()).map(|f| json!({ "feature": f, "label": vocab::label(&f) })).collect();
            out["related"] = json!(related);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ctx::testing::ctx;

    fn seed(t: &crate::ctx::testing::TestCtx) -> Vec<i64> {
        let conn = t.ctx.db.lock();
        let mut ids = vec![];
        for i in 0..8 {
            let media = if i % 2 == 0 { Media::Movie } else { Media::Game };
            let mut d = ItemDraft::new(media, format!("Cozy {i}")).id("test", i);
            d.tags = vec!["cozy".into(), "whimsical".into()];
            d.creators = vec![Creator::new("Jane Fixture", if media == Media::Movie { "director" } else { "developer" })];
            d.release_date = Some(days_from_today(-30 - i as i64));
            d.poster = Some(format!("https://example.test/{i}.jpg"));
            d.detail_level = 1;
            ids.push(store::upsert_item(&conn, &d).unwrap());
        }
        ids
    }

    #[tokio::test]
    async fn moods_need_enough_titles_and_carry_covers() {
        let t = ctx();
        seed(&t);
        crate::sync::rescore(&t.ctx).unwrap();
        let moods = moods(&t.ctx, 10).unwrap();
        let cozy = moods.iter().find(|m| m["feature"] == "t:cozy").expect("cozy has eight titles");
        assert_eq!(cozy["count"], 8);
        assert_eq!(cozy["covers"].as_array().unwrap().len(), 3);
    }

    #[tokio::test]
    async fn a_person_page_finds_their_name_role_and_every_title() {
        let t = ctx();
        let ids = seed(&t);
        crate::sync::rescore(&t.ctx).unwrap();
        // Seen titles stay on a person's page.
        t.ctx.db.lock().execute("INSERT INTO user_events (item_id, source, kind, value, at) VALUES (?1, 'marquee', 'rating', 5, '2026-01-01T00:00:00Z')", [ids[0]]).unwrap();
        let page = browse(&t.ctx, "c:jane-fixture", &Filters::default(), 0, 50).unwrap();
        assert_eq!(page["label"], "Jane Fixture");
        assert_eq!(page["cards"].as_array().unwrap().len(), 8);
        assert_eq!(page["rated"], 1);
        assert_eq!(page["average"], 5.0);
        assert_eq!(page["by_media"]["movie"], 4);
    }

    #[tokio::test]
    async fn your_moods_show_up_in_a_medium_you_havent_tried_them_in_and_nothing_repeats() {
        let t = ctx();
        let mut loved = vec![];
        {
            let conn = t.ctx.db.lock();
            for i in 0..4 {
                let mut d = ItemDraft::new(Media::Movie, format!("Sad Film {i}")).id("test", 100 + i);
                d.tags = vec!["melancholic".into()];
                d.release_date = Some(days_from_today(-400));
                d.poster = Some(format!("https://example.test/f{i}.jpg"));
                loved.push(store::upsert_item(&conn, &d).unwrap());
            }
            // Plenty, so the shelf at the top doesn't take them all.
            for i in 0..30 {
                let mut d = ItemDraft::new(Media::Album, format!("Sad Album {i}")).id("test", 200 + i);
                d.tags = vec!["melancholic".into()];
                d.release_date = Some(days_from_today(-100 - i as i64));
                d.poster = Some(format!("https://example.test/a{i}.jpg"));
                store::upsert_item(&conn, &d).unwrap();
            }
            for id in &loved {
                conn.execute("INSERT INTO user_events (item_id, source, kind, value, at) VALUES (?1, 'marquee', 'rating', 5, '2026-01-01T00:00:00Z')", [id]).unwrap();
                conn.execute("INSERT INTO user_events (item_id, source, kind, value, at) VALUES (?1, 'marquee', 'watched', 1, '2026-01-01T00:00:00Z')", [id]).unwrap();
            }
        }
        crate::sync::rescore(&t.ctx).unwrap();
        let v = overview(&t.ctx).unwrap();
        let cross = v["crossover"].as_array().unwrap();
        assert!(!cross.is_empty(), "melancholy is loved in films and untried in music: {v}");
        assert_eq!(cross[0]["media"], "album");
        // A title appears in one section at most.
        let mut ids = vec![];
        for key in ["shelf", "fresh", "gems", "different", "archive"] {
            ids.extend(v[key].as_array().unwrap().iter().map(|c| c["id"].as_i64().unwrap()));
        }
        for row in v["because"].as_array().unwrap().iter().chain(cross) {
            ids.extend(row["cards"].as_array().unwrap().iter().map(|c| c["id"].as_i64().unwrap()));
        }
        let unique: std::collections::HashSet<_> = ids.iter().collect();
        assert_eq!(unique.len(), ids.len(), "no title in two sections");
    }

    #[test]
    fn only_moods_genres_and_people_can_be_browsed() {
        let t = ctx();
        assert!(browse(&t.ctx, "x:nope", &Filters::default(), 0, 10).is_err());
    }
}
