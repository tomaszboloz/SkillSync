import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SkillCard } from "./SkillCard";
import { useSkillStore } from "../store/useSkillStore";
import { api } from "../lib/ipc";
import type { SkillMetadata } from "../types/skillsync";

vi.mock("../lib/ipc", () => ({
  api: {
    openUrl: vi.fn(),
  },
}));

const baseSkill: SkillMetadata = {
  id: "skill-1",
  name: "agent-browser",
  displayName: "Agent Browser",
  description: "Web automation browser for AI agents",
  currentVersion: "0.33.2",
  latestVersion: "0.37.1",
  author: "Vercel",
  path: "/path/to/agent-browser",
  isGitRepo: true,
  remoteUrl: "https://github.com/vercel-labs/agent-browser",
  branchOrTag: "main",
  agentScope: "claude",
  status: "update_available",
  updateAvailable: true,
  compatibility: "Node >= 18",
  updateCompatibility: "SemVer Minor",
  changelog: "New browser features",
  dependencies: [],
  permissions: [],
  installedLocations: ["/loc1", "/loc2"],
  lastChecked: new Date().toISOString(),
};

describe("src/components/SkillCard", () => {
  const openDetailMock = vi.fn();
  const updateSkillMock = vi.fn();
  const checkGitHubUpdateMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSkillStore.setState({
      openDetail: openDetailMock,
      updateSkill: updateSkillMock,
      checkGitHubUpdate: checkGitHubUpdateMock,
      language: "en",
    });
  });

  it("renders skill title, description, and metadata badges", () => {
    render(<SkillCard skill={baseSkill} />);
    expect(screen.getByText("Agent Browser")).toBeInTheDocument();
    expect(screen.getByText(/Web automation browser/)).toBeInTheDocument();
    expect(screen.getByText("claude")).toBeInTheDocument();
    expect(screen.getByText("git")).toBeInTheDocument();
    expect(screen.getByText("📍 2 lok.")).toBeInTheDocument();
  });

  it("renders status badge correctly for update_available", () => {
    render(<SkillCard skill={baseSkill} />);
    expect(screen.getByText(/Update Available/i)).toBeInTheDocument();
  });

  it("renders status badge correctly for up_to_date", () => {
    const upToDate = {
      ...baseSkill,
      updateAvailable: false,
      status: "up_to_date" as const,
    };
    render(<SkillCard skill={upToDate} />);
    expect(screen.getByText(/Up to date/i)).toBeInTheDocument();
  });

  it("renders status badge correctly for error and modified_locally", () => {
    const errSkill = {
      ...baseSkill,
      updateAvailable: false,
      status: "error" as const,
    };
    const { rerender } = render(<SkillCard skill={errSkill} />);
    expect(screen.getByText(/Error/i)).toBeInTheDocument();

    const modifiedSkill = {
      ...baseSkill,
      updateAvailable: false,
      status: "modified_locally" as const,
    };
    rerender(<SkillCard skill={modifiedSkill} />);
    expect(screen.getByText(/Modified/i)).toBeInTheDocument();
  });

  it("renders updating state with spinner", () => {
    const updatingSkill = { ...baseSkill, status: "updating" as const };
    render(<SkillCard skill={updatingSkill} />);
    expect(screen.getAllByText(/Updating/i).length).toBeGreaterThan(0);
  });

  it("clicking the card opens the detail modal", () => {
    render(<SkillCard skill={baseSkill} />);
    fireEvent.click(screen.getByText("Agent Browser"));
    expect(openDetailMock).toHaveBeenCalledWith(baseSkill);
  });

  it("clicking Update button triggers updateSkill", () => {
    render(<SkillCard skill={baseSkill} />);
    const updateBtn = screen.getByRole("button", { name: /^Update$/i });
    fireEvent.click(updateBtn);
    expect(updateSkillMock).toHaveBeenCalledWith(baseSkill.id);
  });

  it("clicking Inspect button opens detail modal", () => {
    render(<SkillCard skill={baseSkill} />);
    const inspectBtn = screen.getByRole("button", { name: /Inspect/i });
    fireEvent.click(inspectBtn);
    expect(openDetailMock).toHaveBeenCalledWith(baseSkill);
  });

  it("clicking GitHub repository button calls api.openUrl", () => {
    render(<SkillCard skill={baseSkill} />);
    const repoBtn = screen.getByTitle(new RegExp(baseSkill.remoteUrl!));
    fireEvent.click(repoBtn);
    expect(api.openUrl).toHaveBeenCalledWith(baseSkill.remoteUrl);
  });

  it("clicking refresh button checks GitHub updates", async () => {
    render(<SkillCard skill={baseSkill} />);
    const checkBtn = screen.getByTitle(/Check GitHub/i);
    fireEvent.click(checkBtn);
    expect(checkGitHubUpdateMock).toHaveBeenCalledWith(baseSkill.id);
  });
});
