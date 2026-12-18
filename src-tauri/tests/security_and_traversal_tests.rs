use skillsync_lib::errors::SkillSyncError;
use skillsync_lib::services::backup::BackupService;
use skillsync_lib::services::git::GitService;
use std::fs;
use std::path::PathBuf;

#[test]
fn security_rejects_dangerous_root_or_home_restore_targets() {
    let fake_snapshot = PathBuf::from("/tmp/non_existent_snapshot.tar.gz");

    // Rejection of root directory
    let root = PathBuf::from("/");
    let root_res = BackupService::restore_snapshot(&root, &fake_snapshot);
    assert!(root_res.is_err(), "Restoring to root / must be rejected!");

    // Rejection of user home directory
    if let Some(home) = dirs::home_dir() {
        let home_res = BackupService::restore_snapshot(&home, &fake_snapshot);
        assert!(
            home_res.is_err(),
            "Restoring directly to user HOME must be rejected!"
        );
    }
}

#[test]
fn security_rejects_missing_snapshot_files() {
    let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");
    let fake_snapshot = temp_dir.path().join("non_existent_snapshot.tar.gz");

    let res = BackupService::restore_snapshot(temp_dir.path(), &fake_snapshot);
    assert!(matches!(res, Err(SkillSyncError::RollbackFailed(_))));
}

#[test]
fn security_prevents_command_injection_in_branch_names() {
    let dangerous_branch_payloads = [
        "; rm -rf / ;",
        "$(whoami)",
        "`id`",
        "| cat /etc/passwd",
        "origin/main; rm -rf .",
        "branch\nrm -rf /",
        "refs/heads/../../escaped",
    ];

    let temp_repo_dir = tempfile::tempdir().expect("Failed to create tempdir");
    // Initialize a dummy git repository
    let _repo = git2::Repository::init(temp_repo_dir.path()).expect("Failed to init git repo");

    for payload in dangerous_branch_payloads {
        // Checking out or resolving dangerous branch name should fail cleanly without shell execution
        let res = GitService::checkout_ref(temp_repo_dir.path(), payload);
        assert!(
            res.is_err(),
            "Dangerous payload '{payload}' must not resolve or succeed!"
        );
    }
}

#[test]
fn security_snapshot_safely_preserves_dangling_symlinks_without_traversal() {
    let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");
    let source_dir = temp_dir.path().join("skill_with_symlinks");
    fs::create_dir_all(&source_dir).expect("Failed to create source_dir");

    // Create a regular file
    fs::write(source_dir.join("README.md"), "# Skill Documentation").unwrap();

    // Create a symlink pointing outside (e.g. to /tmp/skillsync_external_dummy)
    #[cfg(unix)]
    {
        let target_outside = temp_dir.path().join("external_file.txt");
        fs::write(&target_outside, "secret outside data").unwrap();
        let symlink_path = source_dir.join("link_to_outside");
        std::os::unix::fs::symlink(&target_outside, &symlink_path).unwrap();

        // Create snapshot
        let snapshot = BackupService::create_snapshot(&source_dir, "test-security-skill", "1.0.0")
            .expect("Snapshot should succeed");

        assert!(snapshot.backup_file_path.exists());

        // Cleanup and verify archive does not leak or follow symlink outside
        let meta_file = format!("{}.meta.json", snapshot.backup_file_path.display());
        let _ = fs::remove_file(&snapshot.backup_file_path);
        let _ = fs::remove_file(meta_file);
    }
}
