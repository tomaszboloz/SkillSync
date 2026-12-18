import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockListen = vi.fn();
vi.mock("@tauri-apps/api/event", () => ({
  listen: (...args: unknown[]) => mockListen(...args),
}));

vi.mock("./lib/ipc", () => ({
  api: {
    scanSkills: vi.fn().mockResolvedValue([]),
    getConfig: vi.fn().mockResolvedValue({
      general: {
        language: "en",
        launchAtLogin: false,
        minimizeToTray: true,
        showTrayIcon: true,
        checkAppUpdates: false,
      },
      paths: { monitored: [], defaultInstallDirectory: "~" },
      updates: {
        autoCheckFrequency: "every_6_hours",
        autoInstall: "ask",
        concurrencyLimit: 4,
        backupRetentionDays: 14,
        allowPrerelease: false,
        branchOverrides: {},
        repositoryOverrides: {},
      },
      notifications: {
        enabled: true,
        onUpdateFound: true,
        onUpdateSuccess: true,
        onUpdateFailure: true,
        sound: true,
      },
      appearance: {
        theme: "dark",
        accentColor: "violet",
        reducedMotion: false,
        compactView: false,
      },
      advanced: {
        logLevel: "info",
        gitTimeoutSeconds: 30,
        customGitBinary: null,
        cacheTtlMinutes: 5,
      },
    }),
    checkAppUpdate: vi.fn().mockResolvedValue({
      currentVersion: "1.0",
      latestVersion: null,
      updateAvailable: false,
      releaseUrl: "",
    }),
    getAppVersion: vi.fn().mockResolvedValue("1.4.5"),
    getBackups: vi.fn().mockResolvedValue([]),
    openUrl: vi.fn(),
  },
  isTauriEnvironment: vi.fn().mockReturnValue(false),
}));

import App from "./App";
import { useSkillStore } from "./store/useSkillStore";
import { isTauriEnvironment } from "./lib/ipc";
import type { AppConfig } from "./types/skillsync";

describe("src/App", () => {
  const fetchSkillsMock = vi.fn();
  const loadConfigMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockListen.mockReset();
    vi.mocked(isTauriEnvironment).mockReturnValue(false);

    useSkillStore.setState({
      fetchSkills: fetchSkillsMock,
      loadConfig: loadConfigMock,
      skills: [],
      isLoading: false,
      error: null,
      theme: "dark",
      language: "en",
    });
  });

  it("mounts and triggers initial data loading", () => {
    render(<App />);
    expect(fetchSkillsMock).toHaveBeenCalled();
    expect(loadConfigMock).toHaveBeenCalled();
    expect(screen.getByText("SkillSync")).toBeInTheDocument();
  });

  it("displays and dismisses error banner", () => {
    useSkillStore.setState({ error: "Failed to connect to backend daemon" });
    render(<App />);

    expect(
      screen.getByText("Failed to connect to backend daemon"),
    ).toBeInTheDocument();

    const dismissBtn = screen.getByRole("button", { name: "" }); // close button on error banner
    fireEvent.click(dismissBtn);

    expect(useSkillStore.getState().error).toBeNull();
  });

  it("syncs dark/light class with documentElement", () => {
    useSkillStore.setState({ theme: "dark" });
    const { rerender } = render(<App />);
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    useSkillStore.setState({ theme: "light" });
    rerender(<App />);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("triggers checkAppUpdate when checkAppUpdates is enabled in config", async () => {
    const checkAppUpdateMock = vi.fn();
    useSkillStore.setState({
      checkAppUpdate: checkAppUpdateMock,
      config: {
        general: { checkAppUpdates: true },
      } as unknown as AppConfig,
    });
    render(<App />);
    expect(checkAppUpdateMock).toHaveBeenCalled();
  });

  it("subscribes to Tauri scan-result event and cleans up listener on unmount", async () => {
    vi.mocked(isTauriEnvironment).mockReturnValue(true);
    const unlistenMock = vi.fn();
    const listenerRef: {
      current: ((event: { payload: { id: string } }) => void) | null;
    } = { current: null };
    mockListen.mockImplementation(
      async (_eventName, cb: (event: { payload: { id: string } }) => void) => {
        listenerRef.current = cb;
        return unlistenMock;
      },
    );

    const applyScanResultMock = vi.fn();
    useSkillStore.setState({ applyScanResult: applyScanResultMock });

    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(mockListen).toHaveBeenCalledWith(
        "scan-result",
        expect.any(Function),
      );
    });

    expect(listenerRef.current).not.toBeNull();
    listenerRef.current?.({ payload: { id: "scanned-skill" } });
    expect(applyScanResultMock).toHaveBeenCalledWith({ id: "scanned-skill" });

    unmount();
    expect(unlistenMock).toHaveBeenCalled();
  });
});
