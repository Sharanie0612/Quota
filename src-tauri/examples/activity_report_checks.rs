//! Exercise the public report entry point with a deterministic, synthetic history.
use chrono::{Local, TimeZone};
use quota_lib::activity::{self, sources::Filters};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{fs, path::Path, time::Instant};

const DEVICE: &str = "11111111-1111-4111-8111-111111111111";
const REMOTE: &str = "22222222-2222-4222-8222-222222222222";
const ROWS: usize = 30_000;
// Ten complete reports, including separate custom API and unknown access buckets.
const EXPECTED_DIGEST: &str = "1cf34d0445c4c0939ea69a6ce3e8ff4816a7f48d9efc6c39fb4f5c5fbcfc893f";

fn seed(dir: &Path) {
    let options = serde_json::from_value(json!({
        "deviceId": DEVICE, "deviceName": "fixture", "autoCollect": false,
        "codexHome": "", "zcodeHome": "", "syncDir": "", "codexSshDevices": []
    }))
    .unwrap();
    activity::save_options(dir, &options).unwrap();
    assert_eq!(
        activity::report(dir, None, None, None).unwrap().totals.key,
        ""
    );
    let mut db = Connection::open(dir.join("activity.sqlite")).unwrap();
    let transaction = db.transaction().unwrap();
    let mut insert = transaction
        .prepare("INSERT INTO metrics(id,body) VALUES(?1,?2)")
        .unwrap();
    for i in 0..ROWS {
        let (source, model) = [
            ("codex", "gpt-fixture"),
            ("trae", "gpt-fixture"),
            ("zcode", "glm-fixture"),
            ("claude", "claude-fixture"),
        ][i % 4];
        let tool = i % 7 == 0;
        let amount = if tool { 0 } else { 10 };
        let id = format!("{i:064x}");
        let date = Local
            .with_ymd_and_hms(2020, 1, 1 + (i % 20) as u32, (i % 24) as u32, 0, 0)
            .unwrap();
        let mut body = json!({
            "id":id, "device":DEVICE, "source":source, "model":model,
            "session":format!("session-{}", (i / 4) % 160), "agent":"main",
            "kind":if tool {"tool"} else {"tokens"}, "tool":if tool {"read"} else {""},
            "timestamp":date.timestamp_millis(), "tokens":{
                "input":amount,"output":amount,"cached":amount/2,"cacheWrite":0,"reasoning":0,"total":2*amount
            },
            "channel":if source == "trae" { ["api","trae",""][(i / 4) % 3] } else { "" },
            "multica":source == "codex" && i % 8 == 0,
            "revision":if source == "zcode" && i % 11 == 0 { 2 } else { 0 }
        });
        if source == "claude" {
            body["origin"] = json!({"software":"claude","launcher":"direct","environment":DEVICE,"access":"api","cacheKnown":false});
        }
        insert.execute(params![id, body.to_string()]).unwrap();
    }
    drop(insert);
    transaction.commit().unwrap();
}

fn classify_usage(dir: &Path) {
    fs::create_dir(dir).unwrap();
    let options = serde_json::from_value(json!({"deviceId":DEVICE,"deviceName":"classification",
        "autoCollect":false,"codexHome":"","zcodeHome":"","syncDir":"","codexSshDevices":[]})).unwrap();
    activity::save_options(dir, &options).unwrap();
    activity::report(dir, None, None, None).unwrap();
    let db = Connection::open(dir.join("activity.sqlite")).unwrap();
    let at = Local::now().timestamp_millis() - 1000;
    let cases = [
        ("codex", "gpt-6.1-sol", "unknown", Some("api"), "multica", "official/custom", 100),
        ("claude", "GPT-6.1-sol", "api", None, "direct", "official/custom", 200),
        ("claude", "gpt-6.1-sol", "api", Some("thirdParty"), "direct", "software/claude", 300),
        ("cursor", "gpt-6.1-sol", "builtin", None, "direct", "software/cursor", 400),
        ("trae", "gpt-6.1-sol", "builtin", None, "direct", "software/trae", 500),
        ("trae", "gpt-6.1-sol", "api", None, "direct", "software/trae", 600),
        ("workbuddy", "claude-sonnet-4-6", "builtin", None, "direct", "software/workbuddy", 700),
        ("workbuddy", "gpt-6.1-sol", "api", None, "direct", "software/workbuddy", 800),
        ("workbuddy", "gpt-6.1-sol", "unknown", None, "direct", "software/workbuddy", 900),
        ("qoder", "gpt-6.1-sol-personal", "api", None, "direct", "software/qoder", 1000),
        ("antigravity", "gemini-3-flash-preview", "builtin", None, "direct", "software/antigravity", 1100),
        ("kimi", "kimi-k2.7-code", "unknown", None, "direct", "software/other", 1200),
        ("qoder", "deepseek-v4-pro", "api", None, "multica", "official/deepseek", 1300),
    ];
    for (index, (software, model, access, hint, launcher, _, tokens)) in cases.iter().enumerate() {
        let device = if index == 1 || *software == "qoder" { REMOTE } else { DEVICE };
        let mut metric: activity::Metric = serde_json::from_value(json!({
            "id":format!("{index:064x}"),"device":device,"source":software,"model":model,
            "session":format!("request-{index}"),"agent":"main","tool":"","kind":"tokens",
            "timestamp":at,"tokens":{"input":tokens,"total":tokens,"output":0,"cached":0,"cacheWrite":0,"reasoning":0},
            "origin":{"version":1,"software":software,"environment":device,"environmentKind":if device == DEVICE { "local" } else { "ssh" },
                "launcher":launcher,"access":access,"evidence":"native","apiHint":hint}
        })).unwrap();
        activity::merge_metric(&db, &metric, false).unwrap();
        if software == &"codex" || *hint == Some("thirdParty") {
            metric.origin.as_mut().unwrap().api_hint = None;
            assert!(!activity::merge_metric(&db, &metric, false).unwrap());
        }
    }
    let report_for = |group: &str, software: &str, environment: &str, launcher: &str, model: &str| {
        let filters = serde_json::from_value(json!({
            "launcher": launcher, "environment": environment,
            "classification": {"group": group, "software": software}
        })).unwrap();
        activity::report_workspace(dir, None, None, None, Some(model.into()), None, None, filters).unwrap()
    };
    let report = |group: &str, launcher: &str, model: &str| report_for(group, "", "", launcher, model);
    let all = report("", "", "");
    let expected: u64 = cases.iter().map(|row| row.6).sum();
    assert_eq!(all.totals.tokens.total, expected);
    assert_eq!(all.models.iter().map(|row| row.tokens.total).sum::<u64>(), expected);
    let choices = all.classification.as_ref().unwrap();
    assert_eq!(choices.categories.iter().map(|row| row.tokens.total).sum::<u64>(), expected);
    assert_eq!(choices.softwares.iter().map(|row| row.tokens.total).sum::<u64>(), expected);
    assert_eq!(report_for("", "qoder", REMOTE, "", "").totals.tokens.total, 2300);
    assert_eq!(report_for("official/deepseek", "qoder", REMOTE, "multica", "").totals.tokens.total, 1300);
    assert_eq!(report_for("official/deepseek", "qoder", DEVICE, "", "").totals.tokens.total, 0);
    assert_eq!(report_for("official/custom", "claude", REMOTE, "", "").totals.tokens.total, 200);
    assert_eq!(report_for("official/custom", "trae", "", "", "").totals.tokens.total, 0);
    assert_eq!(report_for("", "other", "", "", "").totals.tokens.total, 1200);
    for category in &choices.categories {
        let total: u64 = cases.iter().filter(|row| row.5 == category.key).map(|row| row.6).sum();
        assert_eq!(category.tokens.total, total, "{}", category.key);
    }
    let openai = report("official/custom", "", "");
    assert_eq!(openai.totals.tokens.total, 300);
    assert_eq!(openai.models.len(), 1);
    assert_eq!(openai.models[0].tokens.total, 300);
    assert_eq!(report("official/custom", "multica", "").totals.tokens.total, 100);
    assert_eq!(report("official/deepseek", "multica", "").totals.tokens.total, 1300);
    assert_eq!(report("software/qoder", "multica", "").totals.tokens.total, 0);
    assert_eq!(report("software/antigravity", "", "").totals.tokens.total, 1100);
    assert_eq!(report("software/other", "", "").totals.tokens.total, 1200);
    let trae = report("software/trae", "", "");
    assert_eq!(trae.totals.tokens.total, 1100);
    assert_eq!(trae.models.len(), 1);
    assert_eq!(report("", "", &trae.models[0].key).totals.tokens.total, 1100);
    let workbuddy = report("software/workbuddy", "", "");
    assert_eq!(workbuddy.totals.tokens.total, 2400);
    let gpt = workbuddy.models.iter().find(|row| row.key.ends_with("gpt-6.1-sol")).unwrap();
    assert_eq!(gpt.tokens.total, 1700);
    assert_eq!(report("software/workbuddy", "", &gpt.key).totals.tokens.total, 1700);
    println!("PASS exact official IDs, independent software and device filters, intersections, legacy totals and model drilldown");
}

fn main() {
    let temp = std::env::temp_dir().canonicalize().unwrap();
    let dir = temp.join(format!("quota-report-{}", uuid::Uuid::new_v4()));
    fs::create_dir(&dir).unwrap();
    seed(&dir);
    classify_usage(&dir.join("classified"));
    let mut fingerprint = Sha256::new();
    for (source, model, filter) in [
        ("", "", json!({})),
        ("without-trae", "", json!({})),
        ("multica", "", json!({})),
        ("", "model:gpt-fixture", json!({})),
        ("", "channel:api", json!({})),
        ("", "gpt-fixture\u{1f}unknown", json!({})),
        ("", "vendor:trae", json!({})),
        (
            "",
            "vendor:custom",
            json!({"launcher":"multica","environment":DEVICE}),
        ),
        (
            "",
            "",
            json!({"access":"api","vendor":"anthropic","software":"claude"}),
        ),
        ("", "no-such-model", json!({})),
    ] {
        let all = source.is_empty() && model.is_empty() && filter == json!({});
        let filters: Filters = serde_json::from_value(filter).unwrap();
        let report = activity::report_workspace(
            &dir,
            None,
            Some(source.into()),
            None,
            Some(model.into()),
            if all { None } else { Some("2020-01-02".into()) },
            if all { None } else { Some("2020-01-17".into()) },
            filters,
        )
        .unwrap();
        let total = report.totals.tokens.total;
        assert_eq!(
            report.daily.iter().map(|g| g.tokens.total).sum::<u64>(),
            total
        );
        assert_eq!(
            report.details.iter().map(|g| g.calls).sum::<u64>(),
            report.totals.calls
        );
        assert_eq!(
            report.models.iter().map(|g| g.tokens.input).sum::<u64>(),
            report.coverage.all_input
        );
        if all {
            assert_eq!(report.totals.sessions, 4 * 160);
            assert!(report.coverage.known_cache_input < report.coverage.all_input);
            assert_eq!(report.channels.len(), 3);
            for (access, vendor) in [("api","trae-api"),("unknown","trae-unknown"),("builtin","custom")] {
                let trae_total: u64 = report.details.iter().filter(|r| r.software=="trae" && r.access==access).map(|r| {
                    assert_eq!(r.vendor,vendor);
                    r.tokens.total
                }).sum();
                assert!(trae_total>0);
                if access!="builtin" {
                    let bucket=report.facets.vendors.iter().find(|g| g.key==vendor).unwrap();
                    assert_eq!(bucket.tokens.total,trae_total);
                }
            }
        }
        if model == "no-such-model" {
            assert_eq!(total, 0);
            assert!(!report.available_models.is_empty());
            assert!(!report.facets.softwares.is_empty());
        }
        let canonical: Value = serde_json::to_value(report).unwrap();
        fingerprint.update(serde_json::to_vec(&canonical).unwrap());
    }
    let mut timings = Vec::new();
    for _ in 0..5 {
        let start = Instant::now();
        let report = activity::report(&dir, None, None, None).unwrap();
        timings.push(start.elapsed().as_millis());
        std::hint::black_box(report);
    }
    timings.sort_unstable();
    let fixture = dir.canonicalize().unwrap();
    assert_eq!(fixture.parent(), Some(temp.as_path()));
    fs::remove_dir_all(fixture).unwrap();
    let digest = format!("{:x}", fingerprint.finalize());
    assert_eq!(
        digest, EXPECTED_DIGEST,
        "the serialized activity reports changed"
    );
    println!(
        "rows={ROWS} cases=10 sha256={digest} median_ms={} samples_ms={timings:?}",
        timings[2]
    );
}
