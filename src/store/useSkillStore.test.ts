import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SkillMetadata, AppConfig } from "../types/skillsync";

vi.mock("../lib/ipc", () => ({
  api: {
    updateSingleSkill: vi.fn(),
    scanSkills: vi.fn(),
    checkGitHubUpdate: vi.fn(),
    setBranchOverride: vi.fn(),
    setRepositoryOverride: vi.fn(),
    removeSkill: vi.fn(),
    checkAppUpdate: vi.fn(),
    installAppUpdate: vi.fn(),
    checkoutCustomVersion: vi.fn(),
    rollbackSkill: vi.fn(),
    getConfig: vi.fn(),
    saveConfig: vi.fn(),
  },
}));

import { api } from "../lib/ipc";
import { useSkillStore, formatError } from "./useSkillStore";

const updateableSkill: SkillMetadata = {
  id: "skill-ui-ux-pro-max",
  name: "ui-ux-pro-max",
  description: "Test fixture",
  currentVersion: "2.11.0",
  latestVersion: "2.12.0",
  author: "NextLevelBuilder",
  path: "~/.agents/skills/ui-ux-pro-max-skill",
  isGitRepo: true,
  remoteUrl: "https://github.com/nextlevelbuilder/ui-ux-pro-max-skill",
  branchOrTag: "main",
  agentScope: "global",
  status: "update_available",
  updateAvailable: true,
  changelog: null,
  dependencies: [],
  permissions: [],
  lastChecked: new Date().toISOString(),
};

describe("src/store/useSkillStore", () => {
  beforeEach(() => {
    vi.mocked(api.updateSingleSkill).mockReset();
    vi.mocked(api.scanSkills).mockReset();
    vi.mocked(api.checkGitHubUpdate).mockReset();
    vi.mocked(api.setBranchOverride).mockReset();
    vi.mocked(api.setRepositoryOverride).mockReset();
    vi.mocked(api.removeSkill).mockReset();
    vi.mocked(api.checkAppUpdate).mockReset();
    vi.mocked(api.installAppUpdate).mockReset();
    vi.mocked(api.checkoutCustomVersion).mockReset();
    vi.mocked(api.rollbackSkill).mockReset();
    vi.mocked(api.getConfig).mockReset();
    vi.mocked(api.saveConfig).mockReset();

    useSkillStore.setState({
      skills: [{ ...updateableSkill }],
      selectedSkill: { ...updateableSkill },
      error: null,
      batchUpdating: false,
      batchProgress: { total: 0, completed: 0 },
      isDetailOpen: false,
      isSettingsOpen: false,
      isUpdateCenterOpen: false,
      pendingDirtyUpdate: null,
      searchQuery: "",
      selectedScope: "all",
      statusFilter: "all",
      itemTypeFilter: "all",
      branchFilter: "all",
    });
  });

  describe("formatError utility", () => {
    it("formats non-empty string directly", () => {
      expect(formatError("Custom error message", "fallback")).toBe(
        "Custom error message",
      );
    });

    it("formats Error instance message", () => {
      expect(formatError(new Error("Disk full"), "fallback")).toBe("Disk full");
    });

    it("formats object with message string property", () => {
      expect(formatError({ message: "Network timeout" }, "fallback")).toBe(
        "Network timeout",
      );
    });

    it("returns fallback for null, undefined, or empty string", () => {
      expect(formatError(null, "fallback")).toBe("fallback");
      expect(formatError(undefined, "fallback")).toBe("fallback");
      expect(formatError("", "fallback")).toBe("fallback");
      expect(formatError("   ", "fallback")).toBe("fallback");
      expect(formatError({ message: 123 }, "fallback")).toBe("fallback");
    });
  });

  describe("Filtering and Modal state actions", () => {
    it("sets search query and filter parameters", () => {
      const store = useSkillStore.getState();
      store.setSearchQuery("audit");
      expect(useSkillStore.getState().searchQuery).toBe("audit");

      store.setSelectedScope("claude");
      expect(useSkillStore.getState().selectedScope).toBe("claude");

      store.setStatusFilter("updates");
      expect(useSkillStore.getState().statusFilter).toBe("updates");

      store.setItemTypeFilter("mcp");
      expect(useSkillStore.getState().itemTypeFilter).toBe("mcp");

      store.setBranchFilter("missing");
      expect(useSkillStore.getState().branchFilter).toBe("missing");
    });

    it("controls Detail, Settings, and UpdateCenter modals", () => {
      const store = useSkillStore.getState();
      store.openDetail(updateableSkill);
      expect(useSkillStore.getState().isDetailOpen).toBe(true);
      expect(useSkillStore.getState().selectedSkill?.id).toBe(
        updateableSkill.id,
      );

      store.closeDetail();
      expect(useSkillStore.getState().isDetailOpen).toBe(false);
      expect(useSkillStore.getState().selectedSkill).toBeNull();

      store.openSettings();
      expect(useSkillStore.getState().isSettingsOpen).toBe(true);
      store.closeSettings();
      expect(useSkillStore.getState().isSettingsOpen).toBe(false);

      store.openUpdateCenter();
      expect(useSkillStore.getState().isUpdateCenterOpen).toBe(true);
      store.closeUpdateCenter();
      expect(useSkillStore.getState().isUpdateCenterOpen).toBe(false);
    });
  });

  describe("fetchSkills", () => {
    it("scans and updates skills in state", async () => {
      vi.mocked(api.scanSkills).mockResolvedValueOnce([{ ...updateableSkill }]);
      await useSkillStore.getState().fetchSkills(true);

      const state = useSkillStore.getState();
      expect(state.skills.length).toBe(1);
      expect(state.isScanning).toBe(false);
      expect(state.isLoading).toBe(false);
    });

    it("handles scan errors gracefully", async () => {
      vi.mocked(api.scanSkills).mockRejectedValueOnce(
        new Error("Permission denied"),
      );
      await useSkillStore.getState().fetchSkills(true);

      const state = useSkillStore.getState();
      expect(state.error).toBe("Permission denied");
      expect(state.isScanning).toBe(false);
    });
  });

  describe("applyScanResult", () => {
    it("updates existing skill in list and selectedSkill", () => {
      const modified = {
        ...updateableSkill,
        currentVersion: "3.0.0",
        status: "up_to_date" as const,
      };
      useSkillStore.getState().applyScanResult(modified);

      expect(useSkillStore.getState().skills[0].currentVersion).toBe("3.0.0");
      expect(useSkillStore.getState().selectedSkill?.currentVersion).toBe(
        "3.0.0",
      );
    });
  });

  describe("updateSkill and dirty worktree handling", () => {
    it("updates a single skill successfully", async () => {
      const updated = {
        ...updateableSkill,
        currentVersion: "2.12.0",
        updateAvailable: false,
        status: "up_to_date" as const,
      };
      vi.mocked(api.updateSingleSkill).mockResolvedValueOnce(updated);

      await useSkillStore.getState().updateSkill(updateableSkill.id);

      expect(useSkillStore.getState().skills[0].currentVersion).toBe("2.12.0");
      expect(useSkillStore.getState().selectedSkill?.status).toBe("up_to_date");
    });

    it("detects dirty worktree and asks for confirmation", async () => {
      vi.mocked(api.updateSingleSkill).mockRejectedValueOnce(
        new Error("Katalog roboczy zawiera niezacommitowane zmiany w plikach"),
      );

      await useSkillStore.getState().updateSkill(updateableSkill.id, false);

      const state = useSkillStore.getState();
      expect(state.pendingDirtyUpdate?.skillId).toBe(updateableSkill.id);
      expect(state.skills[0].status).toBe("error");

      // Confirm dirty update
      vi.mocked(api.updateSingleSkill).mockResolvedValueOnce({
        ...updateableSkill,
        currentVersion: "2.12.0",
        status: "up_to_date",
        updateAvailable: false,
      });

      await useSkillStore.getState().confirmDirtyUpdate();
      expect(api.updateSingleSkill).toHaveBeenLastCalledWith(
        updateableSkill.id,
        undefined,
        true,
      );
      expect(useSkillStore.getState().pendingDirtyUpdate).toBeNull();
    });

    it("dismisses dirty update prompt", () => {
      useSkillStore.setState({
        pendingDirtyUpdate: {
          skillId: "foo",
          skillName: "foo",
          reason: "dirty",
        },
      });
      useSkillStore.getState().dismissDirtyUpdate();
      expect(useSkillStore.getState().pendingDirtyUpdate).toBeNull();
    });
  });

  describe("checkoutCustomVersion", () => {
    it("checks out custom ref and updates state", async () => {
      const customSkill = {
        ...updateableSkill,
        currentVersion: "v1.0.0-custom",
        status: "up_to_date" as const,
      };
      vi.mocked(api.checkoutCustomVersion).mockResolvedValueOnce(customSkill);

      await useSkillStore
        .getState()
        .checkoutCustomVersion(updateableSkill.id, "v1.0.0-custom");

      expect(api.checkoutCustomVersion).toHaveBeenCalledWith(
        updateableSkill.id,
        "v1.0.0-custom",
      );
      expect(useSkillStore.getState().skills[0].currentVersion).toBe(
        "v1.0.0-custom",
      );
    });

    it("sets error status on checkout failure", async () => {
      vi.mocked(api.checkoutCustomVersion).mockRejectedValueOnce(
        new Error("Ref not found"),
      );

      await useSkillStore
        .getState()
        .checkoutCustomVersion(updateableSkill.id, "v9.9.9");

      expect(useSkillStore.getState().skills[0].status).toBe("error");
      expect(useSkillStore.getState().error).toBe("Ref not found");
    });
  });

  describe("rollbackSkill", () => {
    it("rolls back skill and refreshes list", async () => {
      vi.mocked(api.rollbackSkill).mockResolvedValueOnce(true);
      vi.mocked(api.scanSkills).mockResolvedValueOnce([updateableSkill]);

      await useSkillStore
        .getState()
        .rollbackSkill(updateableSkill.id, "snap-123");

      expect(api.rollbackSkill).toHaveBeenCalledWith(
        updateableSkill.id,
        "snap-123",
      );
      expect(api.scanSkills).toHaveBeenCalledWith(true);
    });

    it("handles rollback error", async () => {
      vi.mocked(api.rollbackSkill).mockRejectedValueOnce(
        new Error("Corrupted archive"),
      );

      await useSkillStore.getState().rollbackSkill(updateableSkill.id);
      expect(useSkillStore.getState().error).toBe("Corrupted archive");
    });
  });

  describe("Theme and Language", () => {
    it("toggles theme between dark and light", () => {
      const store = useSkillStore.getState();
      store.setTheme("dark");
      expect(useSkillStore.getState().theme).toBe("dark");

      store.toggleTheme();
      expect(useSkillStore.getState().theme).toBe("light");

      store.toggleTheme();
      expect(useSkillStore.getState().theme).toBe("dark");
    });

    it("sets language and updates localStorage", () => {
      useSkillStore.getState().setLanguage("pl");
      expect(useSkillStore.getState().language).toBe("pl");
    });
  });

  describe("Config loading and saving", () => {
    const mockConfig: AppConfig = {
      general: {
        language: "pl",
        launchAtLogin: false,
        minimizeToTray: true,
        showTrayIcon: true,
        checkAppUpdates: true,
      },
      paths: { monitored: [], defaultInstallDirectory: "/tmp" },
      updates: {
        autoCheckFrequency: "every_6_hours",
        autoInstall: "ask",
        concurrencyLimit: 4,
        backupRetentionDays: 14,
        allowPrerelease: false,
        branchOverrides: {},
        repositoryOverrides: {},
      },
      notifications: {
        enabled: true,
        onUpdateFound: true,
        onUpdateSuccess: true,
        onUpdateFailure: true,
        sound: true,
      },
      appearance: {
        theme: "dark",
        accentColor: "violet",
        reducedMotion: false,
        compactView: false,
      },
      advanced: {
        logLevel: "info",
        gitTimeoutSeconds: 30,
        customGitBinary: null,
        cacheTtlMinutes: 5,
      },
    };

    it("loads config from IPC into state", async () => {
      vi.mocked(api.getConfig).mockResolvedValueOnce(mockConfig);
      await useSkillStore.getState().loadConfig();
      expect(useSkillStore.getState().config).toEqual(mockConfig);
    });

    it("handles error during loadConfig gracefully", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      vi.mocked(api.getConfig).mockRejectedValueOnce(
        new Error("Config read error"),
      );
      await useSkillStore.getState().loadConfig();
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it("saves config through IPC and updates state", async () => {
      vi.mocked(api.saveConfig).mockResolvedValueOnce();
      await useSkillStore.getState().saveConfig(mockConfig);
      expect(api.saveConfig).toHaveBeenCalledWith(mockConfig);
      expect(useSkillStore.getState().config).toEqual(mockConfig);
    });

    it("handles error during saveConfig gracefully", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      vi.mocked(api.saveConfig).mockRejectedValueOnce(
        new Error("Config write error"),
      );
      await useSkillStore.getState().saveConfig(mockConfig);
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("App Update Checking and Installation", () => {
    it("handles error during checkAppUpdate", async () => {
      vi.mocked(api.checkAppUpdate).mockRejectedValueOnce(
        new Error("Network offline"),
      );
      await useSkillStore.getState().checkAppUpdate();

      const state = useSkillStore.getState();
      expect(state.appUpdateError).toBe("Network offline");
      expect(state.appUpdateProgress.phase).toBe("error");
    });

    it("does nothing in installAppUpdate if no update is available", async () => {
      useSkillStore.setState({ appUpdate: null });
      await useSkillStore.getState().installAppUpdate();
      expect(api.installAppUpdate).not.toHaveBeenCalled();
    });

    it("executes installAppUpdate and handles progress callbacks", async () => {
      useSkillStore.setState({
        appUpdate: {
          currentVersion: "1.0",
          latestVersion: "2.0",
          updateAvailable: true,
          releaseUrl: "url",
        },
      });
      vi.mocked(api.installAppUpdate).mockImplementation(async (callback) => {
        callback({
          phase: "downloading",
          downloadedBytes: 500,
          contentLength: 1000,
        });
        callback({
          phase: "installing",
          downloadedBytes: 1000,
          contentLength: 1000,
        });
      });

      await useSkillStore.getState().installAppUpdate();

      const state = useSkillStore.getState();
      expect(state.appUpdateProgress.phase).toBe("installing");
      expect(state.appUpdateProgress.downloadedBytes).toBe(1000);
    });

    it("handles error during installAppUpdate", async () => {
      useSkillStore.setState({
        appUpdate: {
          currentVersion: "1.0",
          latestVersion: "2.0",
          updateAvailable: true,
          releaseUrl: "url",
        },
      });
      vi.mocked(api.installAppUpdate).mockRejectedValueOnce(
        new Error("Checksum mismatch"),
      );
      await useSkillStore.getState().installAppUpdate();

      const state = useSkillStore.getState();
      expect(state.appUpdateError).toBe("Checksum mismatch");
      expect(state.appUpdateProgress.phase).toBe("error");
    });
  });

  describe("Edge Case Error Handlers for Skill Actions", () => {
    it("handles error during checkoutCustomVersion", async () => {
      vi.mocked(api.checkoutCustomVersion).mockRejectedValueOnce(
        new Error("Branch not found"),
      );
      await useSkillStore
        .getState()
        .checkoutCustomVersion("skill-ui-ux-pro-max", "missing-tag");

      const state = useSkillStore.getState();
      expect(state.error).toBe("Branch not found");
      expect(
        state.skills.find((s) => s.id === "skill-ui-ux-pro-max")?.status,
      ).toBe("error");
    });

    it("handles error during checkGitHubUpdate", async () => {
      vi.mocked(api.checkGitHubUpdate).mockRejectedValueOnce(
        new Error("Rate limit exceeded"),
      );
      await useSkillStore.getState().checkGitHubUpdate("skill-ui-ux-pro-max");

      const state = useSkillStore.getState();
      expect(state.error).toBe("Rate limit exceeded");
    });

    it("handles error during setBranchOverride", async () => {
      vi.mocked(api.setBranchOverride).mockRejectedValueOnce(
        new Error("Invalid ref format"),
      );
      await useSkillStore
        .getState()
        .setBranchOverride("skill-ui-ux-pro-max", "bad-branch");

      const state = useSkillStore.getState();
      expect(state.error).toBe("Invalid ref format");
    });

    it("handles error during setRepositoryOverride", async () => {
      vi.mocked(api.setRepositoryOverride).mockRejectedValueOnce(
        new Error("Invalid URL"),
      );
      await useSkillStore
        .getState()
        .setRepositoryOverride("skill-ui-ux-pro-max", "bad-url");

      const state = useSkillStore.getState();
      expect(state.error).toBe("Invalid URL");
    });

    it("removeSkill returns early when locations array is empty", async () => {
      await useSkillStore.getState().removeSkill("skill-ui-ux-pro-max", []);
      expect(api.removeSkill).not.toHaveBeenCalled();
    });

    it("handles error during removeSkill", async () => {
      vi.mocked(api.removeSkill).mockRejectedValueOnce(
        new Error("Permission denied"),
      );
      vi.mocked(api.scanSkills).mockResolvedValueOnce([{ ...updateableSkill }]);

      await useSkillStore
        .getState()
        .removeSkill("skill-ui-ux-pro-max", ["/loc1"]);

      const state = useSkillStore.getState();
      expect(state.error).toBe("Permission denied");
    });

    it("toggles theme between dark and light and syncs to document", () => {
      useSkillStore.getState().setTheme("light");
      expect(useSkillStore.getState().theme).toBe("light");
      expect(document.documentElement.classList.contains("dark")).toBe(false);

      useSkillStore.getState().toggleTheme();
      expect(useSkillStore.getState().theme).toBe("dark");
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    });

    it("sets language and updates localStorage", () => {
      useSkillStore.getState().setLanguage("pl");
      expect(useSkillStore.getState().language).toBe("pl");
      expect(localStorage.getItem("skillsync_lang")).toBe("pl");
    });
  });
});
