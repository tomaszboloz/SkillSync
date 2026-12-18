import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSkillStore } from "../../src/store/useSkillStore";
import { api } from "../../src/lib/ipc";

describe("Chaos, Resilience & Fault Injection Tests", () => {
  beforeEach(() => {
    useSkillStore.setState({
      skills: [],
      isLoading: false,
      error: null,
      selectedSkill: null,
      searchQuery: "",
      selectedScope: "all",
      statusFilter: "all",
      batchUpdating: false,
    });
    vi.restoreAllMocks();
  });

  describe("Fault Injection: Network & IPC Outages", () => {
    it("handles total IPC failure during scanSkills without crashing store state", async () => {
      vi.spyOn(api, "scanSkills").mockRejectedValueOnce(
        new Error("Fatal IPC pipe broken (EPIPE)"),
      );

      await useSkillStore.getState().fetchSkills();

      const state = useSkillStore.getState();
      expect(state.isLoading).toBe(false);
      expect(state.error).toContain("Fatal IPC pipe broken");
      expect(state.skills).toEqual([]);
    });

    it("survives corrupted backend JSON payloads gracefully", async () => {
      const malformedPayload = [
        { id: "valid-1", name: "Valid Skill", currentVersion: "1.0.0" },
        { id: "", name: null, currentVersion: undefined },
      ] as any;

      vi.spyOn(api, "scanSkills").mockResolvedValueOnce(malformedPayload);

      await useSkillStore.getState().fetchSkills();

      const state = useSkillStore.getState();
      expect(state.skills).toHaveLength(2);
      expect(state.isLoading).toBe(false);
    });

    it("handles update failure mid-operation and rolls back optimism safely", async () => {
      const initialSkill = {
        id: "skill-fault",
        name: "Fault Skill",
        currentVersion: "1.0.0",
        latestVersion: "2.0.0",
        updateAvailable: true,
        status: "update_available" as const,
      } as any;

      useSkillStore.setState({ skills: [initialSkill] });

      vi.spyOn(api, "updateSingleSkill").mockRejectedValueOnce(
        new Error(
          "Git fatal: unable to access repository (Network unreachable)",
        ),
      );

      await useSkillStore.getState().updateSkill("skill-fault");

      const state = useSkillStore.getState();
      const updated = state.skills.find((s) => s.id === "skill-fault");
      expect(updated?.status).toBe("error");
      expect(updated?.currentVersion).toBe("1.0.0"); // Version must not falsely advance!
      expect(state.error).toContain("Network unreachable");
    });
  });

  describe("Chaos Monkey: Rapid Concurrent Fire & Idempotency", () => {
    it("handles 50 concurrent fetchSkills calls without corrupting or duplicating state", async () => {
      vi.spyOn(api, "scanSkills").mockImplementation(async () => [
        {
          id: "skill-1",
          name: "Skill 1",
          currentVersion: "1.0.0",
          status: "up_to_date",
        } as any,
      ]);

      const promises = Array.from({ length: 50 }, () =>
        useSkillStore.getState().fetchSkills(),
      );

      await Promise.all(promises);

      const state = useSkillStore.getState();
      expect(state.skills).toHaveLength(1);
      expect(state.isLoading).toBe(false);
    });

    it("batchUpdateAll handles empty outdated list idempotently without errors", async () => {
      const spy = vi.spyOn(api, "updateSingleSkill");
      useSkillStore.setState({ skills: [] });

      await useSkillStore.getState().batchUpdateAll();
      expect(spy).not.toHaveBeenCalled();
      expect(useSkillStore.getState().batchUpdating).toBe(false);
    });
  });
});
