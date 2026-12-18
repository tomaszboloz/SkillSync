use crate::errors::SkillSyncError;
use crate::services::managed_manifest::ManagedManifest;
use std::ffi::{OsStr, OsString};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

/// The official Claude Code CLI owns its cache and registry. Updating its
/// cache directly would leave `installed_plugins.json` inconsistent, so this
/// adapter delegates only to `claude plugin update` after proving that the
/// selected cache directory is an active registry entry.
#[derive(Debug, Clone)]
pub struct ClaudePluginInstallation {
    pub identifier: String,
    pub scope: String,
    pub install_path: PathBuf,
    pub plugins_root: PathBuf,
    pub project_path: Option<PathBuf>,
    pub git_commit_sha: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ClaudeMarketplaceInstallation {
    pub name: String,
    pub install_path: PathBuf,
    pub plugins_root: PathBuf,
}

pub struct ClaudePluginService;

impl ClaudePluginService {
    pub fn plugin_version(path: &Path) -> Option<String> {
        for relative in [
            ".claude-plugin/plugin.json",
            ".codex-plugin/plugin.json",
            ".cursor-plugin/plugin.json",
            "plugin.json",
        ] {
            let version = fs::read_to_string(path.join(relative))
                .ok()
                .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
                .and_then(|manifest| {
                    manifest
                        .get("version")
                        .and_then(serde_json::Value::as_str)
                        .map(str::trim)
                        .filter(|v| !v.is_empty())
                        .map(str::to_string)
                });
            if version.is_some() {
                return version;
            }
        }
        Self::installation_for_path(path)
            .and_then(|installation| installation.version)
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
    }

    pub fn installation_for_path(path: &Path) -> Option<ClaudePluginInstallation> {
        let plugins_root = Self::plugins_root_for(path)?;
        let registry = Self::read_registry(&plugins_root)?;
        let plugins = registry.get("plugins")?.as_object()?;
        let canonical_path = fs::canonicalize(path).ok()?;

        let mut matches: Vec<ClaudePluginInstallation> = Vec::new();
        for (identifier, entries) in plugins {
            let Some(entry_list) = entries.as_array() else {
                continue;
            };
            for entry in entry_list {
                let Some(install_path_str) =
                    entry.get("installPath").and_then(serde_json::Value::as_str)
                else {
                    continue;
                };
                let install_path = PathBuf::from(install_path_str);
                if fs::canonicalize(&install_path).ok().as_ref() == Some(&canonical_path) {
                    matches.push(ClaudePluginInstallation {
                        identifier: identifier.to_string(),
                        scope: entry
                            .get("scope")
                            .and_then(serde_json::Value::as_str)
                            .unwrap_or("user")
                            .to_string(),
                        install_path,
                        plugins_root: plugins_root.clone(),
                        project_path: entry
                            .get("projectPath")
                            .and_then(serde_json::Value::as_str)
                            .map(PathBuf::from),
                        git_commit_sha: entry
                            .get("gitCommitSha")
                            .and_then(serde_json::Value::as_str)
                            .map(str::to_string),
                        version: entry
                            .get("version")
                            .and_then(serde_json::Value::as_str)
                            .map(str::to_string),
                    });
                }
            }
        }

        // Prefer `user` scope when the same cache path is registered under multiple scopes.
        matches
            .iter()
            .position(|inst| inst.scope == "user")
            .or_else(|| matches.iter().position(|inst| inst.scope == "project"))
            .or(if matches.is_empty() { None } else { Some(0) })
            .map(|idx| matches.swap_remove(idx))
    }

    pub fn has_active_cache_for_marketplace_plugin(path: &Path) -> bool {
        let Some(marketplace) = Self::marketplace_for_path(path) else {
            return false;
        };
        let Ok(canonical_path) = fs::canonicalize(path) else {
            return false;
        };
        if canonical_path == marketplace.install_path {
            return false;
        }
        let Some(registry) = Self::read_registry(&marketplace.plugins_root) else {
            return false;
        };
        let Some(plugins) = registry
            .get("plugins")
            .and_then(serde_json::Value::as_object)
        else {
            return false;
        };
        let plugin_name = Self::manifest_plugin_name(path).or_else(|| {
            path.file_name()
                .and_then(|name| name.to_str())
                .map(str::to_string)
        });
        let Some(plugin_name) = plugin_name else {
            return false;
        };
        let identifier = format!("{plugin_name}@{}", marketplace.name);
        plugins
            .get(&identifier)
            .and_then(serde_json::Value::as_array)
            .is_some_and(|entries| {
                entries.iter().any(|entry| {
                    entry
                        .get("installPath")
                        .and_then(serde_json::Value::as_str)
                        .and_then(|p| fs::canonicalize(p).ok())
                        .is_some_and(|resolved| resolved.exists() && resolved != canonical_path)
                })
            })
    }

    fn manifest_plugin_name(path: &Path) -> Option<String> {
        for relative in [
            ".claude-plugin/plugin.json",
            ".codex-plugin/plugin.json",
            ".cursor-plugin/plugin.json",
            "plugin.json",
        ] {
            let name = fs::read_to_string(path.join(relative))
                .ok()
                .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
                .and_then(|manifest| {
                    manifest
                        .get("name")
                        .and_then(serde_json::Value::as_str)
                        .map(str::trim)
                        .filter(|v| !v.is_empty())
                        .map(str::to_string)
                });
            if name.is_some() {
                return name;
            }
        }
        None
    }

    /// Resolve a marketplace checkout through Claude Code's own registry.
    /// Marketplace directories are not plugin cache repositories and must not
    /// be updated with Git operations or arbitrary package scripts.
    pub fn marketplace_for_path(path: &Path) -> Option<ClaudeMarketplaceInstallation> {
        let install_path = fs::canonicalize(path).ok()?;
        let marketplaces = install_path.ancestors().find(|ancestor| {
            ancestor
                .file_name()
                .is_some_and(|name| name == "marketplaces")
                && ancestor
                    .parent()
                    .and_then(Path::parent)
                    .and_then(Path::file_name)
                    .is_some_and(|name| name == ".claude")
        })?;
        let plugins_root = marketplaces.parent()?.to_path_buf();
        let registry = fs::read_to_string(plugins_root.join("known_marketplaces.json"))
            .ok()
            .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())?;
        let mut best: Option<(usize, ClaudeMarketplaceInstallation)> = None;
        for (name, value) in registry.as_object()? {
            let Some(registered_str) = value
                .get("installLocation")
                .and_then(serde_json::Value::as_str)
            else {
                continue;
            };
            let Ok(registered) = fs::canonicalize(registered_str) else {
                continue;
            };
            if install_path == registered || install_path.starts_with(&registered) {
                let depth = registered.components().count();
                if best
                    .as_ref()
                    .is_none_or(|(best_depth, _)| depth > *best_depth)
                {
                    best = Some((
                        depth,
                        ClaudeMarketplaceInstallation {
                            name: name.clone(),
                            install_path: registered,
                            plugins_root: plugins_root.clone(),
                        },
                    ));
                }
            }
        }
        best.map(|(_, entry)| entry)
    }

    pub fn update_marketplace(path: &Path) -> Result<Vec<PathBuf>, SkillSyncError> {
        let marketplace = Self::marketplace_for_path(path).ok_or_else(|| {
            SkillSyncError::UnsupportedUpdateMethod(format!(
                "{} nie jest aktywnym marketplace Claude Code z rejestrem known_marketplaces.json",
                path.display()
            ))
        })?;
        let requested_path = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
        let relative = requested_path
            .strip_prefix(&marketplace.install_path)
            .ok()
            .map(Path::to_path_buf)
            .unwrap_or_default();
        let cli = Self::resolve_cli().ok_or_else(|| {
            SkillSyncError::UnsupportedUpdateMethod(
                "Nie znaleziono Claude Code CLI. Ustaw SKILLSYNC_CLAUDE_CLI albo zainstaluj Claude Code i spróbuj ponownie."
                    .to_string(),
            )
        })?;
        let mut command = Command::new(&cli);
        if let Some(path) = Self::runtime_path(&cli) {
            command.env("PATH", path);
        }
        let output = command
            .args(["plugin", "marketplace", "update", &marketplace.name])
            .output()
            .map_err(|error| {
                SkillSyncError::UnsupportedUpdateMethod(format!(
                    "Nie można uruchomić Claude Code CLI ({}): {error}",
                    cli.display()
                ))
            })?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let detail = if stderr.is_empty() {
                String::from_utf8_lossy(&output.stdout).trim().to_string()
            } else {
                stderr
            };
            return Err(Self::classify_marketplace_update_error(
                &marketplace.name,
                &detail,
            ));
        }

        let refreshed = Self::marketplace_for_path(&marketplace.install_path).ok_or_else(|| {
            SkillSyncError::IntegrityCheckFailed(format!(
                "Claude Code usunął lub przeniósł marketplace {} po aktualizacji",
                marketplace.name
            ))
        })?;
        let target_location = if relative.as_os_str().is_empty() {
            refreshed.install_path.clone()
        } else {
            refreshed.install_path.join(&relative)
        };
        if ManagedManifest::validate_plugin(&target_location).is_err()
            && !target_location.join("marketplace.json").is_file()
            && !target_location
                .join(".claude-plugin/marketplace.json")
                .is_file()
        {
            return Err(SkillSyncError::IntegrityCheckFailed(format!(
                "Marketplace {} nie pozostawił poprawnego manifestu po aktualizacji",
                marketplace.name
            )));
        }
        Ok(vec![target_location])
    }

    fn classify_marketplace_update_error(marketplace_name: &str, detail: &str) -> SkillSyncError {
        if detail.contains("may belong to somebody else")
            || detail.contains("extraKnownMarketplaces")
        {
            SkillSyncError::UnsupportedUpdateMethod(format!(
                "Claude Code wstrzymał automatyczną aktualizację marketplace {marketplace_name}: historia GitHub została zmieniona (możliwa zmiana właściciela repozytorium). Dotychczasowa instalacja nadal działa; jeśli ufasz nowemu repozytorium, usuń i dodaj marketplace ponownie w Claude Code. Szczegóły CLI: {detail}"
            ))
        } else {
            SkillSyncError::FileSystem(format!(
                "Claude Code nie zaktualizował marketplace {marketplace_name}: {detail}"
            ))
        }
    }

    pub fn is_claude_cache_path(path: &Path) -> bool {
        Self::plugins_root_for(path).is_some_and(|root| path.starts_with(root.join("cache")))
    }

    pub fn is_claude_internal_storage_path(path: &Path) -> bool {
        Self::plugins_root_for(path).is_some_and(|root| {
            path.starts_with(root.join("synced"))
                || path.starts_with(root.join(".trash"))
                || path.starts_with(root.join("data"))
        })
    }

    pub fn is_claude_plugin_managed_path(path: &Path) -> bool {
        Self::plugins_root_for(path).is_some_and(|root| {
            path.starts_with(root.join("cache"))
                || path.starts_with(root.join("marketplaces"))
                || path.starts_with(root.join("synced"))
                || path.starts_with(root.join(".trash"))
                || path.starts_with(root.join("data"))
        })
    }

    pub fn update(path: &Path) -> Result<Vec<PathBuf>, SkillSyncError> {
        let installation = Self::installation_for_path(path).ok_or_else(|| {
            SkillSyncError::UnsupportedUpdateMethod(format!(
                "{} nie jest aktywną instalacją z rejestru Claude Code; odśwież skanowanie, aby pominąć nieużywany cache",
                path.display()
            ))
        })?;

        let cli = Self::resolve_cli().ok_or_else(|| {
            SkillSyncError::UnsupportedUpdateMethod(
                "Nie znaleziono Claude Code CLI. Ustaw SKILLSYNC_CLAUDE_CLI albo zainstaluj Claude Code (np. `~/.local/bin/claude`) i uruchom skanowanie ponownie."
                    .to_string(),
            )
        })?;
        let mut command = Command::new(&cli);
        if let Some(path) = Self::runtime_path(&cli) {
            command.env("PATH", path);
        }
        if matches!(installation.scope.as_str(), "project" | "local") {
            let project_path = installation
                .project_path
                .as_deref()
                .filter(|dir| dir.is_dir())
                .ok_or_else(|| {
                    SkillSyncError::UnsupportedUpdateMethod(format!(
                        "Instalacja {} (scope: {}) nie ma dostępnego katalogu projektu (`projectPath`) wymaganego przez Claude Code CLI",
                        installation.identifier, installation.scope
                    ))
                })?;
            command.current_dir(project_path);
        }
        let output = command
            .args([
                "plugin",
                "update",
                &installation.identifier,
                "--scope",
                &installation.scope,
                "--yes",
                "--json",
            ])
            .output()
            .map_err(|error| {
                SkillSyncError::UnsupportedUpdateMethod(format!(
                    "Nie można uruchomić Claude Code CLI ({}) : {error}. Ustaw SKILLSYNC_CLAUDE_CLI albo zainstaluj Claude Code i spróbuj ponownie.",
                    cli.display()
                ))
            })?;
        if !output.status.success() {
            let detail = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let detail = if detail.is_empty() {
                String::from_utf8_lossy(&output.stdout).trim().to_string()
            } else {
                detail
            };
            return Err(SkillSyncError::FileSystem(format!(
                "Claude Code nie zaktualizował pluginu {}: {detail}",
                installation.identifier
            )));
        }

        let locations = Self::active_locations(
            &installation.plugins_root,
            &installation.identifier,
            &installation.scope,
            installation.project_path.as_deref(),
        );
        if locations.is_empty()
            || locations
                .iter()
                .any(|location| ManagedManifest::validate_plugin(location).is_err())
        {
            return Err(SkillSyncError::IntegrityCheckFailed(format!(
                "Claude Code nie pozostawił poprawnego manifestu pluginu {} po aktualizacji",
                installation.identifier
            )));
        }
        Ok(locations)
    }

    pub(crate) fn resolve_cli() -> Option<PathBuf> {
        if let Some(configured) = std::env::var_os("SKILLSYNC_CLAUDE_CLI") {
            let configured = PathBuf::from(configured);
            if configured.is_file() {
                return Some(configured);
            }
        }

        let executable_names: &[&OsStr] = if cfg!(windows) {
            &[
                OsStr::new("claude.exe"),
                OsStr::new("claude.cmd"),
                OsStr::new("claude"),
            ]
        } else {
            &[OsStr::new("claude")]
        };
        let path = std::env::var_os("PATH").unwrap_or_default();
        for directory in std::env::split_paths(&path) {
            for name in executable_names {
                let candidate = directory.join(name);
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }

        let home = dirs::home_dir()?;
        let mut candidates = vec![
            home.join(".local/bin/claude"),
            home.join(".claude/local/claude"),
            home.join(".npm-global/bin/claude"),
            PathBuf::from("/opt/homebrew/bin/claude"),
            PathBuf::from("/usr/local/bin/claude"),
        ];
        if let Ok(entries) = fs::read_dir(home.join(".nvm/versions/node")) {
            let mut node_bins: Vec<PathBuf> = entries
                .flatten()
                .map(|entry| entry.path().join("bin"))
                .filter(|path| path.is_dir())
                .collect();
            node_bins.sort_by(|left, right| right.cmp(left));
            candidates.extend(node_bins.into_iter().map(|bin| bin.join("claude")));
        }
        candidates.into_iter().find(|candidate| candidate.is_file())
    }

    pub(crate) fn runtime_path(cli: &Path) -> Option<OsString> {
        let mut directories: Vec<PathBuf> =
            std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()).collect();
        if let Some(parent) = cli.parent() {
            if !directories.iter().any(|directory| directory == parent) {
                directories.insert(0, parent.to_path_buf());
            }
        }
        let home = dirs::home_dir()?;
        if let Ok(entries) = fs::read_dir(home.join(".nvm/versions/node")) {
            for bin in entries.flatten().map(|entry| entry.path().join("bin")) {
                if bin.is_dir() && !directories.iter().any(|directory| directory == &bin) {
                    directories.push(bin);
                }
            }
        }
        std::env::join_paths(directories).ok()
    }

    fn active_locations(
        plugins_root: &Path,
        identifier: &str,
        scope: &str,
        project_path: Option<&Path>,
    ) -> Vec<PathBuf> {
        let Some(registry) = Self::read_registry(plugins_root) else {
            return Vec::new();
        };
        let canonical_project = project_path.and_then(|p| fs::canonicalize(p).ok());
        registry
            .get("plugins")
            .and_then(serde_json::Value::as_object)
            .and_then(|plugins| plugins.get(identifier))
            .and_then(serde_json::Value::as_array)
            .into_iter()
            .flatten()
            .filter(|entry| entry.get("scope").and_then(serde_json::Value::as_str) == Some(scope))
            .filter(|entry| {
                let Some(ref expected) = canonical_project else {
                    return true;
                };
                entry
                    .get("projectPath")
                    .and_then(serde_json::Value::as_str)
                    .and_then(|p| fs::canonicalize(p).ok())
                    .as_ref()
                    == Some(expected)
            })
            .filter_map(|entry| entry.get("installPath").and_then(serde_json::Value::as_str))
            .map(PathBuf::from)
            .collect()
    }

    fn plugins_root_for(path: &Path) -> Option<PathBuf> {
        path.ancestors().find_map(|ancestor| {
            (ancestor.file_name()?.to_string_lossy() == "plugins"
                && ancestor.parent()?.file_name()?.to_string_lossy() == ".claude")
                .then(|| ancestor.to_path_buf())
        })
    }

    fn read_registry(plugins_root: &Path) -> Option<serde_json::Value> {
        fs::read_to_string(plugins_root.join("installed_plugins.json"))
            .ok()
            .and_then(|content| serde_json::from_str(&content).ok())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_only_the_active_claude_cache_installation() {
        let home = std::env::temp_dir().join(format!(
            "skillsync-claude-plugin-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let plugins = home.join(".claude/plugins");
        let active = plugins.join("cache/marketplace/demo/1.0.0");
        let stale = plugins.join("cache/marketplace/demo/2.0.0");
        fs::create_dir_all(&active).unwrap();
        fs::create_dir_all(&stale).unwrap();
        fs::write(
            plugins.join("installed_plugins.json"),
            serde_json::json!({
                "plugins": {
                    "demo@marketplace": [{
                        "scope": "user",
                        "installPath": active,
                    }]
                }
            })
            .to_string(),
        )
        .unwrap();

        assert!(ClaudePluginService::installation_for_path(&active).is_some());
        assert!(ClaudePluginService::installation_for_path(&stale).is_none());
        assert!(ClaudePluginService::is_claude_cache_path(&stale));
        let _ = fs::remove_dir_all(home);
    }

    #[test]
    fn recognizes_a_registered_marketplace_as_a_distinct_update_source() {
        let home = std::env::temp_dir().join(format!(
            "skillsync-claude-marketplace-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let plugins = home.join(".claude/plugins");
        let marketplace = plugins.join("marketplaces/n8n-mcp-skills");
        fs::create_dir_all(&marketplace).unwrap();
        fs::write(
            marketplace.join("plugin.json"),
            r#"{"name":"n8n-mcp-skills","version":"1.27.3"}"#,
        )
        .unwrap();
        fs::write(
            plugins.join("known_marketplaces.json"),
            serde_json::json!({
                "n8n-mcp-skills": {
                    "source": {"source": "github", "repo": "czlonkowski/n8n-skills"},
                    "installLocation": marketplace,
                }
            })
            .to_string(),
        )
        .unwrap();

        let installation = ClaudePluginService::marketplace_for_path(&marketplace)
            .expect("registered marketplace should be updateable");
        assert_eq!(installation.name, "n8n-mcp-skills");
        assert_eq!(
            installation.install_path,
            fs::canonicalize(marketplace).unwrap()
        );

        let _ = fs::remove_dir_all(home);
    }

    #[test]
    fn resolves_nested_marketplace_plugin_and_registry_version_fallback() {
        let home = std::env::temp_dir().join(format!(
            "skillsync-claude-nested-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let plugins = home.join(".claude/plugins");
        let marketplace_root = plugins.join("marketplaces/headroom-marketplace");
        let nested_plugin = marketplace_root.join("plugins/headroom-snip");
        let cache_install = plugins.join("cache/org/session-report/0.9.1");
        fs::create_dir_all(nested_plugin.join(".claude-plugin")).unwrap();
        fs::create_dir_all(cache_install.join(".claude-plugin")).unwrap();
        fs::write(
            nested_plugin.join(".claude-plugin/plugin.json"),
            r#"{"name":"headroom-snip","version":"0.46.0"}"#,
        )
        .unwrap();
        fs::write(
            cache_install.join(".claude-plugin/plugin.json"),
            r#"{"name":"session-report","description":"no version here"}"#,
        )
        .unwrap();
        fs::write(
            plugins.join("known_marketplaces.json"),
            serde_json::json!({
                "headroom-marketplace": {
                    "source": {"source": "github", "repo": "chopratejas/headroom"},
                    "installLocation": marketplace_root,
                }
            })
            .to_string(),
        )
        .unwrap();
        fs::write(
            plugins.join("installed_plugins.json"),
            serde_json::json!({
                "plugins": {
                    "session-report@org": [{
                        "scope": "local",
                        "projectPath": "/tmp/project",
                        "installPath": cache_install,
                        "version": "0.9.1",
                        "gitCommitSha": "172920731eedf414e9b22ae60017d9a5b6c9f81f"
                    }, {
                        "scope": "user",
                        "installPath": cache_install,
                        "version": "0.9.1",
                        "gitCommitSha": "172920731eedf414e9b22ae60017d9a5b6c9f81f"
                    }]
                }
            })
            .to_string(),
        )
        .unwrap();

        let nested = ClaudePluginService::marketplace_for_path(&nested_plugin).unwrap();
        assert_eq!(nested.name, "headroom-marketplace");
        assert_eq!(
            nested.install_path,
            fs::canonicalize(&marketplace_root).unwrap()
        );

        let inst = ClaudePluginService::installation_for_path(&cache_install).unwrap();
        assert_eq!(inst.scope, "user");
        assert_eq!(
            inst.git_commit_sha.as_deref(),
            Some("172920731eedf414e9b22ae60017d9a5b6c9f81f")
        );
        assert_eq!(
            ClaudePluginService::plugin_version(&cache_install).as_deref(),
            Some("0.9.1")
        );

        let _ = fs::remove_dir_all(home);
    }

    #[test]
    fn recognizes_claude_internal_synced_trash_and_data_paths() {
        let home = std::env::temp_dir().join(format!(
            "skillsync-claude-synced-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let plugins = home.join(".claude/plugins");
        let synced = plugins.join("synced/bucket-1/searchfit-seo~g2");
        let trash = plugins.join(".trash/old-plugin");
        let data = plugins.join("data/plugin-state");
        let standalone = plugins.join("impeccable");

        assert!(ClaudePluginService::is_claude_internal_storage_path(
            &synced
        ));
        assert!(ClaudePluginService::is_claude_internal_storage_path(&trash));
        assert!(ClaudePluginService::is_claude_internal_storage_path(&data));
        assert!(!ClaudePluginService::is_claude_internal_storage_path(
            &standalone
        ));
        assert!(ClaudePluginService::is_claude_plugin_managed_path(&synced));
    }

    #[test]
    fn classifies_marketplace_ownership_refusal_as_unsupported_method() {
        let err = ClaudePluginService::classify_marketplace_update_error(
            "claude-superskills",
            "Not updated: this GitHub address may belong to somebody else now.",
        );
        assert!(matches!(err, SkillSyncError::UnsupportedUpdateMethod(_)));
        assert!(err
            .to_string()
            .contains("historia GitHub została zmieniona"));

        let fs_err =
            ClaudePluginService::classify_marketplace_update_error("demo", "network timeout");
        assert!(matches!(fs_err, SkillSyncError::FileSystem(_)));
    }
}
