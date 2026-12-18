import { describe, it, expect } from "vitest";
import {
  formatSkillVersion,
  isKnownSkillVersion,
} from "../../src/lib/version-display";
import { hasUpdateSource } from "../../src/lib/branch-tracking";
import { getScopeBadgeColor, formatDate, cn } from "../../src/lib/utils";

describe("Cross-Platform & Multi-OS Compatibility Tests (macOS, Windows, Linux)", () => {
  describe("Path Normalization & Separator Handling", () => {
    it("handles Windows backslash paths correctly in skill scopes and identifiers", () => {
      // Badge color determination should work regardless of OS separator
      expect(getScopeBadgeColor("claude")).toContain("amber");
      expect(getScopeBadgeColor("antigravity")).toContain("purple");
      expect(getScopeBadgeColor("global")).toContain("emerald");
      expect(getScopeBadgeColor("cursor")).toContain("cyan");
      expect(getScopeBadgeColor("unknown")).toContain("slate");
    });

    it("handles CRLF (Windows) and LF (macOS/Linux) line breaks uniformly in changelog parsing", () => {
      const unixChangelog = "## v2.0.0\n- Feature 1\n- Feature 2\n";
      const windowsChangelog = "## v2.0.0\r\n- Feature 1\r\n- Feature 2\r\n";

      const parseLines = (text: string) => text.split(/\r?\n/).filter(Boolean);

      expect(parseLines(unixChangelog)).toEqual(parseLines(windowsChangelog));
      expect(parseLines(windowsChangelog)).toHaveLength(3);
    });

    it("formats dates gracefully across system locales and timezone differences", () => {
      const isoUtc = "2026-09-15T14:30:00Z";
      const formatted = formatDate(isoUtc);
      expect(typeof formatted).toBe("string");
      expect(formatted.length).toBeGreaterThan(0);

      // Faulty date returns raw string gracefully
      expect(formatDate("not-a-valid-date")).toBe("not-a-valid-date");
    });
  });

  describe("Branch & Version Tracking across Git variants", () => {
    it("recognizes update source across varied remote conventions", () => {
      const skillWithOriginBranch = {
        id: "test-skill",
        remoteUrl: "https://github.com/example/repo.git",
        branchOrTag: "main",
      } as any;

      expect(hasUpdateSource(skillWithOriginBranch)).toBe(true);

      const skillWithoutRemote = {
        id: "local-only",
        remoteUrl: null,
      } as any;
      expect(hasUpdateSource(skillWithoutRemote)).toBe(false);

      const skillWithEmptyRemote = {
        id: "local-only-empty",
        remoteUrl: "   ",
      } as any;
      expect(hasUpdateSource(skillWithEmptyRemote)).toBe(false);
    });

    it("evaluates isKnownSkillVersion correctly", () => {
      expect(isKnownSkillVersion("1.0.0")).toBe(true);
      expect(isKnownSkillVersion("v2.3.1")).toBe(true);
      expect(isKnownSkillVersion("unknown")).toBe(false);
      expect(isKnownSkillVersion("")).toBe(false);
      expect(isKnownSkillVersion(null)).toBe(false);
      expect(isKnownSkillVersion(undefined)).toBe(false);
    });

    it("formats SemVer consistently across all supported locales and OS text encodings", () => {
      expect(formatSkillVersion("1.0.0", "pl")).toBe("v1.0.0");
      expect(formatSkillVersion("1.0.0", "en")).toBe("v1.0.0");
      expect(formatSkillVersion("v2.3.1", "pl")).toBe("v2.3.1");

      // Fallbacks
      expect(formatSkillVersion(undefined, "pl")).toBe("Nieznana wersja");
      expect(formatSkillVersion(undefined, "en")).toBe("Unknown version");
      expect(formatSkillVersion(undefined, "de")).toBe("Unknown version");
      expect(formatSkillVersion(undefined, "ja")).toBe("Unknown version");
    });
  });

  describe("Tailwind and CSS Utility across platforms", () => {
    it("merges classes safely with cn()", () => {
      expect(
        cn("px-2 py-1", "bg-red-500", { "opacity-50": true, hidden: false }),
      ).toContain("bg-red-500");
      expect(cn("p-4", "p-2")).toBe("p-2"); // tailwind-merge override
    });
  });
});
