import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DirtyWorktreeConfirmation } from "./DirtyWorktreeConfirmation";
import { useSkillStore } from "../store/useSkillStore";

describe("src/components/DirtyWorktreeConfirmation", () => {
  const confirmMock = vi.fn();
  const dismissMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSkillStore.setState({
      confirmDirtyUpdate: confirmMock,
      dismissDirtyUpdate: dismissMock,
      pendingDirtyUpdate: {
        skillId: "skill-1",
        skillName: "agent-browser",
        reason:
          "Working directory contains uncommitted changes in package.json",
      },
      language: "en",
    });
  });

  it("returns null when pendingDirtyUpdate is null", () => {
    useSkillStore.setState({ pendingDirtyUpdate: null });
    const { container } = render(<DirtyWorktreeConfirmation />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders modal with English copy when language is en", () => {
    render(<DirtyWorktreeConfirmation />);
    expect(
      screen.getByText(/Update agent-browser despite local changes\?/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Local changes need a decision/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Do not update/i)).toBeInTheDocument();
    expect(screen.getByText(/Update despite changes/i)).toBeInTheDocument();
  });

  it("renders modal with Polish copy when language is pl", () => {
    useSkillStore.setState({ language: "pl" });
    render(<DirtyWorktreeConfirmation />);
    expect(
      screen.getByText(/Zaktualizować agent-browser mimo zmian\?/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Lokalne zmiany wymagają decyzji/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nie aktualizuj/i)).toBeInTheDocument();
    expect(screen.getByText(/Aktualizuj mimo zmian/i)).toBeInTheDocument();
  });

  it("clicking confirm button calls confirmDirtyUpdate", () => {
    render(<DirtyWorktreeConfirmation />);
    const confirmBtn = screen.getByRole("button", {
      name: /Update despite changes/i,
    });
    fireEvent.click(confirmBtn);
    expect(confirmMock).toHaveBeenCalled();
  });

  it("clicking cancel button calls dismissDirtyUpdate", () => {
    render(<DirtyWorktreeConfirmation />);
    const cancelBtns = screen.getAllByRole("button", {
      name: /Do not update/i,
    });
    fireEvent.click(cancelBtns[1]); // The dialog action button
    expect(dismissMock).toHaveBeenCalled();
  });

  it("clicking backdrop calls dismissDirtyUpdate", () => {
    render(<DirtyWorktreeConfirmation />);
    const backdropBtn = screen.getByLabelText(/Do not update/i);
    fireEvent.click(backdropBtn);
    expect(dismissMock).toHaveBeenCalled();
  });
});
