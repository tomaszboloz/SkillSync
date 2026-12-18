import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { UpdateCenterModal } from "./UpdateCenterModal";
import { useSkillStore } from "../store/useSkillStore";
import type { SkillMetadata } from "../types/skillsync";

const mockSkills: SkillMetadata[] = [
  {
    id: "skill-1",
    name: "seo-audit",
    description: "SEO description",
    currentVersion: "2.0.0",
    latestVersion: "2.3.1",
    author: "AgriciDaniel",
    path: "/path/to/seo",
    isGitRepo: true,
    remoteUrl: "https://github.com/AgriciDaniel/claude-seo",
    branchOrTag: "main",
    agentScope: "claude",
    status: "update_available",
    updateAvailable: true,
    changelog: null,
    dependencies: [],
    permissions: [],
    lastChecked: new Date().toISOString(),
  },
  {
    id: "skill-2",
    name: "clean-code",
    description: "Clean description",
    currentVersion: "1.0.0",
    latestVersion: "1.0.0",
    author: "Clean Team",
    path: "/path/to/clean",
    isGitRepo: false,
    remoteUrl: null,
    branchOrTag: null,
    agentScope: "codex",
    status: "up_to_date",
    updateAvailable: false,
    changelog: null,
    dependencies: [],
    permissions: [],
    lastChecked: new Date().toISOString(),
  },
];

describe("src/components/UpdateCenterModal", () => {
  const closeUpdateCenterMock = vi.fn();
  const batchUpdateAllMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSkillStore.setState({
      isUpdateCenterOpen: true,
      closeUpdateCenter: closeUpdateCenterMock,
      batchUpdateAll: batchUpdateAllMock,
      skills: mockSkills,
      batchUpdating: false,
      batchProgress: { total: 0, completed: 0 },
      language: "en",
    });
  });

  it("returns null when isUpdateCenterOpen is false", () => {
    useSkillStore.setState({ isUpdateCenterOpen: false });
    const { container } = render(<UpdateCenterModal />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders modal header and skills requiring updates", () => {
    render(<UpdateCenterModal />);
    expect(screen.getByText(/Update Center/i)).toBeInTheDocument();
    expect(screen.getByText("seo-audit")).toBeInTheDocument();
  });

  it("shows progress bar when batchUpdating is active", () => {
    useSkillStore.setState({
      batchUpdating: true,
      batchProgress: { total: 2, completed: 1, currentItem: "seo-audit" },
    });
    render(<UpdateCenterModal />);
    expect(screen.getByText(/50%/)).toBeInTheDocument();
    expect(screen.getByText(/Batch update in progress/i)).toBeInTheDocument();
  });

  it("calls batchUpdateAll when clicking update all button", () => {
    render(<UpdateCenterModal />);
    const updateAllBtn = screen.getByRole("button", { name: /Update All/i });
    fireEvent.click(updateAllBtn);
    expect(batchUpdateAllMock).toHaveBeenCalled();
  });

  it("calls closeUpdateCenter when clicking close button", () => {
    render(<UpdateCenterModal />);
    const closeBtn = screen.getByRole("button", { name: "" }); // icon button in header
    fireEvent.click(closeBtn);
    expect(closeUpdateCenterMock).toHaveBeenCalled();
  });
});
