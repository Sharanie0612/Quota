//! Activity view categories. Legacy consumers keep their existing wire filters.
use crate::activity::{sources, Metric};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::OnceLock};

const AGENTS: &[&str] = &[
    "codex", "claude", "antigravity", "cursor", "zcode", "qoder", "harness", "trae", "workbuddy",
];

#[derive(Deserialize, Serialize)]
pub struct Filter {
    #[serde(default)]
    pub group: String,
    #[serde(default)]
    pub software: String,
}

// Only compare published IDs and exact aliases. In particular, a prefix,
// third-party namespace, effort suffix, or a local price override is insufficient.
fn official_vendor(name: &str) -> Option<&'static str> {
    static IDS: OnceLock<HashMap<String, &'static str>> = OnceLock::new();
    let ids = IDS.get_or_init(|| {
        let mut ids = HashMap::new();
        let names: HashMap<&'static str, Vec<&'static str>> =
            serde_json::from_str(include_str!("../../../data/activity-api-models.json"))
                .expect("built-in activity API model IDs");
        for (vendor, models) in names {
            for model in models {
                ids.insert(model.to_owned(), vendor);
            }
        }
        for entry in crate::catalog::embedded_file().entries.into_iter().filter(|e| e.verified) {
            let Some(source) = entry.source.as_deref().and_then(|url| reqwest::Url::parse(url).ok()) else {
                continue;
            };
            let vendor = match source.host_str() {
                Some("api-docs.deepseek.com") => "deepseek",
                Some("platform.kimi.com") => "moonshot",
                Some("docs.bigmodel.cn") => "zhipu",
                Some("mimo.mi.com") => "mimo",
                _ => continue,
            };
            for id in entry.r#match {
                if !id.contains('/') && !id.contains(':') {
                    ids.entry(id.to_ascii_lowercase()).or_insert(vendor);
                }
            }
        }
        ids
    });
    ids.get(&name.trim().to_ascii_lowercase()).copied()
}

pub fn software_group(event: &Metric) -> &str {
    let software = sources::software(event);
    if AGENTS.contains(&software) { software } else { "other" }
}

pub fn group(event: &Metric, software: &str) -> String {
    let access = sources::access(event);
    let hint = event.origin.as_ref().and_then(|origin| origin.api_hint);
    let official_api = match (software, access, hint) {
        ("trae" | "workbuddy", _, _) => false,
        (_, "builtin", _) | (_, _, Some(sources::ApiHint::ThirdParty)) => false,
        (_, "api", _) | (_, _, Some(sources::ApiHint::Api)) => true,
        _ => false,
    };
    if official_api {
        if let Some(vendor) = official_vendor(&event.model) {
            return format!("official/{vendor}");
        }
    }
    format!("software/{software}")
}

pub fn model_key(group: &str, model: &str) -> String {
    // Official IDs are ASCII. Software groups retain the spelling the software recorded.
    let name = if group.starts_with("official/") {
        std::borrow::Cow::Owned(model.trim().to_ascii_lowercase())
    } else {
        std::borrow::Cow::Borrowed(model)
    };
    format!("activity:{group}\u{1f}{name}")
}
