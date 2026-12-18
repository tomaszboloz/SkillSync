import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Navbar } from "./Navbar";
import { useSkillStore } from "../store/useSkillStore";
import type { SkillMetadata } from "../types/skillsync";

const mockSkill: SkillMetadata = {
  id: "skill-test-1",
  name: "test-skill",
  description: "Description",
  currentVersion: "1.0.0",
  latestVersion: "1.1.0",
  author: "Author",
  path: "/path/to/skill",
  isGitRepo: true,
  remoteUrl: "https://github.com/foo/bar",
  branchOrTag: "main",
  agentScope: "claude",
  status: "update_available",
  updateAvailable: true,
  changelog: null,
  dependencies: [],
  permissions: [],
  lastChecked: new Date().toISOString(),
};

describe("src/components/Navbar", () => {
  beforeEach(() => {
    useSkillStore.setState({
      skills: [mockSkill],
      searchQuery: "",
      selectedScope: "all",
      statusFilter: "all",
      itemTypeFilter: "all",
      branchFilter: "all",
      isScanning: false,
      batchUpdating: false,
      theme: "dark",
      language: "en",
    });
  });

  it("renders brand title and search input", () => {
    render(<Navbar />);
    expect(screen.getByText("SkillSync")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search skills/i)).toBeInTheDocument();
  });

  it("typing into search updates store searchQuery and clear button clears it", async () => {
    const user = userEvent.setup();
    render(<Navbar />);
    const input = screen.getByPlaceholderText(/Search skills/i);

    await user.type(input, "web-search");
    expect(useSkillStore.getState().searchQuery).toBe("web-search");

    const clearBtn = screen.getByText("✕");
    await user.click(clearBtn);
    expect(useSkillStore.getState().searchQuery).toBe("");
  });

  it("clicking rescan button calls fetchSkills", async () => {
    const fetchSpy = vi.fn();
    useSkillStore.setState({ fetchSkills: fetchSpy });
    render(<Navbar />);

    const rescanBtn = screen.getByRole("button", { name: /Rescan/i });
    fireEvent.click(rescanBtn);
    expect(fetchSpy).toHaveBeenCalledWith(true);
  });

  it("clicking update all button triggers batchUpdateAll", async () => {
    const batchSpy = vi.fn();
    useSkillStore.setState({ batchUpdateAll: batchSpy });
    render(<Navbar />);

    const updateAllBtn = screen.getByRole("button", { name: /Update All/i });
    fireEvent.click(updateAllBtn);
    expect(batchSpy).toHaveBeenCalled();
  });

  it("clicking settings button opens settings modal", async () => {
    const openSettingsSpy = vi.fn();
    useSkillStore.setState({ openSettings: openSettingsSpy });
    render(<Navbar />);

    const settingsBtn = screen.getByTitle(/Settings/i);
    fireEvent.click(settingsBtn);
    expect(openSettingsSpy).toHaveBeenCalled();
  });

  it("toggling theme switches theme in store", () => {
    render(<Navbar />);
    const themeBtn = screen.getByTitle(/Crisp Light/i);
    fireEvent.click(themeBtn);
    expect(useSkillStore.getState().theme).toBe("light");
  });

  it("allows selecting different scope filters", () => {
    render(<Navbar />);
    const claudeTab = screen.getByRole("button", { name: /Claude Code/i });
    fireEvent.click(claudeTab);
    expect(useSkillStore.getState().selectedScope).toBe("claude");
  });

  it("allows selecting status filters", () => {
    render(<Navbar />);
    const updatesTab = screen.getByRole("button", { name: /Updates/i });
    fireEvent.click(updatesTab);
    expect(useSkillStore.getState().statusFilter).toBe("updates");
  });

  it("opens language menu and switches language", async () => {
    render(<Navbar />);
    const langBtn = screen.getByTitle(/Language/i);
    fireEvent.click(langBtn);

    const plOption = screen.getByText("Polski");
    fireEvent.click(plOption);
    expect(useSkillStore.getState().language).toBe("pl");
  });

  it("handles keyboard shortcuts (Cmd/Ctrl + R, Cmd/Ctrl + U, Cmd/Ctrl + ,)", () => {
    const fetchSpy = vi.fn();
    const batchSpy = vi.fn();
    const settingsSpy = vi.fn();

    useSkillStore.setState({
      fetchSkills: fetchSpy,
      batchUpdateAll: batchSpy,
      openSettings: settingsSpy,
    });

    render(<Navbar />);

    fireEvent.keyDown(window, { key: "r", metaKey: true, ctrlKey: true });
    expect(fetchSpy).toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "u", metaKey: true, ctrlKey: true });
    expect(batchSpy).toHaveBeenCalled();

    fireEvent.keyDown(window, { key: ",", metaKey: true, ctrlKey: true });
    expect(settingsSpy).toHaveBeenCalled();
  });
});
