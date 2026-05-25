#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use std::collections::HashMap;
use std::env;
use std::fs;
use std::io::Read;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use wait_timeout::ChildExt;

static CODEX_RUN_COUNTER: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn hide_command_window(command: &mut Command) {
    #[cfg(windows)]
    {
        command.creation_flags(CREATE_NO_WINDOW);
    }

    #[cfg(not(windows))]
    {
        let _ = command;
    }
}

#[derive(Clone)]
struct CliResolution {
    executable: String,
    env_var: &'static str,
    source: &'static str,
    path_entries: Vec<PathBuf>,
}

fn home_dir() -> Option<PathBuf> {
    env::var_os("HOME")
        .or_else(|| env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

fn path_entries() -> Vec<PathBuf> {
    env::var_os("PATH")
        .map(|path| env::split_paths(&path).collect())
        .unwrap_or_default()
}

fn path_has_file(path: &Path) -> bool {
    fs::metadata(path)
        .map(|metadata| metadata.is_file())
        .unwrap_or(false)
}

fn executable_names(command_name: &str) -> Vec<String> {
    #[cfg(windows)]
    {
        if Path::new(command_name).extension().is_some() {
            vec![command_name.to_string()]
        } else {
            vec![
                format!("{command_name}.exe"),
                format!("{command_name}.cmd"),
                format!("{command_name}.bat"),
                command_name.to_string(),
            ]
        }
    }

    #[cfg(not(windows))]
    {
        vec![command_name.to_string()]
    }
}

fn command_candidate(dir: impl Into<PathBuf>, command_name: &str) -> Vec<PathBuf> {
    let dir = dir.into();
    executable_names(command_name)
        .into_iter()
        .map(|name| dir.join(name))
        .collect()
}

fn first_existing_candidate(candidates: Vec<PathBuf>) -> Option<PathBuf> {
    candidates.into_iter().find(|path| path_has_file(path))
}

fn find_on_path(command_name: &str) -> Option<PathBuf> {
    path_entries()
        .into_iter()
        .flat_map(|dir| command_candidate(dir, command_name))
        .find(|path| path_has_file(path))
}

#[cfg(windows)]
fn find_with_where(command_name: &str) -> Option<PathBuf> {
    let output = Command::new("where.exe")
        .arg(command_name)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(PathBuf::from)
        .find(|path| path_has_file(path))
}

#[cfg(not(windows))]
fn find_with_shell(command_name: &str) -> Option<PathBuf> {
    let shell = env::var("SHELL")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| {
            if Path::new("/bin/zsh").exists() {
                "/bin/zsh".to_string()
            } else {
                "/bin/sh".to_string()
            }
        });
    let output = Command::new(shell)
        .arg("-lc")
        .arg(format!("command -v {command_name}"))
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(PathBuf::from)
        .find(|path| path_has_file(path))
}

fn sorted_child_dirs(base: &Path) -> Vec<PathBuf> {
    let mut entries = fs::read_dir(base)
        .ok()
        .into_iter()
        .flat_map(|items| items.filter_map(Result::ok))
        .map(|entry| entry.path())
        .filter(|path| path.is_dir())
        .collect::<Vec<_>>();
    entries.sort_by(|left, right| {
        let left_modified = fs::metadata(left)
            .and_then(|metadata| metadata.modified())
            .ok();
        let right_modified = fs::metadata(right)
            .and_then(|metadata| metadata.modified())
            .ok();
        right_modified
            .cmp(&left_modified)
            .then_with(|| right.to_string_lossy().cmp(&left.to_string_lossy()))
    });
    entries
}

fn nvm_bin_dirs(home: &Path) -> Vec<PathBuf> {
    sorted_child_dirs(&home.join(".nvm").join("versions").join("node"))
        .into_iter()
        .map(|version_dir| version_dir.join("bin"))
        .collect()
}

fn fnm_bin_dirs(home: &Path) -> Vec<PathBuf> {
    sorted_child_dirs(&home.join(".fnm").join("node-versions"))
        .into_iter()
        .map(|version_dir| version_dir.join("installation").join("bin"))
        .collect()
}

fn common_tool_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(home) = home_dir() {
        dirs.push(home.join(".opencode").join("bin"));
        dirs.push(home.join(".bun").join("bin"));
        dirs.push(home.join(".local").join("bin"));
        dirs.push(home.join(".volta").join("bin"));
        dirs.push(home.join(".asdf").join("shims"));
        dirs.extend(nvm_bin_dirs(&home));
        dirs.extend(fnm_bin_dirs(&home));
    }
    dirs.push(PathBuf::from("/opt/homebrew/bin"));
    dirs.push(PathBuf::from("/usr/local/bin"));
    dirs.push(PathBuf::from("/usr/bin"));
    dirs.push(PathBuf::from("/bin"));
    dirs.push(PathBuf::from("/usr/sbin"));
    dirs.push(PathBuf::from("/sbin"));
    dirs
}

fn candidate_tool_paths(command_name: &str) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    if let Some(home) = home_dir() {
        if command_name == "codex" {
            for dir in nvm_bin_dirs(&home) {
                candidates.extend(command_candidate(dir, command_name));
            }
            for dir in fnm_bin_dirs(&home) {
                candidates.extend(command_candidate(dir, command_name));
            }
            candidates.extend(command_candidate(
                home.join(".volta").join("bin"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".asdf").join("shims"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".bun").join("bin"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".local").join("bin"),
                command_name,
            ));
        }

        if command_name == "opencode" {
            candidates.extend(command_candidate(
                home.join(".opencode").join("bin"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".bun").join("bin"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".local").join("bin"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".volta").join("bin"),
                command_name,
            ));
            candidates.extend(command_candidate(
                home.join(".asdf").join("shims"),
                command_name,
            ));
        }

        #[cfg(windows)]
        {
            if command_name == "codex" {
                if let Some(local_app_data) = env::var_os("LOCALAPPDATA") {
                    candidates.extend(command_candidate(
                        PathBuf::from(local_app_data)
                            .join("OpenAI")
                            .join("Codex")
                            .join("bin"),
                        command_name,
                    ));
                }
            }

            if command_name == "opencode" {
                candidates.extend(command_candidate(
                    home.join(".opencode").join("bin"),
                    command_name,
                ));
                candidates.extend(command_candidate(
                    home.join(".bun").join("bin"),
                    command_name,
                ));
            }

            if let Some(app_data) = env::var_os("APPDATA") {
                candidates.extend(command_candidate(
                    PathBuf::from(app_data).join("npm"),
                    command_name,
                ));
            }
            candidates.extend(command_candidate(
                home.join("AppData").join("Roaming").join("npm"),
                command_name,
            ));
        }
    }

    candidates.extend(command_candidate("/opt/homebrew/bin", command_name));
    candidates.extend(command_candidate("/usr/local/bin", command_name));
    candidates
}

fn dedupe_paths(paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut deduped = Vec::new();
    for path in paths {
        if !path.as_os_str().is_empty() && !deduped.iter().any(|item| item == &path) {
            deduped.push(path);
        }
    }
    deduped
}

fn resolve_cli(command_name: &'static str, env_var: &'static str) -> CliResolution {
    let mut path_entries_to_prepend = common_tool_dirs();

    if let Ok(path) = env::var(env_var) {
        let trimmed = path.trim();
        if !trimmed.is_empty() {
            let executable = PathBuf::from(trimmed);
            if let Some(parent) = executable.parent() {
                path_entries_to_prepend.insert(0, parent.to_path_buf());
            }
            return CliResolution {
                executable: trimmed.to_string(),
                env_var,
                source: env_var,
                path_entries: dedupe_paths(path_entries_to_prepend),
            };
        }
    }

    let resolved = find_on_path(command_name)
        .map(|path| (path, "PATH"))
        .or_else(|| {
            #[cfg(windows)]
            {
                find_with_where(command_name).map(|path| (path, "where.exe"))
            }

            #[cfg(not(windows))]
            {
                find_with_shell(command_name).map(|path| (path, "login shell"))
            }
        })
        .or_else(|| {
            first_existing_candidate(candidate_tool_paths(command_name))
                .map(|path| (path, "known install paths"))
        });

    if let Some((path, source)) = resolved {
        if let Some(parent) = path.parent() {
            path_entries_to_prepend.insert(0, parent.to_path_buf());
        }
        return CliResolution {
            executable: path.to_string_lossy().to_string(),
            env_var,
            source,
            path_entries: dedupe_paths(path_entries_to_prepend),
        };
    }

    CliResolution {
        executable: command_name.to_string(),
        env_var,
        source: "unresolved command name",
        path_entries: dedupe_paths(path_entries_to_prepend),
    }
}

fn configure_cli_command(command: &mut Command, resolution: &CliResolution) {
    hide_command_window(command);
    if let Some(path) = cli_child_path(resolution) {
        command.env("PATH", path);
    }
}

fn cli_child_path(resolution: &CliResolution) -> Option<String> {
    let mut entries = resolution.path_entries.clone();
    entries.extend(path_entries());
    env::join_paths(dedupe_paths(entries))
        .ok()
        .map(|path| path.to_string_lossy().to_string())
}

fn cli_start_error(tool_name: &str, resolution: &CliResolution, error: std::io::Error) -> String {
    let inherited_path = env::var("PATH").unwrap_or_else(|_| "(PATH is unset)".to_string());
    let child_path =
        cli_child_path(resolution).unwrap_or_else(|| "(could not build PATH)".to_string());
    format!(
        "Unable to start {tool_name} CLI using `{}` resolved from {}. Set {} to the full executable path if auto-discovery misses your install. Inherited PATH was: {}. Child PATH was: {}. {}",
        resolution.executable,
        resolution.source,
        resolution.env_var,
        inherited_path,
        child_path,
        error
    )
}

fn database_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("outreach-workbench.sqlite3"))
}

fn open_connection(app: &AppHandle) -> Result<Connection, String> {
    let path = database_path(app)?;
    let connection = Connection::open(path).map_err(|error| error.to_string())?;
    init_schema(&connection)?;
    Ok(connection)
}

fn init_schema(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch(
            r#"
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS campaigns (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              description TEXT NOT NULL DEFAULT '',
              website_url TEXT NOT NULL DEFAULT '',
              icon_url TEXT,
              icon_source TEXT,
              target_audience TEXT NOT NULL DEFAULT '',
              enabled_search_sources TEXT NOT NULL DEFAULT '["reddit","hacker_news","stackoverflow"]',
              source_targets TEXT NOT NULL DEFAULT '[]',
              target_topics TEXT NOT NULL DEFAULT '[]',
              positive_signals TEXT NOT NULL DEFAULT '[]',
              negative_signals TEXT NOT NULL DEFAULT '[]',
              allowed_links TEXT NOT NULL DEFAULT '[]',
              blocked_links TEXT NOT NULL DEFAULT '[]',
              tone_preferences TEXT NOT NULL DEFAULT '',
              no_link_fallback_preference TEXT NOT NULL DEFAULT '',
              target_communities TEXT NOT NULL DEFAULT '[]',
              campaign_cooldowns TEXT NOT NULL DEFAULT '',
              enabled INTEGER NOT NULL DEFAULT 1,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS global_rules (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              description TEXT NOT NULL DEFAULT '',
              type TEXT NOT NULL,
              severity TEXT NOT NULL,
              enabled INTEGER NOT NULL DEFAULT 1,
              condition TEXT NOT NULL DEFAULT '',
              action TEXT NOT NULL,
              priority INTEGER NOT NULL,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS campaign_rules (
              id TEXT PRIMARY KEY,
              campaign_id TEXT NOT NULL,
              name TEXT NOT NULL,
              condition TEXT NOT NULL DEFAULT '',
              action TEXT NOT NULL,
              enabled INTEGER NOT NULL DEFAULT 1,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL,
              FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS search_runs (
              id TEXT PRIMARY KEY,
              campaign_id TEXT NOT NULL,
              original_prompt TEXT NOT NULL,
              enhanced_prompt TEXT NOT NULL,
              generated_queries TEXT NOT NULL DEFAULT '[]',
              result_count INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL,
              FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS opportunities (
              id TEXT PRIMARY KEY,
              campaign_id TEXT NOT NULL,
              search_run_id TEXT NOT NULL,
              title TEXT NOT NULL,
              url TEXT NOT NULL,
              source TEXT NOT NULL,
              community TEXT NOT NULL,
              author_optional TEXT,
              age_label TEXT NOT NULL,
              activity_label TEXT NOT NULL,
              summary TEXT NOT NULL,
              match_reason TEXT NOT NULL,
              fit_score INTEGER NOT NULL,
              risk_score INTEGER NOT NULL,
              risk_label TEXT NOT NULL,
              suggested_action TEXT NOT NULL,
              status TEXT NOT NULL,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL,
              FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
              FOREIGN KEY (search_run_id) REFERENCES search_runs(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS thread_snapshots (
              id TEXT PRIMARY KEY,
              opportunity_id TEXT NOT NULL,
              title TEXT NOT NULL,
              url TEXT NOT NULL,
              source TEXT NOT NULL,
              community TEXT NOT NULL,
              content TEXT NOT NULL,
              captured_at TEXT NOT NULL,
              FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS drafts (
              id TEXT PRIMARY KEY,
              campaign_id TEXT NOT NULL,
              opportunity_id TEXT NOT NULL,
              thread_title TEXT NOT NULL,
              draft_text TEXT NOT NULL,
              status TEXT NOT NULL,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL,
              FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
              FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS history (
              id TEXT PRIMARY KEY,
              campaign_id TEXT NOT NULL,
              opportunity_id TEXT,
              thread_title TEXT NOT NULL,
              url TEXT,
              action TEXT NOT NULL,
              wording TEXT,
              created_at TEXT NOT NULL,
              FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS link_usage (
              id TEXT PRIMARY KEY,
              campaign_id TEXT NOT NULL,
              url TEXT NOT NULL,
              used_at TEXT NOT NULL,
              context TEXT NOT NULL DEFAULT '',
              FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS llm_runs (
              id TEXT PRIMARY KEY,
              provider TEXT NOT NULL,
              operation TEXT NOT NULL,
              input TEXT NOT NULL,
              output TEXT NOT NULL,
              created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
              key TEXT PRIMARY KEY,
              value TEXT NOT NULL,
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            "#,
        )
        .map_err(|error| error.to_string())?;

    let _ = connection.execute(
        r#"ALTER TABLE campaigns ADD COLUMN enabled_search_sources TEXT NOT NULL DEFAULT '["reddit","hacker_news","stackoverflow"]'"#,
        [],
    );
    let _ = connection.execute(
        r#"ALTER TABLE campaigns ADD COLUMN source_targets TEXT NOT NULL DEFAULT '[]'"#,
        [],
    );
    let _ = connection.execute(
        r#"ALTER TABLE campaigns ADD COLUMN website_url TEXT NOT NULL DEFAULT ''"#,
        [],
    );
    let _ = connection.execute(r#"ALTER TABLE campaigns ADD COLUMN icon_url TEXT"#, []);
    let _ = connection.execute(r#"ALTER TABLE campaigns ADD COLUMN icon_source TEXT"#, []);

    Ok(())
}

fn text(value: &Value, key: &str) -> String {
    value
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

fn opt_text(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(ToString::to_string)
}

fn integer(value: &Value, key: &str) -> i64 {
    value.get(key).and_then(Value::as_i64).unwrap_or_default()
}

fn boolean(value: &Value, key: &str) -> i64 {
    value.get(key).and_then(Value::as_bool).unwrap_or(false) as i64
}

fn json_text(value: &Value, key: &str) -> String {
    value
        .get(key)
        .map(Value::to_string)
        .unwrap_or_else(|| "[]".to_string())
}

fn materialize_state(connection: &mut Connection, state: &Value) -> Result<(), String> {
    let tx = connection
        .transaction()
        .map_err(|error| error.to_string())?;
    tx.execute_batch(
        r#"
        DELETE FROM link_usage;
        DELETE FROM history;
        DELETE FROM drafts;
        DELETE FROM thread_snapshots;
        DELETE FROM opportunities;
        DELETE FROM search_runs;
        DELETE FROM campaign_rules;
        DELETE FROM global_rules;
        DELETE FROM campaigns;
        DELETE FROM llm_runs;
        "#,
    )
    .map_err(|error| error.to_string())?;

    if let Some(items) = state.get("campaigns").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO campaigns (
                  id, name, description, website_url, icon_url, icon_source, target_audience, enabled_search_sources, source_targets, target_topics, positive_signals, negative_signals,
                  allowed_links, blocked_links, tone_preferences, no_link_fallback_preference,
                  target_communities, campaign_cooldowns, enabled, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)",
                params![
                    text(item, "id"),
                    text(item, "name"),
                    text(item, "description"),
                    text(item, "websiteUrl"),
                    opt_text(item, "iconUrl"),
                    opt_text(item, "iconSource"),
                    text(item, "targetAudience"),
                    json_text(item, "enabledSearchSources"),
                    json_text(item, "sourceTargets"),
                    json_text(item, "targetTopics"),
                    json_text(item, "positiveSignals"),
                    json_text(item, "negativeSignals"),
                    json_text(item, "allowedLinks"),
                    json_text(item, "blockedLinks"),
                    text(item, "tonePreferences"),
                    text(item, "noLinkFallbackPreference"),
                    json_text(item, "targetCommunities"),
                    text(item, "campaignCooldowns"),
                    boolean(item, "enabled"),
                    text(item, "createdAt"),
                    text(item, "updatedAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("globalRules").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO global_rules (
                  id, name, description, type, severity, enabled, condition, action, priority, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    text(item, "id"),
                    text(item, "name"),
                    text(item, "description"),
                    text(item, "type"),
                    text(item, "severity"),
                    boolean(item, "enabled"),
                    text(item, "condition"),
                    text(item, "action"),
                    integer(item, "priority"),
                    text(item, "createdAt"),
                    text(item, "updatedAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("campaignRules").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO campaign_rules (
                  id, campaign_id, name, condition, action, enabled, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    text(item, "id"),
                    text(item, "campaignId"),
                    text(item, "name"),
                    text(item, "condition"),
                    text(item, "action"),
                    boolean(item, "enabled"),
                    text(item, "createdAt"),
                    text(item, "updatedAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("searchRuns").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO search_runs (
                  id, campaign_id, original_prompt, enhanced_prompt, generated_queries, result_count, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    text(item, "id"),
                    text(item, "campaignId"),
                    text(item, "originalPrompt"),
                    text(item, "enhancedPrompt"),
                    json_text(item, "generatedQueries"),
                    integer(item, "resultCount"),
                    text(item, "createdAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("opportunities").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO opportunities (
                  id, campaign_id, search_run_id, title, url, source, community, author_optional, age_label,
                  activity_label, summary, match_reason, fit_score, risk_score, risk_label, suggested_action,
                  status, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
                params![
                    text(item, "id"),
                    text(item, "campaignId"),
                    text(item, "searchRunId"),
                    text(item, "title"),
                    text(item, "url"),
                    text(item, "source"),
                    text(item, "community"),
                    opt_text(item, "authorOptional"),
                    text(item, "ageLabel"),
                    text(item, "activityLabel"),
                    text(item, "summary"),
                    text(item, "matchReason"),
                    integer(item, "fitScore"),
                    integer(item, "riskScore"),
                    text(item, "riskLabel"),
                    text(item, "suggestedAction"),
                    text(item, "status"),
                    text(item, "createdAt"),
                    text(item, "updatedAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("threadSnapshots").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO thread_snapshots (
                  id, opportunity_id, title, url, source, community, content, captured_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    text(item, "id"),
                    text(item, "opportunityId"),
                    text(item, "title"),
                    text(item, "url"),
                    text(item, "source"),
                    text(item, "community"),
                    text(item, "content"),
                    text(item, "capturedAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("drafts").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO drafts (
                  id, campaign_id, opportunity_id, thread_title, draft_text, status, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    text(item, "id"),
                    text(item, "campaignId"),
                    text(item, "opportunityId"),
                    text(item, "threadTitle"),
                    text(item, "draftText"),
                    text(item, "status"),
                    text(item, "createdAt"),
                    text(item, "updatedAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("history").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO history (
                  id, campaign_id, opportunity_id, thread_title, url, action, wording, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    text(item, "id"),
                    text(item, "campaignId"),
                    opt_text(item, "opportunityId"),
                    text(item, "threadTitle"),
                    opt_text(item, "url"),
                    text(item, "action"),
                    opt_text(item, "wording"),
                    text(item, "createdAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("linkUsage").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO link_usage (id, campaign_id, url, used_at, context) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![
                    text(item, "id"),
                    text(item, "campaignId"),
                    text(item, "url"),
                    text(item, "usedAt"),
                    text(item, "context")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    if let Some(items) = state.get("llmRuns").and_then(Value::as_array) {
        for item in items {
            tx.execute(
                "INSERT INTO llm_runs (id, provider, operation, input, output, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    text(item, "id"),
                    text(item, "provider"),
                    text(item, "operation"),
                    text(item, "input"),
                    text(item, "output"),
                    text(item, "createdAt")
                ],
            )
            .map_err(|error| error.to_string())?;
        }
    }

    tx.commit().map_err(|error| error.to_string())
}

#[tauri::command]
fn load_app_state(app: AppHandle) -> Result<Value, String> {
    let connection = open_connection(&app)?;
    let state_json: Option<String> = connection
        .query_row(
            "SELECT value FROM settings WHERE key = 'app_state'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;

    match state_json {
        Some(json) => serde_json::from_str(&json).map_err(|error| error.to_string()),
        None => Ok(serde_json::json!({})),
    }
}

#[tauri::command]
fn save_app_state(app: AppHandle, state: Value) -> Result<(), String> {
    let mut connection = open_connection(&app)?;
    let json = serde_json::to_string(&state).map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO settings (key, value, updated_at)
             VALUES ('app_state', ?1, CURRENT_TIMESTAMP)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
            params![json],
        )
        .map_err(|error| error.to_string())?;
    materialize_state(&mut connection, &state)
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if url.trim().is_empty() {
        return Err("URL is empty".to_string());
    }
    webbrowser::open(&url).map_err(|error| error.to_string())
}

#[tauri::command]
fn copy_to_clipboard(text: String) -> Result<(), String> {
    let mut clipboard = arboard::Clipboard::new().map_err(|error| error.to_string())?;
    clipboard.set_text(text).map_err(|error| error.to_string())
}

#[tauri::command]
async fn http_json_request(
    method: String,
    url: String,
    headers: HashMap<String, String>,
    body: Option<Value>,
    timeout_ms: u64,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_millis(timeout_ms.max(1000)))
            .build()
            .map_err(|error| error.to_string())?;

        let method_upper = method.to_uppercase();
        let mut request = match method_upper.as_str() {
            "POST" => client.post(&url),
            "GET" => client.get(&url),
            other => return Err(format!("Unsupported HTTP method: {}", other)),
        };

        for (key, value) in headers {
            request = request.header(key, value);
        }

        if let Some(json_body) = body {
            if !json_body.is_null() {
                request = request.json(&json_body);
            }
        }

        let response = request.send().map_err(|error| error.to_string())?;
        let status = response.status();
        let text = response.text().map_err(|error| error.to_string())?;
        if !status.is_success() {
            return Err(format!(
                "{}: {}",
                status,
                text.chars().take(500).collect::<String>()
            ));
        }

        serde_json::from_str(&text).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn http_binary_request(
    method: String,
    url: String,
    headers: HashMap<String, String>,
    timeout_ms: u64,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_millis(timeout_ms.max(1000)))
            .build()
            .map_err(|error| error.to_string())?;

        let method_upper = method.to_uppercase();
        let mut request = match method_upper.as_str() {
            "GET" => client.get(&url),
            other => return Err(format!("Unsupported HTTP method: {}", other)),
        };

        for (key, value) in headers {
            request = request.header(key, value);
        }

        let response = request.send().map_err(|error| error.to_string())?;
        let status = response.status();
        let content_type = response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .unwrap_or("application/octet-stream")
            .to_string();
        if !status.is_success() {
            let text = response.text().unwrap_or_default();
            return Err(format!(
                "{}: {}",
                status,
                text.chars().take(500).collect::<String>()
            ));
        }

        let bytes = response.bytes().map_err(|error| error.to_string())?;
        Ok(serde_json::json!({
            "contentType": content_type,
            "bytes": bytes.to_vec()
        }))
    })
    .await
    .map_err(|error| error.to_string())?
}

fn strip_ansi(text: &str) -> String {
    let mut output = String::new();
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '\u{1b}' && chars.peek() == Some(&'[') {
            let _ = chars.next();
            for next in chars.by_ref() {
                if next.is_ascii_alphabetic() {
                    break;
                }
            }
        } else {
            output.push(ch);
        }
    }
    output
}

fn parse_opencode_models(text: &str) -> Vec<String> {
    let mut models = Vec::new();
    for line in strip_ansi(text).lines() {
        for token in line.split_whitespace() {
            let model = token
                .trim_matches(|ch: char| {
                    ch == ',' || ch == ';' || ch == ':' || ch == '"' || ch == '\'' || ch == '`'
                })
                .trim();
            if model.contains('/')
                && !model.contains("://")
                && model.chars().all(|ch| {
                    ch.is_ascii_alphanumeric() || matches!(ch, '/' | '-' | '_' | '.' | ':' | '@')
                })
                && !models.iter().any(|item| item == model)
            {
                models.push(model.to_string());
            }
        }
    }
    models.sort();
    models
}

fn codex_search_schema() -> Value {
    serde_json::json!({
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "results": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "title": { "type": "string" },
              "url": { "type": "string" },
              "source": { "type": "string" },
              "community": { "type": "string" },
              "authorOptional": { "type": "string" },
              "ageLabel": { "type": "string" },
              "activityLabel": { "type": "string" },
              "content": { "type": "string" }
            },
            "required": ["title", "url", "source", "community", "authorOptional", "ageLabel", "activityLabel", "content"]
          }
        }
      },
      "required": ["results"]
    })
}

#[tauri::command]
fn list_codex_models() -> Result<Vec<String>, String> {
    let resolution = resolve_cli("codex", "CODEX_EXECUTABLE");
    let mut command = Command::new(&resolution.executable);
    configure_cli_command(&mut command, &resolution);
    let output = command
        .arg("debug")
        .arg("models")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map_err(|error| cli_start_error("Codex", &resolution, error))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Codex model inspection failed: {}", stderr.trim()));
    }

    let json: Value = serde_json::from_slice(&output.stdout).map_err(|error| error.to_string())?;
    let models = json
        .get("models")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter(|item| item.get("visibility").and_then(Value::as_str) != Some("hide"))
                .filter_map(|item| {
                    item.get("slug")
                        .and_then(Value::as_str)
                        .map(ToString::to_string)
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    if models.is_empty() {
        return Err("Codex returned no visible models.".to_string());
    }

    Ok(models)
}

#[tauri::command]
async fn list_opencode_models() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let resolution = resolve_cli("opencode", "OPENCODE_EXECUTABLE");
        let mut command = Command::new(&resolution.executable);
        configure_cli_command(&mut command, &resolution);
        let output = command
            .arg("models")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
            .map_err(|error| cli_start_error("OpenCode", &resolution, error))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        if !output.status.success() {
            let details = if !stderr.trim().is_empty() {
                stderr.trim()
            } else {
                stdout.trim()
            };
            return Err(format!("OpenCode model inspection failed: {}", details));
        }

        let models = parse_opencode_models(&stdout);
        if models.is_empty() {
            return Err("OpenCode returned no visible models.".to_string());
        }
        Ok(models)
    })
    .await
    .map_err(|error| error.to_string())?
}

fn run_codex_command(
    prompt: String,
    model: Option<String>,
    timeout_ms: u64,
    live_search: bool,
    output_schema: Option<Value>,
    minimum_timeout_ms: u64,
) -> Result<String, String> {
    if prompt.trim().is_empty() {
        return Err("Prompt is empty".to_string());
    }

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();
    let nonce = CODEX_RUN_COUNTER.fetch_add(1, Ordering::Relaxed);
    let output_path =
        std::env::temp_dir().join(format!("outreach-workbench-codex-{}-{}.txt", stamp, nonce));
    let schema_path = output_schema
        .as_ref()
        .map(|schema| {
            let path = std::env::temp_dir().join(format!(
                "outreach-workbench-codex-schema-{}-{}.json",
                stamp, nonce
            ));
            fs::write(&path, serde_json::to_string(schema).unwrap_or_default()).map(|_| path)
        })
        .transpose()
        .map_err(|error| error.to_string())?;

    let resolution = resolve_cli("codex", "CODEX_EXECUTABLE");
    let mut command = Command::new(&resolution.executable);
    configure_cli_command(&mut command, &resolution);
    if live_search {
        command.arg("--search");
    }
    command
        .arg("exec")
        .arg("--skip-git-repo-check")
        .arg("--sandbox")
        .arg("read-only")
        .arg("--color")
        .arg("never")
        .arg("--output-last-message")
        .arg(&output_path)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if let Some(path) = schema_path.as_ref() {
        command.arg("--output-schema").arg(path);
    }

    if let Some(model_name) = model {
        let trimmed = model_name.trim();
        if !trimmed.is_empty() {
            command.arg("--model").arg(trimmed);
        }
    }

    command.arg(prompt);

    let mut child = command
        .spawn()
        .map_err(|error| cli_start_error("Codex", &resolution, error))?;

    let timeout = Duration::from_millis(timeout_ms.max(minimum_timeout_ms));
    let status = match child
        .wait_timeout(timeout)
        .map_err(|error| error.to_string())?
    {
        Some(status) => status,
        None => {
            let _ = child.kill();
            let _ = fs::remove_file(&output_path);
            if let Some(path) = schema_path.as_ref() {
                let _ = fs::remove_file(path);
            }
            return Err(format!(
                "Codex CLI timed out after {} ms",
                timeout.as_millis()
            ));
        }
    };

    let mut stdout = String::new();
    if let Some(mut stream) = child.stdout.take() {
        let _ = stream.read_to_string(&mut stdout);
    }
    let mut stderr = String::new();
    if let Some(mut stream) = child.stderr.take() {
        let _ = stream.read_to_string(&mut stderr);
    }

    let final_message = fs::read_to_string(&output_path).unwrap_or_else(|_| stdout.clone());
    let _ = fs::remove_file(&output_path);
    if let Some(path) = schema_path.as_ref() {
        let _ = fs::remove_file(path);
    }

    if !status.success() {
        let details = if !stderr.trim().is_empty() {
            stderr
        } else {
            stdout
        };
        return Err(format!("Codex CLI failed: {}", details.trim()));
    }

    let trimmed = final_message.trim();
    if trimmed.is_empty() {
        return Err("Codex CLI returned an empty response".to_string());
    }

    Ok(trimmed.to_string())
}

fn run_opencode_command(
    prompt: String,
    model: Option<String>,
    timeout_ms: u64,
) -> Result<String, String> {
    if prompt.trim().is_empty() {
        return Err("Prompt is empty".to_string());
    }

    let resolution = resolve_cli("opencode", "OPENCODE_EXECUTABLE");
    let mut command = Command::new(&resolution.executable);
    configure_cli_command(&mut command, &resolution);
    command
        .arg("run")
        .arg("--format")
        .arg("default")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if let Some(model_name) = model {
        let trimmed = model_name.trim();
        if !trimmed.is_empty() {
            command.arg("--model").arg(trimmed);
        }
    }

    command.arg(prompt);

    let mut child = command
        .spawn()
        .map_err(|error| cli_start_error("OpenCode", &resolution, error))?;

    let timeout = Duration::from_millis(timeout_ms.max(120_000));
    let status = match child
        .wait_timeout(timeout)
        .map_err(|error| error.to_string())?
    {
        Some(status) => status,
        None => {
            let _ = child.kill();
            return Err(format!(
                "OpenCode CLI timed out after {} ms",
                timeout.as_millis()
            ));
        }
    };

    let mut stdout = String::new();
    if let Some(mut stream) = child.stdout.take() {
        let _ = stream.read_to_string(&mut stdout);
    }
    let mut stderr = String::new();
    if let Some(mut stream) = child.stderr.take() {
        let _ = stream.read_to_string(&mut stderr);
    }

    if !status.success() {
        let details = if !stderr.trim().is_empty() {
            stderr
        } else {
            stdout
        };
        return Err(format!(
            "OpenCode CLI failed: {}",
            strip_ansi(details.trim())
        ));
    }

    let trimmed = strip_ansi(&stdout).trim().to_string();
    if trimmed.is_empty() {
        return Err("OpenCode CLI returned an empty response".to_string());
    }

    Ok(trimmed)
}

fn node_executable() -> String {
    if let Ok(path) = std::env::var("OUTREACH_NODE_EXECUTABLE") {
        if !path.trim().is_empty() {
            return path;
        }
    }

    "node".to_string()
}

fn facebook_capture_script_path(app: &AppHandle) -> Result<PathBuf, String> {
    let current = std::env::current_dir().map_err(|error| error.to_string())?;
    let mut candidates = vec![
        current.join("scripts").join("facebook-groups-capture.mjs"),
        current
            .join("..")
            .join("scripts")
            .join("facebook-groups-capture.mjs"),
    ];

    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(
            resource_dir
                .join("scripts")
                .join("facebook-groups-capture.mjs"),
        );
        candidates.push(resource_dir.join("facebook-groups-capture.mjs"));
    }

    candidates
        .into_iter()
        .find(|path| path.exists())
        .ok_or_else(|| "Could not find scripts/facebook-groups-capture.mjs".to_string())
}

fn read_partial_facebook_capture(path: &PathBuf, reason: &str) -> Option<Value> {
    let raw = fs::read_to_string(path).ok()?;
    let mut value: Value = serde_json::from_str(&raw).ok()?;
    let result_count = value
        .get("results")
        .and_then(Value::as_array)
        .map(|results| results.len())
        .unwrap_or(0);
    if result_count == 0 {
        return None;
    }

    if let Value::Object(map) = &mut value {
        let debug = map
            .entry("debug".to_string())
            .or_insert_with(|| serde_json::json!({}));
        if let Value::Object(debug_map) = debug {
            debug_map.insert("partial".to_string(), Value::Bool(true));
            debug_map.insert(
                "partialReason".to_string(),
                Value::String(reason.to_string()),
            );
        }
    }

    Some(value)
}

fn run_facebook_capture_command(app: AppHandle, mut input: Value) -> Result<Value, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&app_dir).map_err(|error| error.to_string())?;
    let profile_dir = app_dir.join("facebook-playwright-profile");
    fs::create_dir_all(&profile_dir).map_err(|error| error.to_string())?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();
    let partial_output_path =
        std::env::temp_dir().join(format!("outreach-facebook-capture-partial-{}.json", stamp));

    if let Value::Object(map) = &mut input {
        map.insert(
            "profileDir".to_string(),
            Value::String(profile_dir.to_string_lossy().to_string()),
        );
        map.insert(
            "partialOutputPath".to_string(),
            Value::String(partial_output_path.to_string_lossy().to_string()),
        );
    } else {
        input = serde_json::json!({
            "profileDir": profile_dir.to_string_lossy().to_string(),
            "partialOutputPath": partial_output_path.to_string_lossy().to_string()
        });
    }

    let script_path = facebook_capture_script_path(&app)?;
    let input_path = std::env::temp_dir().join(format!("outreach-facebook-capture-{}.json", stamp));
    fs::write(
        &input_path,
        serde_json::to_string(&input).map_err(|error| error.to_string())?,
    )
    .map_err(|error| error.to_string())?;

    let timeout_ms = input
        .get("timeoutMs")
        .and_then(Value::as_u64)
        .unwrap_or(600_000)
        .max(600_000);
    let mut command = Command::new(node_executable());
    hide_command_window(&mut command);
    let mut child = command
        .arg(&script_path)
        .arg("--input")
        .arg(&input_path)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| {
            format!(
                "Unable to start Node for Facebook capture. Install Node or set OUTREACH_NODE_EXECUTABLE. {}",
                error
            )
        })?;

    let timeout = Duration::from_millis(timeout_ms);
    let status = match child
        .wait_timeout(timeout)
        .map_err(|error| error.to_string())?
    {
        Some(status) => status,
        None => {
            let _ = child.kill();
            let reason = format!(
                "Facebook capture timed out after {} ms",
                timeout.as_millis()
            );
            let partial = read_partial_facebook_capture(&partial_output_path, &reason);
            let _ = fs::remove_file(&input_path);
            let _ = fs::remove_file(&partial_output_path);
            if let Some(value) = partial {
                return Ok(value);
            }
            return Err(reason);
        }
    };

    let mut stdout = String::new();
    if let Some(mut stream) = child.stdout.take() {
        let _ = stream.read_to_string(&mut stdout);
    }
    let mut stderr = String::new();
    if let Some(mut stream) = child.stderr.take() {
        let _ = stream.read_to_string(&mut stderr);
    }
    let _ = fs::remove_file(&input_path);

    if !status.success() {
        let details = if !stderr.trim().is_empty() {
            stderr.trim()
        } else {
            stdout.trim()
        };
        let partial = read_partial_facebook_capture(&partial_output_path, details);
        let _ = fs::remove_file(&partial_output_path);
        if let Some(value) = partial {
            return Ok(value);
        }
        return Err(format!("Facebook capture failed: {}", details));
    }

    let output = match serde_json::from_str(&stdout) {
        Ok(value) => Ok(value),
        Err(error) => {
            let reason = format!(
                "Facebook capture returned invalid JSON: {}. Output: {}",
                error,
                stdout.chars().take(500).collect::<String>()
            );
            if let Some(value) = read_partial_facebook_capture(&partial_output_path, &reason) {
                Ok(value)
            } else {
                Err(reason)
            }
        }
    };
    let _ = fs::remove_file(&partial_output_path);
    output
}

#[tauri::command]
async fn run_codex_prompt(
    prompt: String,
    model: Option<String>,
    timeout_ms: u64,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run_codex_command(prompt, model, timeout_ms, false, None, 120_000)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn run_codex_web_search(
    prompt: String,
    model: Option<String>,
    timeout_ms: u64,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run_codex_command(
            prompt,
            model,
            timeout_ms,
            true,
            Some(codex_search_schema()),
            30_000,
        )
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn run_opencode_prompt(
    prompt: String,
    model: Option<String>,
    timeout_ms: u64,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || run_opencode_command(prompt, model, timeout_ms))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn capture_facebook_group_posts(app: AppHandle, input: Value) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || run_facebook_capture_command(app, input))
        .await
        .map_err(|error| error.to_string())?
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_app_state,
            save_app_state,
            open_url,
            copy_to_clipboard,
            http_json_request,
            http_binary_request,
            list_codex_models,
            list_opencode_models,
            run_codex_prompt,
            run_codex_web_search,
            run_opencode_prompt,
            capture_facebook_group_posts
        ])
        .run(tauri::generate_context!())
        .expect("error while running Outreach Workbench");
}
