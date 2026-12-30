//! Times the engine calls the UI makes on start-up and on each screen, against a large made-up
//! library (no network). Run with `cargo run --release -p marquee-core --example perf [titles]`.
//! Prints each call's median time over several runs and the process's peak memory.

use marquee_core::model::{Creator, EventKind, ItemDraft, Media};
use marquee_core::{api, db::Db, store, sync, Ctx};
use rand::{rngs::StdRng, Rng, SeedableRng};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;

const GENRES: &[&str] = &["drama", "comedy", "horror", "sci-fi", "thriller", "action", "romance", "animation", "documentary", "rpg", "platformer", "indie", "strategy", "rock", "electronic", "hip-hop", "jazz", "pop", "ambient", "folk"];
const TAGS: &[&str] = &[
    "cozy",
    "dark",
    "slow burn",
    "mind-bending",
    "feel-good",
    "melancholy",
    "whimsical",
    "tense",
    "epic",
    "quirky",
    "atmospheric",
    "funny",
    "sad",
    "uplifting",
    "gritty",
    "dreamy",
    "nostalgic",
    "chill",
    "violent",
    "romantic",
    "co-op",
    "open world",
    "groove",
    "electronics",
    "acoustic",
];

fn date(days: i64) -> String {
    (chrono::Local::now().date_naive() + chrono::Duration::days(days)).format("%Y-%m-%d").to_string()
}

fn peak_rss_mb() -> f64 {
    std::fs::read_to_string("/proc/self/status").ok().and_then(|s| s.lines().find(|l| l.starts_with("VmHWM:")).and_then(|l| l.split_whitespace().nth(1)?.parse::<f64>().ok())).map(|kb| kb / 1024.0).unwrap_or(0.0)
}

fn seed(db: &Db, n: usize) {
    let mut rng = StdRng::seed_from_u64(7);
    let medias = [Media::Movie, Media::Tv, Media::Game, Media::Album];
    let mut conn = db.lock();
    let tx = conn.transaction().unwrap();
    let mut ids = vec![];
    for i in 0..n {
        let media = medias[i % 4];
        let mut d = ItemDraft::new(media, format!("Sample title {i}")).id("perf", i);
        d.release_date = Some(date(rng.gen_range(-3650..120)));
        d.year = d.release_date.as_ref().and_then(|s| s[..4].parse().ok());
        d.poster = Some(format!("https://example.test/p/{i}.jpg"));
        if rng.gen_bool(0.6) {
            d.backdrop = Some(format!("https://example.test/b/{i}.jpg"));
        }
        d.overview = Some("A made-up title for timing the engine.".repeat(3));
        d.runtime = Some(rng.gen_range(20..180));
        d.popularity = rng.gen_range(0.0..500.0f64).powf(1.3);
        d.rating = Some(rng.gen_range(4.0..9.5));
        d.genres = (0..rng.gen_range(1..4)).map(|_| GENRES[rng.gen_range(0..GENRES.len())].to_string()).collect();
        d.tags = (0..rng.gen_range(2..8)).map(|_| TAGS[rng.gen_range(0..TAGS.len())].to_string()).collect();
        let role = match media {
            Media::Movie | Media::Tv => "director",
            Media::Game => "developer",
            _ => "artist",
        };
        d.creators = vec![Creator::new(format!("Person {}", rng.gen_range(0..n / 8 + 1)), role), Creator::new(format!("Person {}", rng.gen_range(0..n / 8 + 1)), "cast")];
        if rng.gen_bool(0.03) {
            d.data.insert("trending".into(), json!(1));
        }
        if media == Media::Game && rng.gen_bool(0.2) {
            d.data.insert("discount".into(), json!(rng.gen_range(0..80)));
        }
        d.detail_level = 1;
        ids.push((store::upsert_item(&tx, &d).unwrap(), media));
    }
    for (k, (id, media)) in ids.iter().enumerate() {
        if k % 12 == 0 {
            let at = format!("2026-{:02}-{:02}T{:02}:{:02}:00Z", 1 + k % 11, 1 + k % 27, k % 24, k % 60);
            store::record_event(&tx, *id, "perf", EventKind::Rating, rng.gen_range(1..=10) as f64 / 2.0, Some(&at), None, &Value::Null).unwrap();
        } else if k % 29 == 0 {
            let kind = if *media == Media::Game { EventKind::Wishlist } else { EventKind::Watched };
            let at = format!("2026-{:02}-{:02}T{:02}:{:02}:30Z", 1 + k % 11, 1 + k % 27, k % 24, k % 60);
            store::record_event(&tx, *id, "perf", kind, 1.0, Some(&at), None, &Value::Null).unwrap();
        }
    }
    tx.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarded', 'true')", []).unwrap();
    tx.commit().unwrap();
}

fn ctx_for(db: Db, dir: &std::path::Path) -> Arc<Ctx> {
    let (http, _net) = marquee_core::net::testing::http(&db);
    let host = Arc::new(marquee_core::ctx::RecordingHost::default());
    Arc::new(Ctx::new(db, http, Arc::new(marquee_core::secrets::MemorySecrets::new()), host, dir.to_path_buf(), "0.0.0", HashMap::new()))
}

#[tokio::main]
async fn main() {
    // With MARQUEE_PERF_OPEN=<file>, only time opening that database (the first launch of a new
    // version on an existing library, say) and stop.
    if let Some(file) = std::env::var_os("MARQUEE_PERF_OPEN") {
        let t = Instant::now();
        let _db = Db::open(std::path::Path::new(&file)).unwrap();
        println!("db open: {:.1} ms", t.elapsed().as_secs_f64() * 1000.0);
        return;
    }
    let n: usize = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(20_000);
    let runs: usize = std::env::args().nth(2).and_then(|s| s.parse().ok()).unwrap_or(7);
    let dir = std::env::temp_dir().join(format!("marquee-perf-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("marquee.db");
    {
        let db = Db::open(&path).unwrap();
        let t = Instant::now();
        seed(&db, n);
        let ctx = ctx_for(db, &dir);
        sync::rescore(&ctx).unwrap();
        eprintln!("seeded {n} titles and scored them in {:.1}s", t.elapsed().as_secs_f64());
        ctx.db.checkpoint().unwrap();
    }

    // A fresh open, as on launch.
    let t = Instant::now();
    let db = Db::open(&path).unwrap();
    let open_ms = t.elapsed().as_secs_f64() * 1000.0;
    let ctx = ctx_for(db, &dir);

    let calls: Vec<(&str, Value)> = vec![
        ("bootstrap", json!({})),
        ("home", json!({})),
        ("today", json!({})),
        ("notifications", json!({})),
        ("for_you", json!({ "limit": 40 })),
        ("hub", json!({ "media": "movie", "limit": 60 })),
        ("hub", json!({ "media": "game", "limit": 60 })),
        ("discover", json!({})),
        ("discover.moods", json!({})),
        ("discover.browse", json!({ "feature": "t:cozy", "limit": 60 })),
        ("calendar", json!({ "from": date(-15), "to": date(45) })),
        ("taste", json!({})),
        ("taste.builder", json!({})),
        ("ratings", json!({})),
        ("backlog", json!({})),
        ("picker.facets", json!({ "kind": "movie" })),
        ("quick_rate", json!({})),
        ("search.local", json!({ "query": "sample title 12" })),
        ("wrapped", json!({})),
    ];
    println!("db open (cold): {open_ms:.1} ms");
    let mut first = vec![];
    let mut dump = serde_json::Map::new();
    for (i, (m, p)) in calls.iter().enumerate() {
        let t = Instant::now();
        let r = api::dispatch(&ctx, m, p.clone()).await;
        first.push(t.elapsed().as_secs_f64() * 1000.0);
        match r {
            Ok(v) => {
                dump.insert(format!("{i:02} {m}"), v);
            }
            Err(e) => eprintln!("{m}: {e}"),
        }
    }
    // With MARQUEE_PERF_DUMP=<file>, every result is written out, so two builds can be compared.
    if let Some(file) = std::env::var_os("MARQUEE_PERF_DUMP") {
        std::fs::write(file, serde_json::to_string_pretty(&Value::Object(dump)).unwrap()).unwrap();
    }
    let mut total = 0.0;
    for (i, (m, p)) in calls.iter().enumerate() {
        let mut times = vec![];
        for _ in 0..runs {
            let t = Instant::now();
            let _ = api::dispatch(&ctx, m, p.clone()).await;
            times.push(t.elapsed().as_secs_f64() * 1000.0);
        }
        times.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let med = times[times.len() / 2];
        total += med;
        let label = if let Some(x) = p.get("media").or(p.get("kind")).and_then(|v| v.as_str()) { format!("{m} ({x})") } else { m.to_string() };
        println!("{label:<28} first {:>8.1} ms   median {:>8.1} ms", first[i], med);
    }
    let t = Instant::now();
    sync::rescore(&ctx).unwrap();
    println!("rescore: {:.1} ms", t.elapsed().as_secs_f64() * 1000.0);
    println!("sum of medians: {total:.1} ms");
    println!("peak memory: {:.1} MB", peak_rss_mb());
    if std::env::var_os("MARQUEE_PERF_KEEP").is_some() {
        eprintln!("kept {}", path.display());
    } else {
        let _ = std::fs::remove_dir_all(&dir);
    }
}
