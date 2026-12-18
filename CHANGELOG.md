# Changelog

All notable changes follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.4.9] - 2026-12-18

### Fixed

- Classified Claude Code CLI marketplace ownership/history-rewrite refusals
  (`"may belong to somebody else now"`) as `UnsupportedUpdateMethod` instead of
  misleading `FileSystem` errors, clearly explaining that the installed version
  still works and manual re-registration in Claude Code is required if trusted.
- Cleared `updateAvailable` when an update fails with a blocked or unsupported
  update method (`isBlockedUpdateMethodError`) in `useSkillStore`, keeping the
  error badge on the owning resource while stopping repeated **Update All** retries.

## [1.4.8] - 2026-12-18

### Fixed

- Excluded Claude Code / Claude.ai internal storage directories (`~/.claude/plugins/synced`,
  `~/.claude/plugins/.trash`, `~/.claude/plugins/data`) from plugin and skill discovery
  so cloud-synced buckets (such as `searchfit-seo~g2`) never trigger failed updates.
- Extracted `UpdateOrchestrator::supports_automatic_update` and gated upstream release
  eligibility for non-Git `Plugin` and `Mcp` items without an explicit owner adapter:
  monitor-only plugins (e.g., `impeccable`, `no-ai-slop`, IDE-managed plugins) retain
  upstream version and compatibility details for read-only inspection without setting
  `updateAvailable = true` or breaking **Update All**.
- Isolated non-Git MCP cache keys by path in `ScanQueue`.

## [1.4.7] - 2026-12-18

### Security

- Upgraded Rust dependencies (`tauri` 2.13.1, `tauri-plugin-updater` 2.14.1,
  `zip` 9.10.0, `rustls` 0.23.49, `rustls-webpki` 0.103.17, `serde_json` 1.0.157,
  `cookie` 0.18.4, `libz-sys` 1.1.33, `quinn-proto` 0.11.19, `quinn-udp` 0.5.16,
  `url` 2.5.9, `webpki-roots` 1.0.12) to resolve all 23 `cargo audit` advisories.
- Updated npm dependencies (`vite` 8.4.4, `vitest` 5.1.2, `@tauri-apps/*` 2.13+/2.14.1,
  `eslint` 10.17.0, `lucide-react` 1.94.0, `@radix-ui/*`) with zero `npm audit`
  vulnerabilities.

### Fixed

- Safe Git checkouts now restore `WT_DELETED` index entries, set
  `CheckoutBuilder::recreate_missing(true)`, preserve untracked checkout
  collisions unconditionally, use `--force` when fetching tags, and store
  `.skillsync-conflicts-*` backups inside `~/.skillsync/conflicts/` instead of
  polluting monitored marketplace parent directories.
- Nested Claude marketplace plugins (e.g. `headroom-snip` inside
  `headroom-marketplace`) now resolve through `ClaudePluginService::marketplace_for_path`
  and update cleanly via `claude plugin marketplace update`, respecting
  `project`/`local` `projectPath`, preferring `user` scope, falling back to
  `gitCommitSha` and registry `version` when `.git` or manifest `version` is absent.
- `UpdateOrchestrator` now verifies `resolved_locations` after owner-adapter
  cache moves, reports `update_compatibility` accurately for non-MCP items,
  prefers checked-out Git tags when resolving plugin versions (`spec-kit`, `OpenSpec`),
  and routes `checkout_custom_version` through atomic repository transactions.
- Discovery filters legacy `Skill` paths under `~/.claude/plugins/cache` and
  `~/.claude/plugins/marketplaces`, skips uninstalled official catalog plugins
  and duplicate marketplace sub-plugins with active caches, separates update
  channels in `discovery_key`, and ranks `skills/<repo-name>` ahead of `skill-data/`.
- Fixed TypeScript strict errors in `App.test.tsx`, `.meta.json` sidecar
  cleanup in Rust integration tests, and Prettier formatting across frontend tests.

## [1.4.6] - 2026-10-07

### Fixed

- Resource-specific failures no longer appear in unrelated detail modals.
  Errors survive on their owning resource and clear after successful retries
  or fresh checks. Rust's structured error status is displayed correctly.
- Non-Git skills must have a matching manifest at the proposed release before
  SkillSync offers that release as an installable update. A library release
  alone cannot qualify as an update to a separately authored skill.
- Claude plugins with a GitHub URL and pinned SHA in their registered
  marketplace use that owner-managed source, not unrelated repository tags.
  A Figma installation matching the marketplace pin is not offered figquery.
- Cache keys isolate raw manifest identities and plugin installation channels.

### Limitations

- FastMCP's separately authored skill has no matching manifest in the assigned
  PrefectHQ/fastmcp v4.0.11 source. It is diagnosed, not silently version-bumped
  or replaced with the Python library or a different skill.
- Pinned plugin checks use the registered local marketplace catalog. Refresh
  that catalog with Claude Code's official marketplace command when needed.
  Unpinned and git-subdirectory plugin sources are not covered by this resolver.

## [1.4.5] - 2026-10-07

### Security

- Updated source-map-js to 1.2.2 to address GHSA-68fv-2mgg-jv7q
  (event-loop denial of service in indexed source maps).

### Fixed

- Separate canonical skill names from source-qualified display labels. Updating
  `seo-audit (claude-seo)` now requests `skills/seo-audit/SKILL.md` instead of a
  nonexistent decorated directory. Package adapters also retain canonical names.
- Resolve tagged manifests only from the requested version (with or without
  the `v` prefix); never silently replace a tagged release with `main` or `master`.
- Reject unrelated root manifests, incomplete downloads and oversized responses.
  Manifest downloads have a 25-second total deadline.
- Reuse one verified upstream manifest across the locations in one transaction.
- Preserve the explicitly selected GitHub source in `skillsync-source` metadata
  so a subsequent scan does not lose or infer a different repository.

### Tests

- Regression coverage for display-name isolation, idempotent labels, source
  preservation, exact refs and wrong-manifest rejection.
- Explicit network tests for claude-seo v2.4.2, a two-location update followed
  by rescan, and rejecting FastMCP package releases without a matching skill.

### Known limitations

- A Python package release is not an update to a separately authored skill.
  The configured PrefectHQ/fastmcp v4.0.11 does not contain a `fastmcp` skill
  manifest; no version number is fabricated to imply an installation.
- Figma's `v2.2.124-figquery.1` tag declares plugin version `2.2.124`.
  Owner-managed Claude plugins are still updated by their official adapter;
  this patch does not promise that the marketplace distributes that Git tag.

## [1.4.4] - 2026-09-28

### Fixed

- A skill installed in Codex, Claude Code, Gemini, Cursor or another monitored
  agent directory is now represented by one logical card.
- All canonical installations are retained on that card and updated as one
  transaction; source-less mirrored copies attach only when exactly one
  matching upstream exists.
- Distinct configured symlink aliases remain visible as separate paths while
  the transaction still mutates one canonical physical checkout.
- Same-named skills from different upstream repositories remain isolated and
  receive an explicit repository suffix in the UI.
- Same-named raw GitHub manifests without a local Git checkout receive the
  same source suffix, and discovery order is deterministic across scans.
- CI now rejects Rust functions over 150 lines, preventing the update engine
  from regressing into a monolithic operation.
- Added regression coverage for cross-agent copies and ambiguous upstreams.

## [1.4.3] - 2026-09-28

### Fixed

- Identical local manifests without a resolvable upstream URL are now grouped
  into one logical resource across Claude, Codex, Cursor, Gemini and Agents
  paths. Their physical locations remain visible and update-safe.
- Different manifest contents, item types, or repositories remain independent;
  deduplication cannot merge unrelated packages merely because their names
  match.

### Verification

- The verified local account is now **534 logical resources** instead of 679:
  477 Skills, 57 Plugins and 0 MCP, backed by 734 physical installations.

## [1.4.2] - 2026-09-28

### Fixed

- Exclude inactive and active Codex cache snapshots from the generic Skill
  detector. Codex-owned plugins are represented once by the authoritative
  plugin registry and cannot be routed to a Git update accidentally.
- Read the Codex plugin registry once per relevant scan, avoiding repeated CLI
  calls and mixed registry states.
- Migrate persisted monitored paths by removing obsolete
  `~/.codex/plugins/cache/**` Skill entries and canonical-path duplicates.

### Verification

- Resource accounting reports logical resources separately from physical
  installations, so shared locations do not inflate the total.

## [1.4.1] - 2026-09-28

### Added

- Add an owner-safe Codex plugin adapter: active marketplace plugins are
  refreshed only through `codex plugin marketplace upgrade` and `codex plugin
  add`, then checked for a valid manifest.

### Fixed

- Ignore immutable, historical Codex cache directories such as
  `~/.codex/plugins/cache/openai-curated/*`; they are not Git repositories and
  cannot be updated safely by SkillSync.
- Ignore uninstalled entries in the Codex marketplace catalog while retaining
  active entries from the authoritative Codex registry.
- Deduplicate local resources by canonical path and keep same-named resources
  from different sources independent.

### Security

- Codex plugin updates no longer copy cache files or execute package-provided
  scripts; the owning CLI remains the only update authority.

## [1.4.0] - 2026-09-28

### Added

- Discover skills nested in Claude marketplace repositories, including the
  `.claude/skills` layout used by Lex-Machina.
- Update registered Claude Code marketplaces through the official
  `claude plugin marketplace update` adapter, with registry and manifest
  verification.
- Add a 70-item, evidence-backed quality GAP register in
  `docs/GAP_REGISTER.md`.

### Fixed

- Keep same-named skills and plugins from different GitHub repositories as
  independent resources instead of merging their locations into one unsafe
  transaction. This prevents `seo-audit` installations from rolling back due
  to unrelated release lines.
- Resolve one release tag per upstream remote before a multi-location update,
  normalize `v` prefixes during final integrity checks, and roll back on any
  upstream manifest fetch or write failure.
- Preserve unique snapshot IDs at nanosecond precision and harden external URL
  opening on Windows and other platforms.

### Security

- Marketplace and plugin updates are delegated only to the Claude Code CLI
  after registry ownership is proven; arbitrary scripts and non-registered
  directories remain unsupported.


## [1.3.1] - 2026-09-23

### Fixed

- Make location removal independent: a stale, damaged or inaccessible installation no longer blocks removal of other selected copies. Report partial success with the affected paths, and keep errors visible in the skill details dialog.
- Classify update tracking by the presence of a usable remote source, not by whether the local checkout currently has a branch. Detached HEADs and tag-based installations with a remote are no longer incorrectly listed as untracked.
- Stop managed-item discovery below valid MCP and plugin manifests so bundled examples cannot become extra cards.

### Improved

- Reuse identical upstream checks during one scan when several skills point to the same source, version and ref, reducing repeated Git/GitHub requests.

## [1.3.0] - 2026-09-21

### Added

- Add a **Remove** action for each declared installation location and a **Remove everywhere** action for the resource as a whole. The application confirms the action, validates every selected path, creates a recovery snapshot for real directories and never follows a directory symlink while removing it.

### Fixed

- Refresh the **Bez gałęzi** counter and filter immediately after a manual branch is saved. Detached HEAD hashes and Git tags are no longer incorrectly treated as tracking branches.
- Stop discovery below a directory that is already a valid skill manifest. Examples, templates and nested `skills/` folders can no longer produce surplus skill cards; a manifest-free collection still exposes each of its independent child skills.
- Report each physical installation once instead of adding an extra canonical-path entry for every symlinked location.

## [1.2.9] - 2026-09-20

### Fixed

- Resolve the Git checkout conflict created when a previous SkillSync update generated a local `SKILL.md` adapter for a portable package and a later upstream ref introduces its own tracked `SKILL.md`.
- Remove only an untracked adapter that contains both the SkillSync provenance marker and its fixed adapter text, and only after the atomic backup has completed. User-authored and upstream-tracked manifests are never removed.

## [1.2.8] - 2026-09-20

### Added

- Add a separate **GitHub repository to track** setting for skills that are portable directories or symlinks and therefore have no local Git remote. It accepts canonical HTTPS and SSH GitHub repository roots and safely persists the choice per resource.

### Fixed

- Refresh the open detail view after saving a tracking repository or branch. The **Check GitHub** action is now visible immediately and a verification runs automatically.
- Never send a local non-Git skill through Git branch commands when it has a manual branch. It now uses its configured GitHub repository for safe release/tag verification instead of failing with a local Git error.
- Reject GitHub tree, file, query and fragment URLs in the repository field, preventing a malformed tracking source from being saved.

## [1.2.7] - 2026-09-20

### Fixed

- Treat an exact local SemVer Git tag as the installed version for `SKILL.md`, `skill.json` and explicit skill `package.json` manifests. A repository updated to a tag can no longer revert to an older, embedded manifest version on the next scan.
- Select the highest SemVer tag when several tags point at the same checked-out commit.
- Keep branch and non-Git installations manifest-based, so commit-tracked packages continue to use their correct update policy.

## [1.2.6] - 2026-09-18

### Fixed

- Preserve symlinks inside safety snapshots instead of dereferencing them. A dangling package-manager link can no longer abort an otherwise valid update with `No such file or directory`.
- Preflight every detected installation location before any snapshot or checkout. A missing, broken or non-directory location now aborts the whole transaction with its exact path, so no copy is left on a different version.
- Treat nested resources in one Git worktree as one update operation: one dirty-state check, one snapshot and one checkout. This prevents competing checkouts from invalidating a sibling resource during a bulk update.
- Verify every declared location after the update and roll back all affected roots when manifests or detected versions diverge.
- Give every safety snapshot a unique filename, so simultaneous locations of one package cannot overwrite one another before a rollback.

### Security

- Safety archives no longer follow links outside the managed resource tree.

## [1.2.0] - 2026-09-18

### Added

- Track the detected Git branch for Git-backed Skills, MCP integrations and plugins, with a per-package manual branch override that always takes precedence.
- Add the **Bez gałęzi** filter to identify Git packages that require a tracking branch before they can be monitored against upstream commits.
- Add a persistent system menu-bar / system-tray icon setting. The icon restores the window on click and exposes explicit Show and Quit actions.

### Changed

- Split local package discovery from upstream verification. The scan returns local results immediately, then a single background worker checks one upstream source at a time with a 350 ms spacing and streams each result back to its card.
- Compare tracked branch commits with `origin` without modifying the local worktree. A branch or commit mismatch is presented as an actionable update; updating safely fetches and checks out the selected branch.
- Display non-SemVer references such as `main` without a misleading `v` prefix.

## [1.1.2] - 2026-09-17

### Fixed

- Make bulk discovery use a bounded GitHub verification queue instead of opening an unbounded burst of upstream requests.
- Retry a transiently unavailable GitHub source once and give the card an actionable error state rather than incorrectly reporting that it is up to date.
- Use one release-application path for scanning and the per-item **Check GitHub** action, so both surface the same current upstream version and update decision.

## [1.1.1] - 2026-09-17

### Fixed

- Check for a new SkillSync release automatically on application launch when the setting is enabled.
- Show the installed and available application version in a persistent bottom footer, with a manual refresh action.
- Download, verify with the embedded public key, install and restart signed SkillSync updates directly from the persistent footer.
- Reserve bottom content space so the fixed footer cannot cover the final cards.

### Security

- Publish a signed Tauri updater package and `latest.json` manifest for macOS and Windows; the private signing key is kept only in GitHub Actions secrets.

## [1.1.0] - 2026-09-16

### Added

- Unified discovery, filtering and sorting for Skills, MCP integrations and agent plugins.
- Dedicated Composer update adapter for installed Laravel Boost, including Composer validation, project tests and lockfile verification.
- Registry-aware Claude Code Marketplace plugin updates through the official `claude plugin update` command.

### Fixed

- Ignore obsolete Claude Code cache copies and use the active `installed_plugins.json` entry, preventing stale plugins such as `n8n-mcp-skills` from failing as non-Git directories.
- Make rollback exact by removing files created during a failed update before restoring the snapshot.
- Do not display a hard-coded application version in the navigation header.

### Security

- Keep plugin registry ownership with Claude Code rather than mutating Marketplace cache directories directly.
- Require an explicit supported manifest and preflight before every managed update.

## [1.0.0] - 2026-09-16

### Added

- Desktop management of valid AI-agent skills for Claude Code, Codex, Cursor, Gemini and custom monitored paths.
- Safe snapshots and rollback before skill updates.
- Native release builds for macOS Apple Silicon, macOS Intel and Windows, with SHA-256 checksums.
- Polish and English README guides, screenshots, direct-answer FAQs and release documentation.

### Fixed

- Reject ordinary `package.json` directories such as `docs`, `gallery` and workspace packages during skill discovery and update validation.
- Offer a confirmation before a forced update of a Git worktree containing modified tracked files.
- Treat a missing local version as unknown rather than `v1.0.0`.
- Apply SemVer prerelease precedence, so stable `1.9.6` does not report `1.9.6-codex.5` as an available update.

### Security

- Do not overwrite unmarked package manifests during updates.
- Validate the skill manifest after every update and restore the snapshot when validation fails.

[1.0.0]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.0.0
[1.2.0]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.2.0
[1.1.0]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.1.0
[1.1.1]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.1.1
[1.1.2]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.1.2
[1.2.6]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.2.6
[1.2.7]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.2.7
[1.2.8]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.2.8
[1.2.9]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.2.9
[1.3.0]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.3.0
[1.4.0]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.0
[1.4.1]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.1
[1.4.2]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.2
[1.4.3]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.3
[1.4.4]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.4
[1.4.5]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.5
[1.4.6]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.6
[1.4.7]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.7
[1.4.8]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.8
[1.4.9]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.4.9
[1.3.1]: https://github.com/tomaszboloz/SkillSync/releases/tag/v1.3.1
