import { describe, expect, it } from "vitest";
import { cn, formatDate, getScopeBadgeColor } from "./utils";

describe("src/lib/utils", () => {
  describe("cn (tailwind merge & clsx)", () => {
    it("merges simple class names", () => {
      expect(cn("px-2", "py-1")).toBe("px-2 py-1");
    });

    it("resolves conflicting tailwind classes correctly", () => {
      expect(cn("px-2", "px-4")).toBe("px-4");
      expect(cn("text-red-500", "text-blue-500")).toBe("text-blue-500");
    });

    it("handles conditional, falsy, and null values", () => {
      const isHidden = false;
      expect(
        cn("base", isHidden && "hidden", null, undefined, 0, "active"),
      ).toBe("base active");
    });

    it("handles array and object syntax", () => {
      expect(
        cn(["btn", "btn-primary"], { "opacity-50": true, hidden: false }),
      ).toBe("btn btn-primary opacity-50");
    });
  });

  describe("formatDate", () => {
    it("formats a valid ISO date string correctly", () => {
      const iso = "2026-03-15T14:30:00Z";
      const formatted = formatDate(iso);
      expect(typeof formatted).toBe("string");
      expect(formatted).toContain("Mar");
      expect(formatted).toContain("15");
    });

    it("returns original string when given an invalid date", () => {
      const invalid = "not-a-valid-date";
      expect(formatDate(invalid)).toBe(invalid);
    });

    it("handles edge cases gracefully", () => {
      expect(formatDate("")).toBe("");
      expect(formatDate("2026-00-99")).toBe("2026-00-99");
    });
  });

  describe("getScopeBadgeColor", () => {
    it("returns emerald styling for codex and global scopes", () => {
      expect(getScopeBadgeColor("codex")).toBe(
        "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      );
      expect(getScopeBadgeColor("global")).toBe(
        "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      );
    });

    it("returns amber styling for claude scope", () => {
      expect(getScopeBadgeColor("claude")).toBe(
        "bg-amber-500/15 text-amber-400 border-amber-500/30",
      );
    });

    it("returns cyan styling for cursor scope", () => {
      expect(getScopeBadgeColor("cursor")).toBe(
        "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
      );
    });

    it("returns purple styling for antigravity scope", () => {
      expect(getScopeBadgeColor("antigravity")).toBe(
        "bg-purple-500/15 text-purple-400 border-purple-500/30",
      );
    });

    it("returns slate default styling for unknown scopes", () => {
      expect(getScopeBadgeColor("unknown-agent")).toBe(
        "bg-slate-500/15 text-slate-400 border-slate-500/30",
      );
      expect(getScopeBadgeColor("custom_tool")).toBe(
        "bg-slate-500/15 text-slate-400 border-slate-500/30",
      );
      expect(getScopeBadgeColor("")).toBe(
        "bg-slate-500/15 text-slate-400 border-slate-500/30",
      );
    });

    it("handles case-insensitivity across all variants", () => {
      expect(getScopeBadgeColor("CLAUDE")).toBe(getScopeBadgeColor("claude"));
      expect(getScopeBadgeColor("Cursor")).toBe(getScopeBadgeColor("cursor"));
      expect(getScopeBadgeColor("AntiGravity")).toBe(
        getScopeBadgeColor("antigravity"),
      );
      expect(getScopeBadgeColor("GLOBAL")).toBe(getScopeBadgeColor("global"));
    });
  });
});
