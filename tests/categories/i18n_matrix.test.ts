import { describe, expect, it } from "vitest";
import { translations, supportedLanguages } from "../../src/i18n";
import type { Language, Translations } from "../../src/i18n/types";

describe("Testy Internacjonalizacji, Lokalizacji i Kodowania Znaków (i18n / L10n / UTF-8)", () => {
  const baseLocale: Language = "en";
  const baseKeys = Object.keys(
    translations[baseLocale],
  ) as (keyof Translations)[];

  it("wszystkie 7 języków jest zarejestrowanych w supportedLanguages", () => {
    expect(supportedLanguages.length).toBe(7);
    const codes = supportedLanguages.map((l) => l.code);
    expect(codes).toEqual(["pl", "en", "de", "es", "fr", "ja", "zh"]);
  });

  describe("100% Parytet kluczy tłumaczeń (Key Symmetry & Completeness)", () => {
    supportedLanguages.forEach(({ code, label }) => {
      it(`język ${label} (${code}) posiada 100% kluczy ze słownika bazowego (en)`, () => {
        const localeDict = translations[code];
        expect(localeDict).toBeDefined();

        const missingKeys: string[] = [];
        const emptyKeys: string[] = [];

        baseKeys.forEach((key) => {
          if (!(key in localeDict)) {
            missingKeys.push(key);
          } else if (
            typeof localeDict[key] !== "string" ||
            localeDict[key].trim().length === 0
          ) {
            emptyKeys.push(key);
          }
        });

        expect(missingKeys, `Brakujące klucze w ${code}`).toEqual([]);
        expect(emptyKeys, `Puste tłumaczenia w ${code}`).toEqual([]);
      });
    });
  });

  describe("Kodowanie znaków narodowych UTF-8 (Diakrytyki, Akcenty, CJK)", () => {
    it("język polski (pl) poprawnie koduje polskie znaki diakrytyczne (ą, ć, ę, ł, ń, ó, ś, ź, ż)", () => {
      const plDict = translations.pl;
      const allText = Object.values(plDict).join(" ");
      expect(allText).toMatch(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/);
      expect(plDict.restore).toBe("Przywróć");
      expect(plDict.statusUpToDate).toBe("Zaktualizowane");
    });

    it("język niemiecki (de) poprawnie koduje umlauty i eszett (ä, ö, ü, ß)", () => {
      const deDict = translations.de;
      const allText = Object.values(deDict).join(" ");
      expect(allText).toMatch(/[äöüßÄÖÜ]/);
    });

    it("język francuski (fr) poprawnie koduje akcenty i cedillę (é, è, ê, à, ç)", () => {
      const frDict = translations.fr;
      const allText = Object.values(frDict).join(" ");
      expect(allText).toMatch(/[éèêàçÉÈÊÀÇ]/);
    });

    it("język japoński (ja) poprawnie koduje kanji i kana (Hiragana/Katakana)", () => {
      const jaDict = translations.ja;
      const allText = Object.values(jaDict).join(" ");
      expect(allText).toMatch(/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/);
      expect(jaDict.restore).toBe("復元");
    });

    it("język chiński uproszczony (zh) poprawnie koduje znaki Hanzi", () => {
      const zhDict = translations.zh;
      const allText = Object.values(zhDict).join(" ");
      expect(allText).toMatch(/[\u4E00-\u9FAF]/);
      expect(zhDict.restore).toBe("恢复");
    });
  });

  describe("Testy odporności i wartości brzegowych tłumaczeń", () => {
    it("żadne tłumaczenie nie zawiera niezamkniętych tagów HTML", () => {
      Object.entries(translations).forEach(([lang, dict]) => {
        Object.entries(dict).forEach(([key, val]) => {
          const opens = (val.match(/</g) || []).length;
          const closes = (val.match(/>/g) || []).length;
          expect(opens, `Niezamknięty tag w ${lang}.${key}: ${val}`).toBe(
            closes,
          );
        });
      });
    });

    it("żadne tłumaczenie nie zawiera surowych znaków kontrolnych ani null byte", () => {
      Object.entries(translations).forEach(([lang, dict]) => {
        Object.entries(dict).forEach(([key, val]) => {
          expect(val.includes("\0"), `Null byte w ${lang}.${key}`).toBe(false);
          expect(
            val.includes("\uFFFD"),
            `Nieprawidłowy znak UTF-8 (replacement char) w ${lang}.${key}`,
          ).toBe(false);
        });
      });
    });
  });
});
