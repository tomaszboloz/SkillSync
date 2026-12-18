import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AppUpdateFooter } from "./AppUpdateFooter";
import { useSkillStore } from "../store/useSkillStore";

describe("src/components/AppUpdateFooter", () => {
  const checkAppUpdateMock = vi.fn();
  const installAppUpdateMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSkillStore.setState({
      checkAppUpdate: checkAppUpdateMock,
      installAppUpdate: installAppUpdateMock,
      isCheckingAppUpdate: false,
      appUpdate: null,
      appUpdateError: null,
      appUpdateProgress: {
        phase: "idle",
        downloadedBytes: 0,
        contentLength: null,
      },
      language: "en",
    });
  });

  it("renders footer with status when no update is checked", () => {
    render(<AppUpdateFooter />);
    expect(screen.getByText(/SkillSync updates/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Version has not been checked yet/i),
    ).toBeInTheDocument();
  });

  it("calls checkAppUpdate when clicking check button", () => {
    render(<AppUpdateFooter />);
    const checkBtn = screen.getByRole("button", { name: /Check now/i });
    fireEvent.click(checkBtn);
    expect(checkAppUpdateMock).toHaveBeenCalled();
  });

  it("renders update available notice and download button", () => {
    useSkillStore.setState({
      appUpdate: {
        currentVersion: "1.4.0",
        latestVersion: "1.4.5",
        updateAvailable: true,
        releaseUrl: "https://example.com/release",
      },
    });
    render(<AppUpdateFooter />);

    expect(screen.getByText(/Version available: v1.4.5/i)).toBeInTheDocument();
    const downloadBtn = screen.getByRole("button", {
      name: /Download and install/i,
    });
    fireEvent.click(downloadBtn);
    expect(installAppUpdateMock).toHaveBeenCalled();
  });

  it("renders progress percentage while downloading", () => {
    useSkillStore.setState({
      appUpdateProgress: {
        phase: "downloading",
        downloadedBytes: 50,
        contentLength: 100,
      },
    });
    render(<AppUpdateFooter />);
    expect(screen.getByText(/Downloading update: 50%/i)).toBeInTheDocument();
  });

  it("renders Polish copy when language is pl", () => {
    useSkillStore.setState({ language: "pl" });
    render(<AppUpdateFooter />);
    expect(screen.getByText(/Aktualizacje SkillSync/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sprawdź teraz/i }),
    ).toBeInTheDocument();
  });
});
