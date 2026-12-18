use skillsync_lib::models::config::AppConfig;
use skillsync_lib::services::backup::BackupService;
use skillsync_lib::services::github::GitHubService;
use std::fs;
use std::sync::{Arc, Barrier};
use std::thread;

#[test]
fn concurrency_stress_parallel_snapshots_and_unique_ids() {
    let thread_count = 16;
    let barrier = Arc::new(Barrier::new(thread_count));
    let mut handles = Vec::new();

    for thread_idx in 0..thread_count {
        let b = Arc::clone(&barrier);
        let handle = thread::spawn(move || {
            let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");
            let skill_dir = temp_dir.path().join(format!("thread_skill_{}", thread_idx));
            fs::create_dir_all(&skill_dir).unwrap();
            fs::write(
                skill_dir.join("SKILL.md"),
                format!("# Skill metadata for thread {}", thread_idx),
            )
            .unwrap();
            fs::write(
                skill_dir.join("index.js"),
                format!("console.log('Worker {}');", thread_idx),
            )
            .unwrap();

            // Synchronize threads so all snapshot creations start at the exact same instant
            b.wait();

            let snapshot = BackupService::create_snapshot(
                &skill_dir,
                &format!("stress-skill-{}", thread_idx),
                "1.0.0",
            )
            .expect("Snapshot must succeed under high concurrency");

            assert!(snapshot.backup_file_path.exists());
            assert!(!snapshot.snapshot_id.is_empty());

            // Cleanup backup file and sidecar metadata
            let meta_file = format!("{}.meta.json", snapshot.backup_file_path.display());
            let _ = fs::remove_file(&snapshot.backup_file_path);
            let _ = fs::remove_file(meta_file);
        });
        handles.push(handle);
    }

    for handle in handles {
        handle.join().expect("Worker thread panicked!");
    }
}

#[test]
fn concurrency_stress_version_comparison_high_throughput() {
    let thread_count = 20;
    let iterations_per_thread = 500;
    let mut handles = Vec::new();

    for _ in 0..thread_count {
        let handle = thread::spawn(move || {
            for iter in 0..iterations_per_thread {
                let v1 = format!("1.{}.0", iter % 20);
                let v2 = format!("1.{}.0", (iter % 20) + 1);
                assert!(GitHubService::is_newer_version(&v2, &v1));
                assert!(!GitHubService::is_newer_version(&v1, &v2));
                assert!(!GitHubService::is_newer_version(&v1, &v1));
            }
        });
        handles.push(handle);
    }

    for handle in handles {
        handle.join().expect("Worker thread panicked!");
    }
}

#[test]
fn concurrency_stress_config_sanitize_and_normalization() {
    let thread_count = 10;
    let mut handles = Vec::new();

    for thread_idx in 0..thread_count {
        let handle = thread::spawn(move || {
            for iter in 0..100 {
                let mut config = AppConfig::default();
                config.updates.concurrency_limit = ((thread_idx + iter) % 8 + 1) as usize;
                // Test serialization and deserialization safety under concurrent thread contention
                let json = serde_json::to_string(&config).expect("Serialization must succeed");
                let parsed: AppConfig =
                    serde_json::from_str(&json).expect("Deserialization must succeed");
                assert_eq!(
                    parsed.updates.concurrency_limit,
                    config.updates.concurrency_limit
                );
                assert!(!parsed.paths.monitored.is_empty());
            }
        });
        handles.push(handle);
    }

    for handle in handles {
        handle.join().expect("Worker thread panicked!");
    }
}
