use skillsync_lib::services::backup::BackupService;
use std::fs;

#[test]
fn disaster_recovery_exact_byte_restoration_and_rogue_file_cleanup() {
    let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");
    let skill_dir = temp_dir.path().join("my_managed_skill");
    fs::create_dir_all(skill_dir.join("subdir")).expect("Failed to create nested directories");

    // Write original state
    let original_file1 = skill_dir.join("SKILL.md");
    let original_file2 = skill_dir.join("subdir").join("logic.py");
    fs::write(&original_file1, "# Original Skill Content v1.0.0").unwrap();
    fs::write(&original_file2, "print('Hello v1.0.0')").unwrap();

    // 1. Create safety snapshot
    let snapshot = BackupService::create_snapshot(&skill_dir, "test-disaster-skill", "1.0.0")
        .expect("Snapshot creation must succeed");

    assert!(snapshot.backup_file_path.exists());

    // 2. Simulate disaster: Overwrite original file, delete one file, add rogue file
    fs::write(&original_file1, "# Corrupted or incomplete new content").unwrap();
    fs::remove_file(&original_file2).unwrap();
    let rogue_file = skill_dir.join("rogue_injected_script.sh");
    fs::write(&rogue_file, "echo 'malicious or dangling unversioned file'").unwrap();

    assert_eq!(
        fs::read_to_string(&original_file1).unwrap(),
        "# Corrupted or incomplete new content"
    );
    assert!(!original_file2.exists());
    assert!(rogue_file.exists());

    // 3. Disaster Recovery: Perform rollback
    BackupService::restore_snapshot(&skill_dir, &snapshot.backup_file_path)
        .expect("Restore must succeed completely");

    // 4. Verification: original files restored byte-for-byte, rogue file eradicated!
    assert_eq!(
        fs::read_to_string(&original_file1).unwrap(),
        "# Original Skill Content v1.0.0",
        "Original file 1 must be byte-for-byte restored!"
    );
    assert_eq!(
        fs::read_to_string(&original_file2).unwrap(),
        "print('Hello v1.0.0')",
        "Deleted file must be completely recreated!"
    );
    assert!(
        !rogue_file.exists(),
        "Rogue or newly added files must be purged during exact rollback!"
    );

    // Cleanup snapshot archive and sidecar metadata
    let meta_file = format!("{}.meta.json", snapshot.backup_file_path.display());
    let _ = fs::remove_file(&snapshot.backup_file_path);
    let _ = fs::remove_file(meta_file);
}

#[test]
fn disaster_recovery_gracefully_handles_corrupted_or_truncated_archives() {
    let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");
    let skill_dir = temp_dir.path().join("skill_target");
    fs::create_dir_all(&skill_dir).unwrap();
    fs::write(skill_dir.join("test.txt"), "hello").unwrap();

    let corrupt_snapshot = temp_dir.path().join("corrupted.tar.gz");
    // Write 256 bytes of garbage data that is not a valid gzip
    fs::write(
        &corrupt_snapshot,
        vec![0x1f, 0x8b, 0x00, 0xff, 0xde, 0xad, 0xbe, 0xef],
    )
    .unwrap();

    let result = BackupService::restore_snapshot(&skill_dir, &corrupt_snapshot);
    assert!(
        result.is_err(),
        "Restoring from a corrupted archive must return an Err without panicking!"
    );
}
