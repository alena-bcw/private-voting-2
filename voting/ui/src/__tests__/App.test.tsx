import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { App } from "../App";

vi.mock("../midnight/phases", () => ({
  connectWallet: vi.fn(),
}));

describe("App", () => {
  // As after a user disconnected: otherwise Phase 1 connects by itself.
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("voting-ui:simulated:autoconnect", "false");
  });

  it("renders the phase switcher and the Phase 1 connect prompt", () => {
    render(<App />);
    expect(screen.getByText("Midnight Voting")).toBeInTheDocument();
    for (const name of [/Phase 1\s*Simulated/, /Phase 2\s*Undeployed network/, /Phase 3\s*Browser wallet/]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("Phase 1 · Simulated")).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toHaveValue("ALICE");
  });

  it("switches phase and remembers it", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /Phase 3\s*Browser wallet/ }));
    expect(screen.getByText("Phase 3 · Browser wallet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /No wallet extension found/ })).toBeDisabled();
    expect(localStorage.getItem("voting-ui:phase")).toBe("browser-wallet");
  });
});
