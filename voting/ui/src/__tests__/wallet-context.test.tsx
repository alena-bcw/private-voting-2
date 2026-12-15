import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { WalletProvider } from "../providers/wallet-context";
import { PhaseProvider, usePhase } from "../providers/phase-context";
import { useWallet } from "../hooks/use-wallet";
import { WalletWidget } from "../components/wallet-widget";
import type { ActiveWallet, Phase } from "../midnight/wallet";

const connectWallet = vi.fn();

vi.mock("../midnight/phases", () => ({
  connectWallet: (...args: unknown[]) => connectWallet(...args),
}));

function TestConsumer() {
  const { status, shieldedAddress, networkId, error, connect, disconnect, role, setRole } =
    useWallet();
  const { phase, setPhase } = usePhase();
  return (
    <div>
      <span data-testid="phase">{phase}</span>
      <span data-testid="status">{status}</span>
      <span data-testid="address">{shieldedAddress ?? "none"}</span>
      <span data-testid="network">{networkId ?? "none"}</span>
      <span data-testid="role">{role}</span>
      <span data-testid="error">{error ?? "none"}</span>
      <button onClick={() => setRole("BOB")}>use bob</button>
      <button onClick={() => void connect()}>connect</button>
      <button onClick={disconnect}>disconnect</button>
      <button onClick={() => setPhase("undeployed")}>phase 2</button>
      <button onClick={() => setPhase("simulated")}>phase 1</button>
    </div>
  );
}

function fakeWallet(phase: Phase, role = "ALICE"): ActiveWallet {
  return {
    phase,
    role,
    shieldedAddress: `mn_shield-addr_${phase}_${role.toLowerCase()}`,
    networkId: "undeployed",
    stop: vi.fn().mockResolvedValue(undefined),
  } as unknown as ActiveWallet;
}

function renderWallet() {
  render(
    <PhaseProvider>
      <WalletProvider>
        <TestConsumer />
        <WalletWidget />
      </WalletProvider>
    </PhaseProvider>,
  );
}

describe("WalletContext", () => {
  beforeEach(() => {
    localStorage.clear();
    connectWallet.mockReset();
    connectWallet.mockImplementation(async (phase: Phase, { role }: { role: string }) => fakeWallet(phase, role));
  });

  it("opens Phase 1 connected as Alice", async () => {
    renderWallet();
    expect(screen.getByTestId("phase")).toHaveTextContent("simulated");
    await vi.waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("connected"));
    expect(screen.getByTestId("role")).toHaveTextContent("ALICE");
  });

  it("connects the selected role in the current phase", async () => {
    renderWallet();
    await userEvent.click(screen.getByText("use bob"));
    await userEvent.click(screen.getByText("connect"));

    await vi.waitFor(() =>
      expect(screen.getByTestId("address")).toHaveTextContent("mn_shield-addr_simulated_bob"),
    );
    expect(connectWallet).toHaveBeenCalledWith("simulated", expect.objectContaining({ role: "BOB" }));
  });

  it("surfaces connect errors", async () => {
    connectWallet.mockRejectedValue(new Error("indexer down"));
    renderWallet();
    await userEvent.click(screen.getByText("connect"));

    await vi.waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("error"));
    expect(screen.getByTestId("error")).toHaveTextContent("indexer down");
  });

  it("keeps each phase's connection separate", async () => {
    renderWallet();
    await userEvent.click(screen.getByText("use bob"));
    await userEvent.click(screen.getByText("connect"));
    await vi.waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("connected"));

    // Phase 2 starts fresh: its own role, not connected.
    await userEvent.click(screen.getByText("phase 2"));
    await vi.waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("disconnected"));
    expect(screen.getByTestId("role")).toHaveTextContent("ALICE");

    // Back in Phase 1, Bob reconnects on his own.
    await userEvent.click(screen.getByText("phase 1"));
    await vi.waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("connected"));
    expect(screen.getByTestId("role")).toHaveTextContent("BOB");
    expect(connectWallet).toHaveBeenLastCalledWith("simulated", expect.objectContaining({ role: "BOB" }));
  });

  it("disconnects, stops the wallet, and clears state", async () => {
    renderWallet();
    await userEvent.click(screen.getByText("connect"));
    await vi.waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("connected"));
    const wallet = (await connectWallet.mock.results[0]!.value) as ActiveWallet;

    await userEvent.click(screen.getByText("disconnect"));

    expect(screen.getByTestId("status")).toHaveTextContent("disconnected");
    expect(wallet.stop).toHaveBeenCalled();
  });
});
