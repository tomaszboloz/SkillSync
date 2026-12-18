import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SkillList } from "./SkillList";
import { useSkillStore } from "../store/useSkillStore";
import type { SkillMetadata } from "../types/skillsync";

const mockSkills: SkillMetadata[] = [
  {
    id: "skill-1",
    name: "alpha-skill",
    description: "Alpha description",
    currentVersion: "1.0.0",
    latestVersion: "1.0.0",
    author: "Alice",
    path: "/skills/alpha",
    isGitRepo: true,
    remoteUrl: "https://github.com/alice/alpha",
    branchOrTag: "main",
    agentScope: "claude",
    status: "up_to_date",
    updateAvailable: false,
    itemType: "skill",
    changelog: null,
    dependencies: [],
    permissions: [],
    lastChecked: new Date().toISOString(),
  },
  {
    id: "skill-2",
    name: "beta-mcp",
    description: "Beta description",
    currentVersion: "1.0.0",
    latestVersion: "2.0.0",
    author: "Bob",
    path: "/skills/beta",
    isGitRepo: false,
    remoteUrl: null,
    branchOrTag: null,
    agentScope: "codex",
    status: "update_available",
    updateAvailable: true,
    itemType: "mcp",
    changelog: null,
    dependencies: [],
    permissions: [],
    lastChecked: new Date().toISOString(),
  },
];

describe("src/components/SkillList", () => {
  const fetchSkillsMock = vi.fn();
  const openSettingsMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSkillStore.setState({
      skills: mockSkills,
      isLoading: false,
      searchQuery: "",
      selectedScope: "all",
      statusFilter: "all",
      itemTypeFilter: "all",
      branchFilter: "all",
      fetchSkills: fetchSkillsMock,
      openSettings: openSettingsMock,
      language: "en",
    });
  });

  it("renders loading skeletons when isLoading is true", () => {
    useSkillStore.setState({ isLoading: true });
    render(<SkillList />);
    expect(screen.queryByText("alpha-skill")).not.toBeInTheDocument();
  });

  it("renders skills grid when loaded", () => {
    render(<SkillList />);
    expect(screen.getByText("alpha-skill")).toBeInTheDocument();
    expect(screen.getByText("beta-mcp")).toBeInTheDocument();
  });

  it("filters skills by search query matching name, description, or author", () => {
    useSkillStore.setState({ searchQuery: "Alice" });
    const { rerender } = render(<SkillList />);
    expect(screen.getByText("alpha-skill")).toBeInTheDocument();
    expect(screen.queryByText("beta-mcp")).not.toBeInTheDocument();

    useSkillStore.setState({ searchQuery: "Beta" });
    rerender(<SkillList />);
    expect(screen.queryByText("alpha-skill")).not.toBeInTheDocument();
    expect(screen.getByText("beta-mcp")).toBeInTheDocument();
  });

  it("filters skills by scope", () => {
    useSkillStore.setState({ selectedScope: "claude" });
    render(<SkillList />);
    expect(screen.getByText("alpha-skill")).toBeInTheDocument();
    expect(screen.queryByText("beta-mcp")).not.toBeInTheDocument();
  });

  it("filters skills by status (updates vs up_to_date)", () => {
    useSkillStore.setState({ statusFilter: "updates" });
    const { rerender } = render(<SkillList />);
    expect(screen.queryByText("alpha-skill")).not.toBeInTheDocument();
    expect(screen.getByText("beta-mcp")).toBeInTheDocument();

    useSkillStore.setState({ statusFilter: "up_to_date" });
    rerender(<SkillList />);
    expect(screen.getByText("alpha-skill")).toBeInTheDocument();
    expect(screen.queryByText("beta-mcp")).not.toBeInTheDocument();
  });

  it("filters skills by item type (skill vs mcp vs plugin)", () => {
    useSkillStore.setState({ itemTypeFilter: "mcp" });
    render(<SkillList />);
    expect(screen.queryByText("alpha-skill")).not.toBeInTheDocument();
    expect(screen.getByText("beta-mcp")).toBeInTheDocument();
  });

  it("shows empty state when no skills match filters and provides action buttons", () => {
    useSkillStore.setState({ searchQuery: "non-existent-keyword" });
    render(<SkillList />);

    expect(screen.getByText(/No AI skills found/i)).toBeInTheDocument();

    const rescanBtn = screen.getByRole("button", { name: /Rescan now/i });
    fireEvent.click(rescanBtn);
    expect(fetchSkillsMock).toHaveBeenCalledWith(true);

    const configBtn = screen.getByRole("button", { name: /Configure paths/i });
    fireEvent.click(configBtn);
    expect(openSettingsMock).toHaveBeenCalled();
  });
});
