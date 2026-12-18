use super::*;

#[test]
fn reads_marketplace_pin_not_a_repository_tag() {
    let root = std::env::temp_dir().join(format!(
        "skillsync-pins-{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap()
    ));
    fs::create_dir_all(root.join("marketplace/.claude-plugin")).unwrap();
    fs::write(
        root.join("known_marketplaces.json"),
        serde_json::json!({"official":{"installLocation":root.join("marketplace")}}).to_string(),
    )
    .unwrap();
    let pin = "172920731eedf414e9b22ae60017d9a5b6c9f81f";
    let manifest = serde_json::json!({"plugins":[{"name":"figma","source":{"source":"url","url":"https://github.com/figma/mcp-server-guide.git","sha":pin}}]});
    let path = root.join("marketplace/.claude-plugin/marketplace.json");
    fs::write(&path, manifest.to_string()).unwrap();
    assert_eq!(
        pinned_source(&root, "figma@official"),
        Some((
            "https://github.com/figma/mcp-server-guide".into(),
            pin.into()
        ))
    );
    assert!(pinned_source(&root, "other@official").is_none());
    assert!(pinned_source(&root, "figma@unknown").is_none());
    let mut invalid = manifest.clone();
    invalid["plugins"][0]["source"]["sha"] = "main".into();
    fs::write(&path, invalid.to_string()).unwrap();
    assert!(pinned_source(&root, "figma@official").is_none());
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn refreshes_pinned_cache_plugin_using_registry_commit_sha_without_git_repo() {
    let root = std::env::temp_dir().join(format!(
        "skillsync-pin-sha-{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap()
    ));
    let plugins = root.join(".claude/plugins");
    let install_path = plugins.join("cache/official/figma/2.2.211");
    let marketplace = plugins.join("marketplaces/official");
    fs::create_dir_all(install_path.join(".claude-plugin")).unwrap();
    fs::create_dir_all(marketplace.join(".claude-plugin")).unwrap();
    let pin = "172920731eedf414e9b22ae60017d9a5b6c9f81f";
    fs::write(
        plugins.join("known_marketplaces.json"),
        serde_json::json!({"official":{"installLocation": marketplace}}).to_string(),
    )
    .unwrap();
    fs::write(
        marketplace.join(".claude-plugin/marketplace.json"),
        serde_json::json!({"plugins":[{"name":"figma","source":{"source":"url","url":"https://github.com/figma/mcp-server-guide.git","sha":pin}}]}).to_string(),
    )
    .unwrap();
    fs::write(
        plugins.join("installed_plugins.json"),
        serde_json::json!({"plugins":{"figma@official":[{"scope":"user","installPath":install_path,"version":"2.2.211","gitCommitSha":pin}]}}).to_string(),
    )
    .unwrap();

    let skill = SkillMetadata {
        id: "plugin-figma".into(),
        name: "figma".into(),
        display_name: None,
        description: String::new(),
        item_type: ManagedItemType::Plugin,
        current_version: "2.2.211".into(),
        latest_version: None,
        author: "Figma".into(),
        path: install_path.clone(),
        is_git_repo: false,
        remote_url: None,
        branch_or_tag: None,
        detected_branch: None,
        branch_override: None,
        agent_scope: crate::models::skill::AgentScope::Claude,
        status: SkillStatus::Checking,
        update_available: false,
        changelog: None,
        dependencies: vec![],
        permissions: vec![],
        last_checked: chrono::Utc::now(),
        compatibility: None,
        update_compatibility: None,
        installed_locations: vec![install_path],
    };

    let refreshed = refresh(skill)
        .await
        .expect("should resolve via gitCommitSha");
    assert!(!refreshed.update_available);
    assert!(matches!(refreshed.status, SkillStatus::UpToDate));
    assert_eq!(refreshed.latest_version.as_deref(), Some("2.2.211"));

    fs::remove_dir_all(root).unwrap();
}
