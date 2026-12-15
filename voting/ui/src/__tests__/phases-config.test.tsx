import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// An app built for Phase 1 only (what Studio delivers first).
vi.mock("../midnight/phases.config", () => ({ ENABLED_PHASES: ["simulated"] }));

const { PhaseProvider, usePhase } = await import("../providers/phase-context");
const { PhaseSwitcher } = await import("../components/phase-switcher");

function Current() {
  return <span data-testid="phase">{usePhase().phase}</span>;
}

describe("phase gating", () => {
  beforeEach(() => localStorage.clear());

  it("locks phases the app hasn't been built for", async () => {
    localStorage.setItem("voting-ui:phase", "browser-wallet");
    render(
      <PhaseProvider>
        <PhaseSwitcher />
        <Current />
      </PhaseProvider>,
    );
    // A remembered locked phase falls back to the first enabled one.
    expect(screen.getByTestId("phase")).toHaveTextContent("simulated");
    const phase2 = screen.getByRole("button", { name: /Phase 2 · locked/ });
    expect(phase2).toBeDisabled();
    await userEvent.click(phase2);
    expect(screen.getByTestId("phase")).toHaveTextContent("simulated");
  });
});
