import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hostedNetwork, loadHostedNetwork } from "../midnight/network-config";

const HOST = "mn-net-test.example.run.app";
const CONFIG = {
  status: "ready",
  networkId: "undeployed",
  node: `https://${HOST}`,
  nodeWS: `wss://${HOST}`,
  indexer: `https://${HOST}/api/v4/graphql`,
  indexerWS: `wss://${HOST}/api/v4/graphql/ws`,
  proofServer: `https://prove.${HOST}`,
  wallets: [{ name: "alice", seed: "00".repeat(31) + "01" }],
};

describe("loadHostedNetwork", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("reads midnight-config.json next to index.html and remembers it", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(CONFIG)));
    vi.stubGlobal("fetch", fetchMock);
    await expect(loadHostedNetwork()).resolves.toMatchObject({ node: `https://${HOST}` });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toMatch(/midnight-config\.json$/);
    expect(hostedNetwork()?.wallets.map((w) => w.name)).toEqual(["alice"]);
  });

  it("forgets a hosted network when the app has none (local dev)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(CONFIG))));
    await loadHostedNetwork();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not found", { status: 404 })));
    await expect(loadHostedNetwork()).resolves.toBeNull();
    expect(hostedNetwork()).toBeNull();
  });
});
