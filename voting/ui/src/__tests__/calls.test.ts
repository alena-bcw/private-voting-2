import { describe, expect, it, vi } from "vitest";

const real = vi.hoisted(() => ({
  deployContract: vi.fn(async () => "real-deploy"),
  findDeployedContract: vi.fn(async () => "real-find"),
  submitCallTx: vi.fn(async () => "real-call"),
}));
const sim = vi.hoisted(() => ({
  deployContract: vi.fn(async () => "sim-deploy"),
  findDeployedContract: vi.fn(async () => "sim-find"),
  submitCallTx: vi.fn(async () => "sim-call"),
}));
vi.mock("@midnightntwrk/midnight-js-contracts", () => real);
vi.mock("../midnight/sim/contracts", () => sim);

const { deployContract, findDeployedContract, submitCallTx } = await import("../midnight/calls");
const { SIMULATED } = await import("../midnight/phases/simulated");

describe("calls.ts routes by phase", () => {
  it("sends Phase 1 bundles to the simulated chain", async () => {
    const providers = { [SIMULATED]: true } as never;
    await expect(deployContract(providers, {} as never)).resolves.toBe("sim-deploy");
    await expect(findDeployedContract(providers, {} as never)).resolves.toBe("sim-find");
    await expect(submitCallTx(providers, {} as never)).resolves.toBe("sim-call");
    expect(real.deployContract).not.toHaveBeenCalled();
  });

  it("sends Phase 2 and 3 bundles to midnight-js", async () => {
    const providers = {} as never;
    await expect(deployContract(providers, {} as never)).resolves.toBe("real-deploy");
    await expect(submitCallTx(providers, {} as never)).resolves.toBe("real-call");
    expect(sim.deployContract).not.toHaveBeenCalledTimes(2);
  });
});
