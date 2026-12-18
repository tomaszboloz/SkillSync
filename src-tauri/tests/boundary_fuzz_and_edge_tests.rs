use skillsync_lib::services::github::GitHubService;
use skillsync_lib::services::manifest::{SkillManifest, SkillManifestKind};
use std::fs;

#[test]
fn boundary_version_comparison_edges_and_semver_limits() {
    // Normal upgrades (latest > current)
    assert!(GitHubService::is_newer_version("1.0.1", "1.0.0"));
    assert!(GitHubService::is_newer_version("2.0.0", "1.0.0"));
    assert!(GitHubService::is_newer_version("0.37.1", "0.33.2"));

    // Equal versions must NOT be newer
    assert!(!GitHubService::is_newer_version("1.0.0", "1.0.0"));
    assert!(!GitHubService::is_newer_version("2.3.1", "v2.3.1"));
    assert!(!GitHubService::is_newer_version("v2.3.1", "2.3.1"));

    // Downgrades must NOT be newer (latest < current)
    assert!(!GitHubService::is_newer_version("1.9.9", "2.0.0"));
    assert!(!GitHubService::is_newer_version("0.33.2", "0.37.1"));

    // Boundary edge cases: Large integers in SemVer
    assert!(GitHubService::is_newer_version("1.0.999999", "1.0.0"));
    assert!(GitHubService::is_newer_version("100000.0.0", "99999.0.0"));

    // Invalid or corrupted version strings must never trigger false positive updates
    assert!(!GitHubService::is_newer_version("1.0.0", "invalid"));
    assert!(!GitHubService::is_newer_version("not-a-version", "1.0.0"));
    assert!(!GitHubService::is_newer_version("", ""));
    assert!(!GitHubService::is_newer_version("undefined", "null"));
}

#[test]
fn boundary_corrupted_and_empty_manifest_rejection() {
    let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");

    // Case 1: Empty directory without manifests
    let empty_dir = temp_dir.path().join("empty_dir");
    fs::create_dir_all(&empty_dir).unwrap();
    assert!(SkillManifest::validate(&empty_dir).is_err());

    // Case 2: Binary garbage in skill.json
    let binary_dir = temp_dir.path().join("binary_dir");
    fs::create_dir_all(&binary_dir).unwrap();
    fs::write(
        binary_dir.join("skill.json"),
        vec![0x00, 0xFF, 0xFE, 0x12, 0x34],
    )
    .unwrap();
    assert!(SkillManifest::validate(&binary_dir).is_err());

    // Case 3: Truncated skill.json
    let truncated_dir = temp_dir.path().join("truncated_dir");
    fs::create_dir_all(&truncated_dir).unwrap();
    fs::write(truncated_dir.join("skill.json"), "{\"name\": \"unclosed\"").unwrap();
    assert!(SkillManifest::validate(&truncated_dir).is_err());

    // Case 4: Valid SKILL.md
    let valid_md_dir = temp_dir.path().join("valid_md_dir");
    fs::create_dir_all(&valid_md_dir).unwrap();
    fs::write(valid_md_dir.join("SKILL.md"), "# Valid Skill").unwrap();
    assert_eq!(
        SkillManifest::validate(&valid_md_dir),
        Ok(SkillManifestKind::Markdown)
    );

    // Case 5: Valid skill.json
    let valid_json_dir = temp_dir.path().join("valid_json_dir");
    fs::create_dir_all(&valid_json_dir).unwrap();
    fs::write(
        valid_json_dir.join("skill.json"),
        "{\"name\": \"valid\", \"version\": \"1.0.0\"}",
    )
    .unwrap();
    assert_eq!(
        SkillManifest::validate(&valid_json_dir),
        Ok(SkillManifestKind::Json)
    );
}
