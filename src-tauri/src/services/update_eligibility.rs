//! A repository release is not necessarily a release or safe update target for the installed item.
use super::github::GitHubService;
use super::orchestrator::UpdateOrchestrator;
use crate::models::skill::{ManagedItemType, SkillMetadata, SkillStatus};

pub(crate) async fn verify(mut skill: SkillMetadata) -> SkillMetadata {
    if !skill.update_available {
        return skill;
    }
    if skill.item_type != ManagedItemType::Skill {
        if !UpdateOrchestrator::supports_automatic_update(&skill) {
            mark_monitor_only(&mut skill);
        }
        return skill;
    }
    if skill.is_git_repo {
        return skill;
    }
    let Some(remote) = skill.remote_url.as_deref() else {
        return skill;
    };
    let Some(version) = skill.latest_version.as_deref() else {
        return skill;
    };
    if GitHubService::fetch_raw_skill_md(remote, version, &skill.name)
        .await
        .is_none()
    {
        reject(&mut skill);
    }
    skill
}

fn mark_monitor_only(skill: &mut SkillMetadata) {
    let latest = skill.latest_version.as_deref().unwrap_or("nowa");
    skill.update_available = false;
    skill.status = SkillStatus::UpToDate;
    skill.update_compatibility = Some(format!(
        "Monitorowany tylko do odczytu: upstream oferuje {}, ale zasób nie jest repozytorium Git ani nie posiada bezpiecznego adaptera aktualizacji. Zaktualizuj go przez menedżera właściciela.",
        latest
    ));
}

fn reject(skill: &mut SkillMetadata) {
    let reason = format!(
        "Nie potwierdzono manifestu skilla {} w {} dla wersji {}. Wydanie repozytorium nie potwierdza aktualizacji tego skilla. Sprawdź źródło, tag i połączenie; SkillSync nie zmieni lokalnej wersji bez właściwego manifestu.",
        skill.name, skill.remote_url.as_deref().unwrap_or_default(),
        skill.latest_version.as_deref().unwrap_or_default()
    );
    skill.update_available = false;
    skill.update_compatibility = Some(reason.clone());
    skill.status = SkillStatus::Error(reason);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::skill::AgentScope;
    use std::fs;
    use std::path::PathBuf;

    fn plugin_fixture(path: PathBuf) -> SkillMetadata {
        SkillMetadata {
            item_type: ManagedItemType::Plugin,
            id: "plugin-demo".to_string(),
            name: "demo".to_string(),
            display_name: None,
            description: "Demo".to_string(),
            current_version: "1.0.0".to_string(),
            latest_version: Some("1.2.0".to_string()),
            author: "Tester".to_string(),
            path: path.clone(),
            is_git_repo: false,
            remote_url: Some("https://github.com/example/demo".to_string()),
            branch_or_tag: None,
            detected_branch: None,
            branch_override: None,
            agent_scope: AgentScope::Claude,
            status: SkillStatus::UpdateAvailable,
            update_available: true,
            changelog: None,
            dependencies: vec![],
            permissions: vec![],
            last_checked: chrono::Utc::now(),
            compatibility: None,
            update_compatibility: None,
            installed_locations: vec![path],
        }
    }

    #[tokio::test]
    async fn non_git_plugin_without_adapter_is_monitored_without_update_available() {
        let dir = std::env::temp_dir().join(format!(
            "skillsync-monitor-only-plugin-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        fs::create_dir_all(dir.join(".claude-plugin")).unwrap();
        fs::write(
            dir.join(".claude-plugin/plugin.json"),
            r#"{"name":"demo","version":"1.0.0"}"#,
        )
        .unwrap();

        let checked = verify(plugin_fixture(dir.clone())).await;
        assert!(!checked.update_available);
        assert_eq!(checked.status, SkillStatus::UpToDate);
        assert_eq!(checked.latest_version.as_deref(), Some("1.2.0"));
        assert!(checked
            .update_compatibility
            .as_deref()
            .is_some_and(|msg| msg.contains("Monitorowany tylko do odczytu")));

        let _ = fs::remove_dir_all(dir);
    }

    #[tokio::test]
    async fn git_plugin_remains_updatable_when_supported() {
        let dir = std::env::temp_dir().join(format!(
            "skillsync-git-plugin-elig-{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        fs::create_dir_all(dir.join(".claude-plugin")).unwrap();
        git2::Repository::init(&dir).unwrap();
        fs::write(
            dir.join(".claude-plugin/plugin.json"),
            r#"{"name":"demo","version":"1.0.0"}"#,
        )
        .unwrap();

        let mut skill = plugin_fixture(dir.clone());
        skill.is_git_repo = true;
        let checked = verify(skill).await;
        assert!(checked.update_available);
        assert_eq!(checked.status, SkillStatus::UpdateAvailable);

        let _ = fs::remove_dir_all(dir);
    }
}
