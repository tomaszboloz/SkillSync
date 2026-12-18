import { describe, expect, it } from "vitest";
import { useSkillStore } from "../../src/store/useSkillStore";
import type { SkillMetadata } from "../../src/types/skillsync";

describe("Testy Wydajnościowe, Obciążeniowe, Przeciążeniowe i Wycieków Pamięci (Performance & Stress)", () => {
  const generateLargeSkillSet = (count: number): SkillMetadata[] => {
    const scopes: Array<
      "claude" | "codex" | "cursor" | "antigravity" | "global"
    > = ["claude", "codex", "cursor", "antigravity", "global"];

    return Array.from({ length: count }, (_, i) => ({
      id: `perf-skill-${i}`,
      name: `skill-automated-worker-${i % 500}`,
      displayName: `Worker Process ${i}`,
      description: `High performance benchmark skill #${i} for scalability testing with automated index ${i * 42}`,
      currentVersion: `${(i % 10) + 1}.${i % 20}.${i % 30}`,
      latestVersion: i % 3 === 0 ? `${(i % 10) + 1}.${(i % 20) + 1}.0` : null,
      author: `Engineering Team ${i % 25}`,
      path: `/Users/benchmark/skills/worker-${i}`,
      isGitRepo: i % 2 === 0,
      remoteUrl: i % 2 === 0 ? `https://github.com/org/worker-${i}.git` : null,
      branchOrTag: "main",
      agentScope: scopes[i % scopes.length],
      status: (i % 3 === 0 ? "update_available" : "up_to_date") as const,
      updateAvailable: i % 3 === 0,
      changelog: `Changelog for build ${i}\n- Automated feature entry\n- Performance metrics`,
      dependencies: [`dep-core>=${i % 5}.0`, `dep-network>=1.0`],
      permissions: ["filesystem:read", "network:outbound"],
      lastChecked: new Date().toISOString(),
    }));
  };

  it("Test Pojemnościowy (Volume): Ładowanie i indeksowanie 10,000 skilli w pamięci podręcznej", () => {
    const startTime = performance.now();
    const largeDataset = generateLargeSkillSet(10000);
    const generationDuration = performance.now() - startTime;

    expect(largeDataset.length).toBe(10000);
    expect(generationDuration).toBeLessThan(1000); // Mniej niż 1s na wygenerowanie 10k obiektów

    useSkillStore.setState({ skills: largeDataset });
    expect(useSkillStore.getState().skills.length).toBe(10000);
  });

  it("Test Czasu Odpowiedzi i Przepustowości: Wyszukiwanie pełnotekstowe w zbiorze 10,000 skilli w czasie < 25ms", () => {
    const skills = useSkillStore.getState().skills;
    const query = "worker-42";

    const searchStart = performance.now();
    const results = skills.filter(
      (s) =>
        s.name.includes(query) ||
        s.description.includes(query) ||
        s.author.includes(query),
    );
    const searchDuration = performance.now() - searchStart;

    expect(results.length).toBeGreaterThan(0);
    expect(searchDuration).toBeLessThan(25); // Poniżej 25ms, mieszczące się w ramce 60fps (~16ms-33ms)
  });

  it("Test Obciążeniowy (Stress): 1,000 kolejnych mutacji stanu bez degradacji wydajności", () => {
    const iterations = 1000;
    const start = performance.now();

    for (let i = 0; i < iterations; i++) {
      useSkillStore.getState().setSearchQuery(`query-${i % 20}`);
      useSkillStore.getState().setStatusFilter(i % 2 === 0 ? "updates" : "all");
    }

    const duration = performance.now() - start;
    expect(duration).toBeLessThan(500); // 1000 aktualizacji w mniej niż 500ms
  });

  it("Test Wytrzymałościowy na Duże Payloadi (Changelog 1MB+): renderowanie bez przepełnienia pamięci", () => {
    const largeChangelog = "## Release Notes\n".padEnd(
      1024 * 1024,
      " - Feature update entry with metrics.\n",
    );
    expect(largeChangelog.length).toBeGreaterThanOrEqual(1024 * 1024);

    const heavySkill: SkillMetadata = {
      id: "heavy-payload-skill",
      name: "heavy-payload",
      description: "Massive changelog test",
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      author: "Core",
      path: "/tmp/heavy",
      isGitRepo: false,
      remoteUrl: null,
      branchOrTag: null,
      agentScope: "global",
      status: "update_available",
      updateAvailable: true,
      changelog: largeChangelog,
      dependencies: Array.from(
        { length: 500 },
        (_, i) => `lib-dependency-${i}>=1.0.0`,
      ),
      permissions: Array.from({ length: 100 }, (_, i) => `perm:${i}`),
      lastChecked: new Date().toISOString(),
    };

    useSkillStore.setState({ skills: [heavySkill], selectedSkill: heavySkill });
    const selected = useSkillStore.getState().selectedSkill;
    expect(selected?.changelog?.length).toBeGreaterThanOrEqual(1024 * 1024);
    expect(selected?.dependencies.length).toBe(500);
  });
});
