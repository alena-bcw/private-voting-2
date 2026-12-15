// The simulated chain: every deployed contract's public state, every test
// wallet's balances, a block height and a transaction log, kept in
// localStorage so it survives reloads and is shared by every tab of this
// origin. A write in one tab fires a `storage` event in the others, which
// reload the snapshot and notify their subscribers, so Alice in one tab and Bob
// in another see each other's transactions like on a real network.
//
// Nothing here talks to a node, an indexer or a proof server. Contract code
// runs in ./contracts.ts (the compiler's own JS output); this module only
// stores what it produced and moves balances by the call's Effects.
import {
  decodeZswapLocalState,
  rawTokenType,
  type EncodedZswapLocalState,
  type Effects,
} from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import { fromHex, parse, stringify, toHex } from "./codec";

const STORAGE_KEY = "voting-ui:sim-chain";
const DELAY_KEY = "voting-ui:sim-delay";
/** Prefix of the per-wallet private-state entries (./private-state.ts). */
export const PRIVATE_STATE_PREFIX = "voting-ui:sim-private:";

/** The color of NIGHT, the unshielded token every test wallet starts with. */
export const SIM_NIGHT = "00".repeat(32);
/** Genesis NIGHT per test wallet, in STAR (1 NIGHT = 1,000,000 STAR). */
export const GENESIS_NIGHT = 10_000n * 1_000_000n;

export type TxKind = "deploy" | "call" | "faucet";

export interface SimTx {
  txId: string;
  kind: TxKind;
  block: number;
  time: number;
  contractAddress: string | null;
  contractTag: string | null;
  circuit: string | null;
  /** Role (ALICE / BOB / CHARLIE) of the caller. */
  caller: string;
  ok: boolean;
  error?: string;
  /** Merkle-tree index of this tx's first zswap output (outputs are appended in circuit order). */
  zswapStart?: number;
  /** Nonces (hex) of this tx's zswap outputs, in order. */
  zswapOutputs?: string[];
}

export interface SimContractRecord {
  tag: string;
  /** Serialized ledger-9 ContractState, hex. */
  state: string;
  deployTxId: string;
  deployBlock: number;
  deployBlockHash: string;
}

export interface Balances {
  unshielded: Record<string, bigint>;
  shielded: Record<string, bigint>;
}

/** A test wallet as the chain sees it. */
export interface SimIdentity {
  role: string;
  coinPublicKeyHex: string;
  userAddressHex: string;
}

interface Snapshot {
  version: 1;
  height: number;
  contracts: Record<string, SimContractRecord>;
  /** Keyed by coin public key (users) or `contract:<address>`. */
  balances: Record<string, Balances>;
  /** userAddress hex → coin public key hex, so unshielded payouts find their wallet. */
  users: Record<string, string>;
  /** Next free index in the simulated zswap Merkle tree. Starts at 1: some UIs read 0 as "unknown". */
  zswapNext: number;
  txs: SimTx[];
}

const MAX_TXS = 200;

const empty = (): Snapshot => ({ version: 1, height: 0, contracts: {}, balances: {}, users: {}, zswapNext: 1, txs: [] });

function load(): Snapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty();
    const snap = parse<Snapshot>(raw);
    if (snap.version !== 1) return empty();
    snap.zswapNext ??= 1;
    return snap;
  } catch {
    return empty();
  }
}

function save(snap: Snapshot): void {
  window.localStorage.setItem(STORAGE_KEY, stringify(snap));
}

function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const blockHashOf = (height: number): string =>
  height.toString(16).padStart(8, "0") + "5157".repeat(14);

type Listener = () => void;
const listeners = new Set<Listener>();
let current: Snapshot | null = null;

function snapshot(): Snapshot {
  return (current ??= load());
}

function notify(): void {
  for (const l of [...listeners]) l();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    current = load();
    notify();
  });
}

/** Runs `fn` whenever the chain changes, in this tab or another. Returns an unsubscribe. */
export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function height(): number {
  return snapshot().height;
}

export function getContract(address: string): SimContractRecord | null {
  return snapshot().contracts[address.toLowerCase()] ?? null;
}

export function transactions(): readonly SimTx[] {
  return snapshot().txs;
}

const zero = (): Balances => ({ unshielded: {}, shielded: {} });

/**
 * Registers a test wallet and gives it its genesis NIGHT the first time the
 * chain sees it.
 */
const identities = new Map<string, SimIdentity>();

/** The test wallet with this coin public key, if one has connected in this tab. */
export function identityOf(coinPublicKeyHex: string): SimIdentity | null {
  return identities.get(coinPublicKeyHex) ?? null;
}

export function registerIdentity(id: SimIdentity): void {
  identities.set(id.coinPublicKeyHex, id);
  const snap = (current = load());
  let changed = false;
  if (!snap.balances[id.coinPublicKeyHex]) {
    snap.balances[id.coinPublicKeyHex] = { unshielded: { [SIM_NIGHT]: GENESIS_NIGHT }, shielded: {} };
    changed = true;
  }
  if (snap.users[id.userAddressHex] !== id.coinPublicKeyHex) {
    snap.users[id.userAddressHex] = id.coinPublicKeyHex;
    changed = true;
  }
  if (changed) {
    save(snap);
    notify();
  }
}

export function balancesOf(holder: string): Balances {
  const b = snapshot().balances[holder];
  return b ? { unshielded: { ...b.unshielded }, shielded: { ...b.shielded } } : zero();
}

export const contractHolder = (address: string) => `contract:${address.toLowerCase()}`;

// ---------------------------------------------------------------------------
// Network-like delay

export type SimDelay = "off" | "realistic";

export function getDelay(): SimDelay {
  try {
    return window.localStorage.getItem(DELAY_KEY) === "off" ? "off" : "realistic";
  } catch {
    return "realistic";
  }
}

export function setDelay(delay: SimDelay): void {
  window.localStorage.setItem(DELAY_KEY, delay);
  notify();
}

/**
 * Waits roughly as long as proving and one block would on a local network,
 * so the UI's pending states show. "off" skips it (tests, quick demos).
 */
export async function networkDelay(kind: TxKind): Promise<void> {
  if (getDelay() === "off") return;
  const ms = kind === "deploy" ? 1800 : kind === "call" ? 1200 : 400;
  await new Promise((r) => setTimeout(r, ms + Math.floor(Math.random() * 400)));
}

// ---------------------------------------------------------------------------
// Transactions

export interface Committed {
  txId: string;
  txHash: string;
  block: number;
  blockHash: string;
}

const nonceHex = (nonce: unknown): string =>
  (nonce instanceof Uint8Array ? toHex(nonce) : String(nonce)).replace(/^0x/, "").toLowerCase();

function record(
  snap: Snapshot,
  tx: Omit<SimTx, "txId" | "block" | "time" | "ok" | "zswapStart" | "zswapOutputs">,
  ok: boolean,
  zswap?: EncodedZswapLocalState,
): Committed {
  const txId = randomHex(32);
  const block = ok ? ++snap.height : snap.height;
  let zswapInfo: Pick<SimTx, "zswapStart" | "zswapOutputs"> = {};
  if (ok && zswap && zswap.outputs.length > 0) {
    const outputs = decodeZswapLocalState(zswap).outputs.map((o) => nonceHex(o.coinInfo.nonce));
    zswapInfo = { zswapStart: snap.zswapNext, zswapOutputs: outputs };
    snap.zswapNext += outputs.length;
  }
  snap.txs = [{ ...tx, ...zswapInfo, txId, block, time: Date.now(), ok }, ...snap.txs].slice(0, MAX_TXS);
  return { txId, txHash: txId, block, blockHash: blockHashOf(block) };
}

/** Logs a transaction that failed (a failed assert, insufficient funds), like a rejected tx. */
export function recordFailure(tx: Omit<SimTx, "txId" | "block" | "time" | "ok">): void {
  const snap = (current = load());
  record(snap, tx, false);
  save(snap);
  notify();
}

export interface Movement {
  caller: SimIdentity;
  contractAddress: string;
  effects?: Effects;
  zswap?: EncodedZswapLocalState;
}

class Ledger {
  constructor(private readonly snap: Snapshot) {}
  private holder(key: string): Balances {
    return (this.snap.balances[key] ??= zero());
  }
  add(key: string, kind: keyof Balances, color: string, amount: bigint): void {
    if (amount === 0n) return;
    const b = this.holder(key)[kind];
    b[color] = (b[color] ?? 0n) + amount;
  }
  take(key: string, kind: keyof Balances, color: string, amount: bigint, who: string): void {
    if (amount === 0n) return;
    const b = this.holder(key)[kind];
    const have = b[color] ?? 0n;
    if (have < amount) {
      const token = color === SIM_NIGHT ? "NIGHT" : `token ${color.slice(0, 8)}…`;
      throw new Error(
        `Insufficient funds: ${who} needs ${amount} of ${kind} ${token} but has ${have}.`,
      );
    }
    b[color] = have - amount;
  }
}

/** Map keys in Effects are objects ({ tag, raw }); compare them as JSON. */
function entries<K>(m: Map<K, bigint> | undefined): [K, bigint][] {
  return m ? [...m] : [];
}

/**
 * Moves balances the way the node would accept the transaction:
 *
 * Unshielded: `unshieldedInputs` are tokens the contract receives; what the
 * contract did not mint in the same call comes out of the caller's wallet.
 * `unshieldedOutputs` leave the contract, and `claimedUnshieldedSpends` says
 * which wallet (or other contract) gets them.
 *
 * Shielded: zswap outputs to a coin key credit that wallet; outputs to a
 * contract credit the contract. Whatever the contract's own spent coins
 * (zswap inputs) and same-call mints don't cover was paid by the caller.
 */
function applyMovement(ledger: Ledger, snap: Snapshot, m: Movement): void {
  const self = m.contractAddress.toLowerCase();
  const contractKey = contractHolder(self);
  const callerKey = m.caller.coinPublicKeyHex;
  const who = m.caller.role;
  const fx = m.effects;

  if (fx) {
    const unshieldedMinted: Record<string, bigint> = {};
    for (const [domainSep, amount] of entries(fx.unshieldedMints as Map<unknown, bigint>)) {
      const color = rawTokenType(fromHex(String(domainSep)), self);
      unshieldedMinted[color] = (unshieldedMinted[color] ?? 0n) + amount;
    }
    for (const [tokenType, amount] of entries(fx.unshieldedInputs as Map<unknown, bigint>)) {
      const color = (tokenType as { raw: string }).raw;
      const fromMint = (unshieldedMinted[color] ?? 0n) < amount ? (unshieldedMinted[color] ?? 0n) : amount;
      unshieldedMinted[color] = (unshieldedMinted[color] ?? 0n) - fromMint;
      ledger.take(callerKey, "unshielded", color, amount - fromMint, who);
      ledger.add(contractKey, "unshielded", color, amount);
    }
    for (const [tokenType, amount] of entries(fx.unshieldedOutputs as Map<unknown, bigint>)) {
      const color = (tokenType as { raw: string }).raw;
      const fromMint = (unshieldedMinted[color] ?? 0n) < amount ? (unshieldedMinted[color] ?? 0n) : amount;
      unshieldedMinted[color] = (unshieldedMinted[color] ?? 0n) - fromMint;
      ledger.take(contractKey, "unshielded", color, amount - fromMint, "the contract");
    }
    for (const [pair, amount] of entries(fx.claimedUnshieldedSpends as Map<unknown, bigint>)) {
      const [tokenType, recipient] = pair as [{ raw: string }, { tag: string; address: string }];
      const color = tokenType.raw;
      if (recipient.tag === "user") {
        const user = snap.users[recipient.address.toLowerCase()];
        ledger.add(user ?? `user:${recipient.address.toLowerCase()}`, "unshielded", color, amount);
      } else if (recipient.address.toLowerCase() !== self) {
        ledger.add(contractHolder(recipient.address), "unshielded", color, amount);
      }
    }
  }

  if (m.zswap) {
    const z = decodeZswapLocalState(m.zswap);
    const shieldedMinted: Record<string, bigint> = {};
    if (fx) {
      for (const [domainSep, amount] of entries(fx.shieldedMints as Map<unknown, bigint>)) {
        const color = rawTokenType(fromHex(String(domainSep)), self);
        shieldedMinted[color] = (shieldedMinted[color] ?? 0n) + amount;
      }
    }
    // What the call produced per color, minus what it spent from the contract's
    // own coins and minted itself, is what the caller's wallet paid in.
    const net: Record<string, bigint> = {};
    for (const { coinInfo } of z.outputs) net[String(coinInfo.type)] = (net[String(coinInfo.type)] ?? 0n) + coinInfo.value;
    for (const input of z.inputs) net[String(input.type)] = (net[String(input.type)] ?? 0n) - input.value;
    for (const [color, amount] of Object.entries(shieldedMinted)) net[color] = (net[color] ?? 0n) - amount;
    for (const [color, amount] of Object.entries(net)) {
      if (amount > 0n) ledger.take(callerKey, "shielded", color, amount, who);
    }
    // Outputs first: a coin minted (or received) and spent in the same call
    // must exist before the contract spends it.
    for (const { coinInfo, recipient } of z.outputs) {
      const color = String(coinInfo.type);
      if (recipient.is_left) ledger.add(String(recipient.left), "shielded", color, coinInfo.value);
      else ledger.add(contractHolder(String(recipient.right)), "shielded", color, coinInfo.value);
    }
    for (const input of z.inputs) {
      ledger.take(contractKey, "shielded", String(input.type), input.value, "the contract");
    }
  }
}

export interface DeployCommit extends Movement {
  address: string;
  tag: string;
  state: string;
}

/** Records a deploy: the contract's initial state, any coins its constructor moved. */
export function commitDeploy(d: DeployCommit): Committed {
  const snap = load();
  const ledger = new Ledger(snap);
  applyMovement(ledger, snap, d);
  const committed = record(
    snap,
    { kind: "deploy", contractAddress: d.address, contractTag: d.tag, circuit: null, caller: d.caller.role },
    true,
    d.zswap,
  );
  snap.contracts[d.address.toLowerCase()] = {
    tag: d.tag,
    state: d.state,
    deployTxId: committed.txId,
    deployBlock: committed.block,
    deployBlockHash: committed.blockHash,
  };
  save(snap);
  current = snap;
  notify();
  return committed;
}

export interface CallCommit extends Movement {
  circuit: string;
  tag: string;
  state: string;
}

/**
 * Records a successful circuit call: the new public state and the balance
 * moves. Throws (and stores nothing) if a wallet can't pay.
 */
export function commitCall(c: CallCommit): Committed {
  const snap = load();
  const ledger = new Ledger(snap);
  applyMovement(ledger, snap, c);
  const record_ = snap.contracts[c.contractAddress.toLowerCase()];
  if (!record_) throw new Error(`No contract at ${c.contractAddress} on the simulated chain.`);
  record_.state = c.state;
  const committed = record(
    snap,
    { kind: "call", contractAddress: c.contractAddress, contractTag: c.tag, circuit: c.circuit, caller: c.caller.role },
    true,
    c.zswap,
  );
  save(snap);
  current = snap;
  notify();
  return committed;
}

/**
 * Test faucet: credits a wallet with a token, as minting it from a script on a
 * local network would. Used for tokens an example expects the user to bring.
 */
export function faucet(id: SimIdentity, kind: keyof Balances, color: string, amount: bigint): void {
  const snap = load();
  new Ledger(snap).add(id.coinPublicKeyHex, kind, color, amount);
  record(snap, { kind: "faucet", contractAddress: null, contractTag: null, circuit: null, caller: id.role }, true);
  save(snap);
  current = snap;
  notify();
}

/**
 * The simulated zswap Merkle-tree index of the coin with this nonce, created
 * by transaction `txId`: what a wallet asks the indexer for (its
 * `zswapStartIndex` plus the output's position) before spending the coin.
 */
export function coinMtIndex(txId: string, nonce: Uint8Array | string): bigint {
  const tx = snapshot().txs.find((t) => t.txId === txId);
  const position = tx?.zswapOutputs?.indexOf(nonceHex(nonce)) ?? -1;
  if (!tx || tx.zswapStart === undefined || position < 0) {
    throw new Error("The transaction has no output for that coin.");
  }
  return BigInt(tx.zswapStart + position);
}

/** Wipes the simulated chain (contracts, balances, history) in every tab. */
export function resetChain(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  for (let i = window.localStorage.length - 1; i >= 0; i--) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(PRIVATE_STATE_PREFIX)) window.localStorage.removeItem(key);
  }
  current = empty();
  for (const id of identities.values()) registerIdentity(id);
  notify();
}
