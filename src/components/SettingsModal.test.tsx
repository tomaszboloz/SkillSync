import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsModal } from "./SettingsModal";
import { useSkillStore } from "../store/useSkillStore";
import type { AppConfig } from "../types/skillsync";

vi.mock("../lib/ipc", () => ({
  api: {
    getAppVersion: vi.fn().mockResolvedValue("1.4.5"),
    checkAppUpdate: vi.fn().mockResolvedValue({
      currentVersion: "1.4.5",
      latestVersion: null,
      updateAvailable: false,
      releaseUrl: "https://github.com/tomaszboloz/SkillSync/releases",
    }),
    openUrl: vi.fn(),
  },
}));

const mockConfig: AppConfig = {
  general: {
    language: "en",
    launchAtLogin: false,
    minimizeToTray: true,
    showTrayIcon: true,
    checkAppUpdates: true,
  },
  paths: {
    monitored: [
      {
        id: "p1",
        path: "~/.claude/skills",
        scope: "claude",
        enabled: true,
        itemType: "skill",
      },
    ],
    defaultInstallDirectory: "~/.config/skills",
  },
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
};

describe("src/components/SettingsModal", () => {
  const closeSettingsMock = vi.fn();
  const saveConfigMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSkillStore.setState({
      isSettingsOpen: true,
      closeSettings: closeSettingsMock,
      config: mockConfig,
      saveConfig: saveConfigMock,
      language: "en",
    });
  });

  it("returns null when isSettingsOpen is false", () => {
    useSkillStore.setState({ isSettingsOpen: false });
    const { container } = render(<SettingsModal />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders modal with paths tab and existing monitored path", () => {
    render(<SettingsModal />);
    expect(screen.getByText("~/.claude/skills")).toBeInTheDocument();
  });

  it("allows switching tabs between paths, general, updates, appearance, advanced", () => {
    render(<SettingsModal />);
    const generalTab = screen.getByRole("button", { name: /General/i });
    fireEvent.click(generalTab);
    expect(screen.getAllByText(/Language/i).length).toBeGreaterThan(0);

    const updatesTab = screen.getByRole("button", { name: /Updates & Queue/i });
    fireEvent.click(updatesTab);
    expect(screen.getByText(/Auto-Check Frequency/i)).toBeInTheDocument();
  });

  it("allows adding a new monitored path", async () => {
    const user = userEvent.setup();
    render(<SettingsModal />);

    const input = screen.getByPlaceholderText(/\/Users\/username/i);
    await user.type(input, "~/.agents/skills");

    const addBtn = screen.getByRole("button", { name: /^Add$/i });
    fireEvent.click(addBtn);

    expect(screen.getByText("~/.agents/skills")).toBeInTheDocument();
  });

  it("allows removing a monitored path", () => {
    render(<SettingsModal />);
    const pathItem = screen.getByText("~/.claude/skills").closest("div.p-3");
    const deleteBtn = pathItem!.querySelector("button")!;
    fireEvent.click(deleteBtn);
    expect(screen.queryByText("~/.claude/skills")).not.toBeInTheDocument();
  });

  it("clicking Save button calls saveConfig", async () => {
    render(<SettingsModal />);
    const saveBtn = screen.getByRole("button", { name: /Save Preferences/i });
    fireEvent.click(saveBtn);
    expect(saveConfigMock).toHaveBeenCalled();
  });

  it("clicking cancel button calls closeSettings", () => {
    render(<SettingsModal />);
    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);
    expect(closeSettingsMock).toHaveBeenCalled();
  });

  it("does not add empty monitored path", () => {
    render(<SettingsModal />);
    const addBtn = screen.getByRole("button", { name: /^Add$/i });
    fireEvent.click(addBtn);
    // Path list count remains 1
    expect(screen.getAllByText(/~[/\\]\.claude/i).length).toBe(1);
  });

  it("interacts with Appearance tab options and switches themes", () => {
    const setThemeMock = vi.fn();
    useSkillStore.setState({ setTheme: setThemeMock });

    render(<SettingsModal />);
    const appearanceTab = screen.getByRole("button", { name: /Appearance/i });
    fireEvent.click(appearanceTab);

    expect(screen.getByText(/Deep Dark/i)).toBeInTheDocument();

    const lightBtn = screen.getByText(/Crisp Light/i);
    fireEvent.click(lightBtn);
    expect(setThemeMock).toHaveBeenCalledWith("light");

    const darkBtn = screen.getByText(/Deep Dark/i);
    fireEvent.click(darkBtn);
    expect(setThemeMock).toHaveBeenCalledWith("dark");
  });

  it("interacts with Advanced tab settings and updates inputs", () => {
    render(<SettingsModal />);
    const advancedTab = screen.getByRole("button", { name: /Advanced/i });
    fireEvent.click(advancedTab);

    expect(screen.getByText(/Git Network Timeout/i)).toBeInTheDocument();

    const timeoutInput = screen.getByRole("spinbutton");
    fireEvent.change(timeoutInput, { target: { value: "45" } });
    expect(timeoutInput).toHaveValue(45);

    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "debug" } });
    expect(select).toHaveValue("debug");
  });

  it("toggles checkboxes and switches languages in General tab", () => {
    const setLanguageMock = vi.fn();
    useSkillStore.setState({ setLanguage: setLanguageMock });

    render(<SettingsModal />);
    const generalTab = screen.getByRole("button", { name: /General/i });
    fireEvent.click(generalTab);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThan(0);
    fireEvent.click(checkboxes[0]);
    if (checkboxes[1]) fireEvent.click(checkboxes[1]);

    const polishBtn = screen.getByText(/Polski/i);
    fireEvent.click(polishBtn);
    expect(setLanguageMock).toHaveBeenCalledWith("pl");
  });
});
