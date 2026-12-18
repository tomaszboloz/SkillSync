import { describe, expect, it } from "vitest";
import { formatSkillVersion } from "../../src/lib/version-display";
import { hasUpdateSource } from "../../src/lib/branch-tracking";
import type { SkillMetadata, SkillStatus } from "../../src/types/skillsync";

describe("Testy Przejść między Stanami, Tablic Decyzyjnych, Klas Równoważności i Wartości Brzegowych", () => {
  describe("Maszyna Stanów Cyklu Życia Skilla (Finite State Machine - FSM)", () => {
    const validTransitions: Record<SkillStatus, SkillStatus[]> = {
      up_to_date: ["checking", "update_available", "modified_locally", "error"],
      checking: ["up_to_date", "update_available", "error"],
      update_available: ["checking", "updating", "modified_locally", "error"],
      updating: ["up_to_date", "error", "modified_locally"],
      modified_locally: ["checking", "updating", "error"],
      error: ["checking", "updating", "up_to_date"],
    };

    const isTransitionValid = (from: SkillStatus, to: SkillStatus): boolean => {
      return validTransitions[from].includes(to);
    };

    it("poprawnie waliduje dozwolone przejścia stanów w typowym procesie aktualizacji", () => {
      // Cykl: up_to_date -> checking -> update_available -> updating -> up_to_date
      expect(isTransitionValid("up_to_date", "checking")).toBe(true);
      expect(isTransitionValid("checking", "update_available")).toBe(true);
      expect(isTransitionValid("update_available", "updating")).toBe(true);
      expect(isTransitionValid("updating", "up_to_date")).toBe(true);
    });

    it("poprawnie waliduje przejście w przypadku błędu i ponowienia", () => {
      // Cykl błędu: updating -> error -> updating
      expect(isTransitionValid("updating", "error")).toBe(true);
      expect(isTransitionValid("error", "updating")).toBe(true);
    });
  });

  describe("Tablica Decyzyjna (Decision Table): Kwalifikacja do Aktualizacji", () => {
    interface DecisionRow {
      isGit: boolean;
      hasRemote: boolean;
      updateAvailable: boolean;
      isDirty: boolean;
      forceAllowed: boolean;
      expectedAction:
        "allow_update" | "prompt_dirty_confirmation" | "cannot_update";
    }

    const decisionTable: DecisionRow[] = [
      // Reguła 1: Git + Remote + Dostępna aktualizacja + Czysty katalog -> Aktualizuj bezpośrednio
      {
        isGit: true,
        hasRemote: true,
        updateAvailable: true,
        isDirty: false,
        forceAllowed: false,
        expectedAction: "allow_update",
      },
      // Reguła 2: Git + Remote + Dostępna aktualizacja + Niezacommitowane zmiany -> Wymagaj potwierdzenia
      {
        isGit: true,
        hasRemote: true,
        updateAvailable: true,
        isDirty: true,
        forceAllowed: false,
        expectedAction: "prompt_dirty_confirmation",
      },
      // Reguła 3: Git + Remote + Dostępna aktualizacja + Niezacommitowane zmiany + Wymuszenie zatwierdzone -> Aktualizuj
      {
        isGit: true,
        hasRemote: true,
        updateAvailable: true,
        isDirty: true,
        forceAllowed: true,
        expectedAction: "allow_update",
      },
      // Reguła 4: Brak aktualizacji -> Nie można aktualizować
      {
        isGit: true,
        hasRemote: true,
        updateAvailable: false,
        isDirty: false,
        forceAllowed: false,
        expectedAction: "cannot_update",
      },
      // Reguła 5: Brak zdalnego repozytorium -> Nie można pobrać aktualizacji upstream
      {
        isGit: true,
        hasRemote: false,
        updateAvailable: true,
        isDirty: false,
        forceAllowed: false,
        expectedAction: "cannot_update",
      },
    ];

    const evaluateDecision = (row: DecisionRow) => {
      if (!row.updateAvailable || !row.hasRemote) return "cannot_update";
      if (row.isDirty && !row.forceAllowed) return "prompt_dirty_confirmation";
      return "allow_update";
    };

    decisionTable.forEach((row, idx) => {
      it(`Weryfikacja reguły decyzyjnej #${idx + 1} (${row.expectedAction})`, () => {
        expect(evaluateDecision(row)).toBe(row.expectedAction);
      });
    });
  });

  describe("Klasy Równoważności i Wartości Brzegowe Wersji (Equivalence Partitioning & Boundary Values)", () => {
    it("Klasa Prawidłowa: Wersje SemVer (Major.Minor.Patch)", () => {
      expect(formatSkillVersion("1.0.0", "en")).toBe("v1.0.0");
      expect(formatSkillVersion("0.1.0", "en")).toBe("v0.1.0");
      expect(formatSkillVersion("2.14.99", "en")).toBe("v2.14.99");
    });

    it("Wartości Brzegowe: Wersje minimalne i ekstremalne", () => {
      expect(formatSkillVersion("0.0.0", "en")).toBe("v0.0.0");
      expect(formatSkillVersion("0.0.1", "en")).toBe("v0.0.1");
      expect(formatSkillVersion("999999.999999.999999", "en")).toBe(
        "v999999.999999.999999",
      );
    });

    it("Klasa Wersji z prefiksem 'v'", () => {
      expect(formatSkillVersion("v1.0.0", "en")).toBe("v1.0.0");
      expect(formatSkillVersion("v0.37.1", "en")).toBe("v0.37.1");
    });

    it("Klasa Pre-release i Build Metadata", () => {
      expect(formatSkillVersion("1.0.0-alpha.1", "en")).toBe("v1.0.0-alpha.1");
      expect(formatSkillVersion("2.0.0-rc.3", "en")).toBe("v2.0.0-rc.3");
    });

    it("Klasa Commit SHA (krótki i pełny)", () => {
      expect(formatSkillVersion("7f8a9b1", "en")).toBe("7f8a9b1");
      expect(
        formatSkillVersion("a1b2c3d4e5f607182930415263748596a7b8c9d0", "en"),
      ).toBe("a1b2c3d4e5f607182930415263748596a7b8c9d0");
    });

    it("Wartości Brzegowe Puste i Nieprawidłowe", () => {
      expect(formatSkillVersion("", "en")).toBe("Unknown version");
      expect(formatSkillVersion(null, "en")).toBe("Unknown version");
      expect(formatSkillVersion(undefined, "en")).toBe("Unknown version");
      expect(formatSkillVersion("   ", "en")).toBe("Unknown version");
      expect(formatSkillVersion("unknown", "pl")).toBe("Nieznana wersja");
    });
  });

  describe("Tablica Źródeł Śledzenia (hasUpdateSource)", () => {
    it("zwraca true dla skilla z niepustym remoteUrl", () => {
      const gitSkill: SkillMetadata = {
        id: "s1",
        name: "test",
        description: "",
        currentVersion: "1.0.0",
        latestVersion: null,
        author: "",
        path: "/path",
        isGitRepo: true,
        remoteUrl: "https://github.com/foo/bar",
        branchOrTag: "main",
        agentScope: "global",
        status: "up_to_date",
        updateAvailable: false,
        changelog: null,
        dependencies: [],
        permissions: [],
        lastChecked: new Date().toISOString(),
      };
      expect(hasUpdateSource(gitSkill)).toBe(true);
    });

    it("zwraca false dla lokalnego skilla bez remoteUrl", () => {
      const localOnly: SkillMetadata = {
        id: "s2",
        name: "test-local",
        description: "",
        currentVersion: "1.0.0",
        latestVersion: null,
        author: "",
        path: "/path",
        isGitRepo: false,
        remoteUrl: null,
        branchOrTag: null,
        agentScope: "global",
        status: "up_to_date",
        updateAvailable: false,
        changelog: null,
        dependencies: [],
        permissions: [],
        lastChecked: new Date().toISOString(),
      };
      expect(hasUpdateSource(localOnly)).toBe(false);
    });
  });
});
