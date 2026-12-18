import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SkillDetailModal } from "./SkillDetailModal";
import { useSkillStore } from "../store/useSkillStore";
import { api } from "../lib/ipc";
import type { SkillMetadata } from "../types/skillsync";

vi.mock("../lib/ipc", () => ({
  api: {
    getBackups: vi.fn(),
    openInEditor: vi.fn(),
    openUrl: vi.fn(),
  },
}));

const testSkill: SkillMetadata = {
  id: "skill-seo-audit",
  name: "seo-audit",
  displayName: "SEO Audit Pro",
  description: "Complete technical and on-page SEO analyzer",
  currentVersion: "2.0.0",
  latestVersion: "2.3.1",
  author: "AgriciDaniel",
  path: "/home/user/.claude/skills/seo-audit",
  isGitRepo: true,
  remoteUrl: "https://github.com/AgriciDaniel/claude-seo",
  branchOrTag: "main",
  agentScope: "claude",
  status: "update_available",
  updateAvailable: true,
  changelog: "## v2.3.1\n- Bug fixes and optimizations",
  dependencies: ["python>=3.10"],
  permissions: ["network:outbound"],
  installedLocations: ["/home/user/.claude/skills/seo-audit"],
  lastChecked: new Date().toISOString(),
};

describe("src/components/SkillDetailModal", () => {
  const closeDetailMock = vi.fn();
  const updateSkillMock = vi.fn();
  const rollbackSkillMock = vi.fn();
  const checkoutCustomVersionMock = vi.fn();
  const setBranchOverrideMock = vi.fn();
  const setRepositoryOverrideMock = vi.fn();
  const removeSkillMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getBackups).mockResolvedValue([
      {
        snapshotId: "snap-123",
        skillId: testSkill.id,
        createdAt: "2026-03-01T12:00:00Z",
        backupFilePath: "/backups/snap-123.tar.gz",
        originalVersion: "2.0.0",
      },
    ]);

    useSkillStore.setState({
      selectedSkill: testSkill,
      isDetailOpen: true,
      closeDetail: closeDetailMock,
      updateSkill: updateSkillMock,
      rollbackSkill: rollbackSkillMock,
      checkoutCustomVersion: checkoutCustomVersionMock,
      setBranchOverride: setBranchOverrideMock,
      setRepositoryOverride: setRepositoryOverrideMock,
      removeSkill: removeSkillMock,
      language: "en",
      error: null,
    });
  });

  it("does not render when isDetailOpen is false", () => {
    useSkillStore.setState({ isDetailOpen: false });
    const { container } = render(<SkillDetailModal />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders modal with skill title, path, versions, and author", async () => {
    render(<SkillDetailModal />);
    expect(screen.getByText("SEO Audit Pro")).toBeInTheDocument();
    expect(screen.getAllByText(testSkill.path).length).toBeGreaterThan(0);
    expect(screen.getByText("AgriciDaniel")).toBeInTheDocument();
  });

  it("copies path to clipboard when copy button is clicked", async () => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });

    render(<SkillDetailModal />);
    const copyBtn = screen.getByRole("button", { name: /^Copy$/i });
    fireEvent.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(testSkill.path);
  });

  it("calls updateSkill when clicking update button in modal", () => {
    render(<SkillDetailModal />);
    const updateBtn = screen.getByRole("button", {
      name: /Update to v2\.3\.1/i,
    });
    fireEvent.click(updateBtn);
    expect(updateSkillMock).toHaveBeenCalledWith(testSkill.id);
  });

  it("calls closeDetail when clicking close button", () => {
    render(<SkillDetailModal />);
    const closeBtn = screen.getByRole("button", { name: /^Close$/i });
    fireEvent.click(closeBtn);
    expect(closeDetailMock).toHaveBeenCalled();
  });

  it("allows installing a custom version tag", async () => {
    const user = userEvent.setup();
    render(<SkillDetailModal />);

    const customInput = screen.getByPlaceholderText(/e\.g\. v1\.5\.0/i);
    await user.type(customInput, "v2.2.0");

    const checkoutBtn = screen.getByRole("button", {
      name: /Install Version/i,
    });
    fireEvent.click(checkoutBtn);

    expect(checkoutCustomVersionMock).toHaveBeenCalledWith(
      testSkill.id,
      "v2.2.0",
    );
  });

  it("triggers rollback when confirmed", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<SkillDetailModal />);

    const restoreBtn = await screen.findByRole("button", { name: /Restore/i });
    fireEvent.click(restoreBtn);

    expect(rollbackSkillMock).toHaveBeenCalledWith(testSkill.id, "snap-123");
  });

  it("opens repository URL when remote button is clicked", () => {
    render(<SkillDetailModal />);
    const remoteLink = screen.getByText(
      /github\.com\/AgriciDaniel\/claude-seo/i,
    );
    fireEvent.click(remoteLink);
    expect(api.openUrl).toHaveBeenCalledWith(testSkill.remoteUrl);
  });

  it("opens folder in editor when Open Folder button is clicked", () => {
    render(<SkillDetailModal />);
    const openBtn = screen.getByRole("button", { name: /Open Folder/i });
    fireEvent.click(openBtn);
    expect(api.openInEditor).toHaveBeenCalledWith(testSkill.path);
  });

  it("saves repository override and branch override inputs", async () => {
    const user = userEvent.setup();
    render(<SkillDetailModal />);

    const repoInput = screen.getByPlaceholderText(
      /https:\/\/github\.com\/PrefectHQ\/fastmcp/i,
    );
    await user.clear(repoInput);
    await user.type(repoInput, "https://github.com/custom/repo");

    const saveRepoBtns = screen.getAllByRole("button", { name: /^Zapisz$/i });
    fireEvent.click(saveRepoBtns[0]);
    expect(setRepositoryOverrideMock).toHaveBeenCalledWith(
      testSkill.id,
      "https://github.com/custom/repo",
    );

    const branchInput = screen.getByPlaceholderText(
      /np\. main, develop, next/i,
    );
    await user.clear(branchInput);
    await user.type(branchInput, "develop");

    fireEvent.click(saveRepoBtns[1]);
    expect(setBranchOverrideMock).toHaveBeenCalledWith(testSkill.id, "develop");
  });
});
