import { describe, expect, it } from "vitest";
import { DEFAULT_WALLETS, parseNetworkConfig } from "../midnight/local-network";

const HOST = "mn-net-test.example.run.app";
const CONFIG = {
  status: "ready",
  networkId: "undeployed",
  node: `https://${HOST}`,
  nodeWS: `wss://${HOST}`,
  indexer: `https://${HOST}/api/v4/graphql`,
  indexerWS: `wss://${HOST}/api/v4/graphql/ws`,
  proofServer: `https://${HOST.replace("mn-net-test", "mn-net-test-prove")}`,
  wallets: [
    { name: "alice", seed: "00".repeat(31) + "01" },
    { name: "dave", seed: "00".repeat(31) + "04" },
  ],
};

describe("parseNetworkConfig", () => {
  it("reads a hosted network's config, wallets included", () => {
    const n = parseNetworkConfig(JSON.stringify(CONFIG));
    expect(n.node).toBe(`https://${HOST}`);
    expect(n.indexerWS).toBe(`wss://${HOST}/api/v4/graphql/ws`);
    expect(n.status).toBe("ready");
    expect(n.wallets.map((w) => w.name)).toEqual(["alice", "dave"]);
  });

  it("falls back to the genesis wallets when none are listed", () => {
    const { wallets: _omit, ...rest } = CONFIG;
    expect(parseNetworkConfig(JSON.stringify(rest)).wallets).toEqual(DEFAULT_WALLETS);
  });

  it("names the first problem", () => {
    expect(() => parseNetworkConfig("{")).toThrow(/Not valid JSON/);
    expect(() => parseNetworkConfig(JSON.stringify({ ...CONFIG, indexer: undefined }))).toThrow(/Missing "indexer"/);
    expect(() => parseNetworkConfig(JSON.stringify({ ...CONFIG, nodeWS: `https://${HOST}` }))).toThrow(/"nodeWS" must start with ws/);
    expect(() =>
      parseNetworkConfig(JSON.stringify({ ...CONFIG, wallets: [{ name: "x", seed: "123" }] })),
    ).toThrow(/64-hex/);
  });
});
