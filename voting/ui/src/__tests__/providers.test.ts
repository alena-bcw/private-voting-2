import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActiveWallet, Phase } from "../midnight/wallet";

const storage = vi.hoisted(() => ({ mode: "memory" as "memory" | "persistent" }));
vi.mock("../midnight/contract", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../midnight/contract")>()),
  get PRIVATE_STATE_STORAGE() {
    return storage.mode;
  },
}));
const persistentStore = { kind: "persistent-private-state" };
vi.mock("../midnight/private-state", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../midnight/private-state")>()),
  persistentPrivateStateProvider: vi.fn(async () => persistentStore),
}));
vi.mock("@midnightntwrk/midnight-js-http-client-proof-provider", () => ({
  httpClientProofProvider: vi.fn(() => ({ kind: "http-proof-provider" })),
}));

const { createContractProviders, createProviders } = await import("../midnight/providers");
const { persistentPrivateStateProvider } = await import("../midnight/private-state");
const { httpClientProofProvider } = await import("@midnightntwrk/midnight-js-http-client-proof-provider");
const { isSimulatedProviders } = await import("../midnight/phases/simulated");

const COIN_PK = "11".repeat(32);
const ENC_PK = "22".repeat(32);
const ADDRESS = "ab".repeat(32);

function fakeWallet(phase: Phase = "simulated"): ActiveWallet {
  return {
    phase,
    role: "ALICE",
    coinPublicKeyHex: COIN_PK,
    encryptionPublicKeyHex: ENC_PK,
    walletProvider: {
      getCoinPublicKey: () => COIN_PK,
      getEncryptionPublicKey: () => ENC_PK,
      balanceTx: vi.fn(),
    },
    midnightProvider: { submitTx: vi.fn() },
  } as unknown as ActiveWallet;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  storage.mode = "memory";
});

describe("createProviders · Phase 1 (simulated)", () => {
  it("marks the bundle as simulated and exposes the wallet's keys", async () => {
    const providers = await createProviders(fakeWallet());
    expect(isSimulatedProviders(providers)).toBe(true);
    expect(providers.walletProvider.getCoinPublicKey()).toBe(COIN_PK);
    await expect(providers.publicDataProvider.queryContractState(ADDRESS)).resolves.toBeNull();
  });

  it("keeps private state per wallet in localStorage", async () => {
    const providers = await createProviders(fakeWallet());
    await providers.privateStateProvider
      .forContract(ADDRESS)
      .set("x" as never, { secret: 7n, key: new Uint8Array([1, 2]) } as never);
    const again = await createProviders(fakeWallet());
    await expect(again.privateStateProvider.forContract(ADDRESS).get("x" as never)).resolves.toEqual({
      secret: 7n,
      key: new Uint8Array([1, 2]),
    });
  });
});

describe("createProviders · Phase 2 (undeployed)", () => {
  it("proves with the local proof server and serves ZK assets from the page", async () => {
    const providers = await createProviders(fakeWallet("undeployed"), {
      mode: "local",
      proofServerUrl: "http://localhost:9999",
    });
    expect(isSimulatedProviders(providers)).toBe(false);
    expect(providers.proofProvider).toEqual({ kind: "http-proof-provider" });
    expect(httpClientProofProvider).toHaveBeenCalledWith("http://localhost:9999", providers.zkConfigProvider);
    const zk = providers.zkConfigProvider as unknown as { baseURL: string };
    expect(zk.baseURL).toBe(`${window.location.origin}/managed/voting`);
  });
});

describe("private state", () => {
  it("opens the encrypted store for this wallet account when persistent", async () => {
    storage.mode = "persistent";
    await expect(createProviders(fakeWallet())).rejects.toThrow(/locked/);
    const providers = await createProviders(fakeWallet(), undefined, "Correct-Horse-Battery-9");
    expect(providers.privateStateProvider).toBe(persistentStore);
    expect(persistentPrivateStateProvider).toHaveBeenCalledWith({
      accountId: COIN_PK,
      passphrase: "Correct-Horse-Battery-9",
    });
  });

  it("gives every bundle its own store", async () => {
    storage.mode = "persistent";
    await createProviders(fakeWallet(), undefined, "Correct-Horse-Battery-9");
    await createContractProviders<"other">(fakeWallet(), { mode: "wallet", proofServerUrl: "" }, "Correct-Horse-Battery-9", "managed/other");
    expect(persistentPrivateStateProvider).toHaveBeenCalledTimes(2);
  });
});
