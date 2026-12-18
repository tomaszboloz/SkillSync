import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTranslation } from "./useTranslation";
import { useSkillStore } from "../store/useSkillStore";
import { supportedLanguages, translations } from "./index";

describe("src/i18n/useTranslation", () => {
  beforeEach(() => {
    act(() => {
      useSkillStore.getState().setLanguage("en");
    });
  });

  it("provides default English translations initially", () => {
    const { result } = renderHook(() => useTranslation());
    expect(result.current.language).toBe("en");
    expect(result.current.t.appName).toBe("SkillSync");
    expect(result.current.t("appName")).toBe("SkillSync");
  });

  it("updates translations when setLanguage is called", () => {
    const { result } = renderHook(() => useTranslation());

    act(() => {
      result.current.setLanguage("pl");
    });

    expect(result.current.language).toBe("pl");
    expect(result.current.t("statusUpToDate")).toBe("Zaktualizowane");
  });

  it("supports accessing translations via property access or function call", () => {
    const { result } = renderHook(() => useTranslation());

    act(() => {
      result.current.setLanguage("de");
    });

    expect(result.current.t("statusUpToDate")).toBe(
      translations.de.statusUpToDate,
    );
    expect(result.current.t.statusUpToDate).toBe(
      translations.de.statusUpToDate,
    );
  });

  it("falls back to English when language is not in dictionary", () => {
    renderHook(() => useTranslation());

    act(() => {
      (useSkillStore.getState() as unknown as { language: string }).language =
        "non_existent_lang";
    });

    // Re-render
    const { result: fallbackResult } = renderHook(() => useTranslation());
    expect(fallbackResult.current.t("appName")).toBe("SkillSync");
  });

  it("falls back to key when translation key is unknown", () => {
    const { result } = renderHook(() => useTranslation());
    const unknownKey = "non_existent_key" as unknown as Parameters<
      typeof result.current.t
    >[0];
    expect(result.current.t(unknownKey)).toBe("non_existent_key");
  });

  it("includes all 7 supported languages with correct flags", () => {
    expect(supportedLanguages.length).toBe(7);
    const codes = supportedLanguages.map((l) => l.code);
    expect(codes).toContain("pl");
    expect(codes).toContain("en");
    expect(codes).toContain("de");
    expect(codes).toContain("es");
    expect(codes).toContain("fr");
    expect(codes).toContain("ja");
    expect(codes).toContain("zh");
  });
});
