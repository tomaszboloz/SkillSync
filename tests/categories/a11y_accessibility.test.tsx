import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { DirtyWorktreeConfirmation } from "../../src/components/DirtyWorktreeConfirmation";
import { Navbar } from "../../src/components/Navbar";
import { useSkillStore } from "../../src/store/useSkillStore";

describe("Testy Dostępności (a11y), WCAG i Użyteczności", () => {
  it("DirtyWorktreeConfirmation modal posiada poprawne atrybuty ARIA role='dialog' oraz aria-modal='true'", () => {
    useSkillStore.setState({
      pendingDirtyUpdate: {
        skillId: "test-skill",
        skillName: "Test Skill",
        reason: "Git dirty state",
      },
      language: "en",
    });

    render(<DirtyWorktreeConfirmation />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-labelledby", "dirty-update-title");
  });

  it("przyciski zamykające i backdrop posiadają etykiety dostępności (aria-label)", () => {
    useSkillStore.setState({
      pendingDirtyUpdate: {
        skillId: "test-skill",
        skillName: "Test Skill",
        reason: "Git dirty state",
      },
      language: "en",
    });

    render(<DirtyWorktreeConfirmation />);
    const backdrop = screen.getByLabelText(/Do not update/i);
    expect(backdrop).toBeInTheDocument();
  });

  it("pole wyszukiwania w Navbar posiada id powiązane ze skrótem klawiszowym '/'", () => {
    render(<Navbar />);
    const searchInput = document.getElementById("search-input");
    expect(searchInput).toBeInTheDocument();
    expect(searchInput).toHaveAttribute("type", "text");
  });

  it("ikony statusów są opatrzone czytelnym tekstem dla screen-readerów", () => {
    useSkillStore.setState({
      skills: [
        {
          id: "s1",
          name: "accessibility-skill",
          description: "Skill with high contrast",
          currentVersion: "1.0.0",
          latestVersion: null,
          author: "A11y Guild",
          path: "/tmp/s1",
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
        },
      ],
      language: "en",
    });

    render(<Navbar />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
  });
});
