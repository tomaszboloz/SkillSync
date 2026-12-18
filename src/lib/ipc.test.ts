import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mockInvoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

const mockGetVersion = vi.fn();
vi.mock("@tauri-apps/api/app", () => ({
  getVersion: () => mockGetVersion(),
}));

const mockCheck = vi.fn();
vi.mock("@tauri-apps/plugin-updater", () => ({
  check: () => mockCheck(),
}));

const mockRelaunch = vi.fn();
vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: () => mockRelaunch(),
}));

import { api, isTauriEnvironment } from "./ipc";
import type { AppUpdateProgress } from "../types/skillsync";

type WindowWithTauri = Window & { __TAURI_INTERNALS__?: unknown };

describe("src/lib/ipc", () => {
  const originalTauriInternals = (window as WindowWithTauri)
    .__TAURI_INTERNALS__;

  beforeEach(() => {
    delete (window as WindowWithTauri).__TAURI_INTERNALS__;
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalTauriInternals) {
      (window as WindowWithTauri).__TAURI_INTERNALS__ = originalTauriInternals;
    } else {
      delete (window as WindowWithTauri).__TAURI_INTERNALS__;
    }
  });

  describe("isTauriEnvironment", () => {
    it("returns false in standard browser / test environment", () => {
      expect(isTauriEnvironment()).toBe(false);
    });

    it("returns true when __TAURI_INTERNALS__ is present on window", () => {
      (window as WindowWithTauri).__TAURI_INTERNALS__ = {};
      expect(isTauriEnvironment()).toBe(true);
    });
  });

  describe("Browser / Mock Mode Fallbacks", () => {
    it("scanSkills returns mock skill list", async () => {
      const skills = await api.scanSkills();
      expect(Array.isArray(skills)).toBe(true);
      expect(skills.length).toBeGreaterThan(0);
      expect(skills.some((s) => s.id === "skill-claude-seo")).toBe(true);
    });

    it("updateSingleSkill updates version and status for an existing skill", async () => {
      const updated = await api.updateSingleSkill("skill-claude-seo");
      expect(updated.id).toBe("skill-claude-seo");
      expect(updated.status).toBe("up_to_date");
      expect(updated.updateAvailable).toBe(false);
    });

    it("updateSingleSkill throws error for unknown skill ID", async () => {
      await expect(api.updateSingleSkill("non-existent-skill")).rejects.toThrow(
        "not found",
      );
    });

    it("batchUpdateSkills returns succeeded count equal to input length", async () => {
      const result = await api.batchUpdateSkills([
        "skill-claude-seo",
        "skill-web-search-pro",
      ]);
      expect(result.succeeded).toBe(2);
      expect(result.failed).toBe(0);
    });

    it("rollbackSkill returns true", async () => {
      const res = await api.rollbackSkill("skill-claude-seo", "snap-001");
      expect(res).toBe(true);
    });

    it("getConfig returns default configuration structure", async () => {
      const config = await api.getConfig();
      expect(config.general.language).toBe("en");
      expect(config.paths.monitored.length).toBeGreaterThan(0);
      expect(config.appearance.theme).toBe("dark");
    });

    it("saveConfig succeeds without error", async () => {
      const config = await api.getConfig();
      await expect(api.saveConfig(config)).resolves.toBeUndefined();
    });

    it("getBackups returns mock backup snapshot list", async () => {
      const backups = await api.getBackups("skill-claude-seo");
      expect(backups.length).toBe(1);
      expect(backups[0].skillId).toBe("skill-claude-seo");
      expect(backups[0].snapshotId).toBe("snap-001");
    });

    it("checkGitHubUpdate updates latest version and changelog", async () => {
      const checked = await api.checkGitHubUpdate("skill-claude-seo");
      expect(checked.id).toBe("skill-claude-seo");
      expect(checked.latestVersion).toBeDefined();
      expect(checked.changelog).toContain("Latest GitHub Release");
    });

    it("checkGitHubUpdate throws error for unknown skill", async () => {
      await expect(api.checkGitHubUpdate("unknown")).rejects.toThrow(
        "not found",
      );
    });

    it("setBranchOverride, setRepositoryOverride, openInEditor resolve cleanly in mock mode", async () => {
      await expect(
        api.setBranchOverride("skill-1", "feature"),
      ).resolves.toBeUndefined();
      await expect(
        api.setRepositoryOverride("skill-1", "https://github.com/foo/bar"),
      ).resolves.toBeUndefined();
      await expect(api.openInEditor("/path/to/skill")).resolves.toBeUndefined();
    });

    it("removeSkill returns removed locations in mock mode", async () => {
      const locations = ["/loc1", "/loc2"];
      const result = await api.removeSkill("skill-1", locations);
      expect(result).toEqual(locations);
    });

    it("checkAppUpdate returns browser preview info", async () => {
      const updateInfo = await api.checkAppUpdate();
      expect(updateInfo.currentVersion).toBe("Browser preview");
      expect(updateInfo.updateAvailable).toBe(false);
    });

    it("getAppVersion returns Browser preview", async () => {
      expect(await api.getAppVersion()).toBe("Browser preview");
    });

    it("checkoutCustomVersion sets target ref and marks up to date", async () => {
      const result = await api.checkoutCustomVersion(
        "skill-claude-seo",
        "v3.0.0-custom",
      );
      expect(result.currentVersion).toBe("v3.0.0-custom");
      expect(result.updateAvailable).toBe(false);
    });

    it("checkoutCustomVersion throws error for unknown skill", async () => {
      await expect(
        api.checkoutCustomVersion("unknown", "v1.0"),
      ).rejects.toThrow("not found");
    });

    it("openUrl opens in new window when outside tauri", async () => {
      const windowOpenSpy = vi
        .spyOn(window, "open")
        .mockImplementation(() => null);
      await api.openUrl("https://example.com");
      expect(windowOpenSpy).toHaveBeenCalledWith(
        "https://example.com",
        "_blank",
        "noopener,noreferrer",
      );
      windowOpenSpy.mockRestore();
    });

    it("installAppUpdate throws error outside tauri environment", async () => {
      await expect(api.installAppUpdate(vi.fn())).rejects.toThrow(
        "Automatic updates are available only in the installed SkillSync desktop app.",
      );
    });
  });

  describe("Tauri Desktop IPC Mode", () => {
    beforeEach(() => {
      (window as WindowWithTauri).__TAURI_INTERNALS__ = {};
    });

    it("scanSkills invokes scan_skills on core IPC", async () => {
      const mockResult = [{ id: "tauri-skill-1", name: "Tauri Skill" }];
      mockInvoke.mockResolvedValueOnce(mockResult);

      const res = await api.scanSkills(true);
      expect(mockInvoke).toHaveBeenCalledWith("scan_skills", {
        forceRefresh: true,
      });
      expect(res).toEqual(mockResult);
    });

    it("scanSkills falls back to mock if invoke throws", async () => {
      mockInvoke.mockRejectedValueOnce(new Error("IPC connection failed"));
      const res = await api.scanSkills();
      expect(Array.isArray(res)).toBe(true);
      expect(res.length).toBeGreaterThan(0);
    });

    it("updateSingleSkill invokes update_single_skill with targetVersion and force", async () => {
      const updatedMock = { id: "skill-1", currentVersion: "2.0.0" };
      mockInvoke.mockResolvedValueOnce(updatedMock);

      const res = await api.updateSingleSkill("skill-1", "2.0.0", true);
      expect(mockInvoke).toHaveBeenCalledWith("update_single_skill", {
        skillId: "skill-1",
        targetVersion: "2.0.0",
        force: true,
      });
      expect(res).toEqual(updatedMock);
    });

    it("batchUpdateSkills invokes batch_update_skills", async () => {
      mockInvoke.mockResolvedValueOnce({ succeeded: 3, failed: 0 });
      const res = await api.batchUpdateSkills(["s1", "s2", "s3"]);
      expect(mockInvoke).toHaveBeenCalledWith("batch_update_skills", {
        skillIds: ["s1", "s2", "s3"],
      });
      expect(res).toEqual({ succeeded: 3, failed: 0 });
    });

    it("rollbackSkill invokes rollback_skill", async () => {
      mockInvoke.mockResolvedValueOnce(true);
      const res = await api.rollbackSkill("skill-1", "snap-123");
      expect(mockInvoke).toHaveBeenCalledWith("rollback_skill", {
        skillId: "skill-1",
        snapshotId: "snap-123",
      });
      expect(res).toBe(true);
    });

    it("getConfig invokes get_config", async () => {
      const dummyConfig = { general: { language: "pl" } };
      mockInvoke.mockResolvedValueOnce(dummyConfig);
      const res = await api.getConfig();
      expect(mockInvoke).toHaveBeenCalledWith("get_config");
      expect(res).toEqual(dummyConfig);
    });

    it("getConfig falls back to DEFAULT_CONFIG on error", async () => {
      mockInvoke.mockRejectedValueOnce(new Error("Disk error"));
      const res = await api.getConfig();
      expect(res.general.language).toBe("en");
    });

    it("saveConfig invokes save_config", async () => {
      mockInvoke.mockResolvedValueOnce(undefined);
      const dummyConfig = await api.getConfig();
      await api.saveConfig(dummyConfig);
      expect(mockInvoke).toHaveBeenCalledWith("save_config", {
        config: dummyConfig,
      });
    });

    it("openInEditor invokes open_in_editor", async () => {
      mockInvoke.mockResolvedValueOnce(undefined);
      await api.openInEditor("/path/to/skill");
      expect(mockInvoke).toHaveBeenCalledWith("open_in_editor", {
        path: "/path/to/skill",
      });
    });

    it("getBackups invokes get_backups_list", async () => {
      const dummyBackups = [{ snapshotId: "s-1" }];
      mockInvoke.mockResolvedValueOnce(dummyBackups);
      const res = await api.getBackups("skill-1");
      expect(mockInvoke).toHaveBeenCalledWith("get_backups_list", {
        skillId: "skill-1",
      });
      expect(res).toEqual(dummyBackups);
    });

    it("checkGitHubUpdate invokes check_github_update", async () => {
      const checkedSkill = { id: "skill-1", latestVersion: "3.0.0" };
      mockInvoke.mockResolvedValueOnce(checkedSkill);
      const res = await api.checkGitHubUpdate("skill-1");
      expect(mockInvoke).toHaveBeenCalledWith("check_github_update", {
        skillId: "skill-1",
      });
      expect(res).toEqual(checkedSkill);
    });

    it("setBranchOverride invokes set_branch_override", async () => {
      mockInvoke.mockResolvedValueOnce(undefined);
      await api.setBranchOverride("skill-1", "develop");
      expect(mockInvoke).toHaveBeenCalledWith("set_branch_override", {
        skillId: "skill-1",
        branch: "develop",
      });
    });

    it("setRepositoryOverride invokes set_repository_override", async () => {
      mockInvoke.mockResolvedValueOnce(undefined);
      await api.setRepositoryOverride(
        "skill-1",
        "https://github.com/test/repo",
      );
      expect(mockInvoke).toHaveBeenCalledWith("set_repository_override", {
        skillId: "skill-1",
        repository: "https://github.com/test/repo",
      });
    });

    it("removeSkill invokes remove_skill", async () => {
      mockInvoke.mockResolvedValueOnce(["/path/1"]);
      const res = await api.removeSkill("skill-1", ["/path/1"]);
      expect(mockInvoke).toHaveBeenCalledWith("remove_skill", {
        skillId: "skill-1",
        locations: ["/path/1"],
      });
      expect(res).toEqual(["/path/1"]);
    });

    it("checkoutCustomVersion invokes checkout_custom_version", async () => {
      const customRes = { id: "s-1", currentVersion: "tag-1" };
      mockInvoke.mockResolvedValueOnce(customRes);
      const res = await api.checkoutCustomVersion("s-1", "tag-1");
      expect(mockInvoke).toHaveBeenCalledWith("checkout_custom_version", {
        skillId: "s-1",
        targetRef: "tag-1",
      });
      expect(res).toEqual(customRes);
    });

    it("openUrl invokes open_url in tauri environment", async () => {
      mockInvoke.mockResolvedValueOnce(undefined);
      await api.openUrl("https://tauri.app");
      expect(mockInvoke).toHaveBeenCalledWith("open_url", {
        url: "https://tauri.app",
      });
    });

    it("getAppVersion calls getVersion in tauri environment", async () => {
      mockGetVersion.mockResolvedValueOnce("1.4.5");
      const ver = await api.getAppVersion();
      expect(ver).toBe("1.4.5");
    });

    it("checkAppUpdate returns dev build update info in test environment", async () => {
      mockGetVersion.mockResolvedValueOnce("1.4.5");
      const updateInfo = await api.checkAppUpdate();
      expect(updateInfo.currentVersion).toBe("1.4.5");
      expect(updateInfo.latestVersion).toBeNull();
      expect(updateInfo.updateAvailable).toBe(false);
      expect(updateInfo.releaseUrl).toBeDefined();
    });

    it("installAppUpdate executes download, install, restart progression", async () => {
      const progressSteps: AppUpdateProgress[] = [];
      const onProgress = (p: AppUpdateProgress) => progressSteps.push(p);

      const mockDownloadAndInstall = vi
        .fn()
        .mockImplementation(async (callback) => {
          // Trigger Started event
          callback({ event: "Started", data: { contentLength: 1000 } });
          // Trigger Progress event
          callback({ event: "Progress", data: { chunkLength: 500 } });
          callback({ event: "Progress", data: { chunkLength: 500 } });
          // Trigger Finished / other event
          callback({ event: "Finished", data: {} });
        });

      mockCheck.mockReset();
      mockCheck.mockResolvedValueOnce({
        downloadAndInstall: mockDownloadAndInstall,
      });
      mockRelaunch.mockReset();
      mockRelaunch.mockResolvedValueOnce(undefined);

      await api.installAppUpdate(onProgress);

      expect(mockDownloadAndInstall).toHaveBeenCalled();
      expect(mockRelaunch).toHaveBeenCalled();
      expect(progressSteps.some((p) => p.phase === "downloading")).toBe(true);
      expect(progressSteps.some((p) => p.phase === "installing")).toBe(true);
      expect(progressSteps.some((p) => p.phase === "restarting")).toBe(true);
    });

    it("installAppUpdate throws if no update found", async () => {
      mockCheck.mockResolvedValueOnce(null);
      await expect(api.installAppUpdate(vi.fn())).rejects.toThrow(
        "No newer SkillSync update",
      );
    });
  });
});
