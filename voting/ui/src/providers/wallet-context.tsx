import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { errorMessage } from "@/lib/errors";
import { rememberAddress } from "@/lib/address-book";
import { storage } from "@/lib/storage";
import { ROLES, type Role } from "@/midnight/local-network";
import { connectWallet } from "@/midnight/phases";
import type { DetectedWallet } from "@/midnight/phases/browser-wallet";
import type { ActiveWallet } from "@/midnight/wallet";
import { phaseKey, usePhase } from "@/providers/phase-context";

export type WalletConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export interface WalletState {
  status: WalletConnectionStatus;
  wallet: ActiveWallet | null;
  shieldedAddress: string | null;
  networkId: string | null;
  error: string | null;
}

export interface WalletContextValue extends WalletState {
  /** Phases 1 and 2: the test wallet to use (Alice / Bob / Charlie). */
  role: Role;
  setRole: (role: Role) => void;
  /** Phase 3: wallet extensions found in the page, and which one to connect. */
  wallets: DetectedWallet[];
  selectedWalletKey: string | null;
  setSelectedWalletKey: (key: string) => void;
  connect: () => Promise<void>;
  disconnect: () => void;
}

export const WalletContext = createContext<WalletContextValue | null>(null);

const DISCONNECTED: WalletState = {
  status: "disconnected",
  wallet: null,
  shieldedAddress: null,
  networkId: null,
  error: null,
};

/** Lists extensions in `window.midnight` without loading the Phase-3 module. */
function scanWallets(): DetectedWallet[] {
  if (typeof window === "undefined" || !window.midnight) return [];
  const seen = new Set<unknown>();
  const out: DetectedWallet[] = [];
  for (const [key, api] of Object.entries(window.midnight)) {
    if (api == null || typeof api.connect !== "function" || seen.has(api)) continue;
    seen.add(api);
    out.push({ key, name: api.name || key, api });
  }
  return out;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const { phase } = usePhase();
  const [state, setState] = useState<WalletState>(DISCONNECTED);
  const [role, setRoleState] = useState<Role>("ALICE");
  const [wallets, setWallets] = useState<DetectedWallet[]>(scanWallets);
  const [selectedWalletKey, setSelectedWallet] = useState<string | null>(null);
  const walletRef = useRef<ActiveWallet | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const setRole = useCallback(
    (next: Role) => {
      setRoleState(next);
      storage.set(phaseKey(phase, "role"), next);
    },
    [phase],
  );

  const setSelectedWalletKey = useCallback(
    (key: string) => {
      setSelectedWallet(key);
      storage.set(phaseKey(phase, "wallet"), key);
    },
    [phase],
  );

  // Extensions can inject after the page script runs, so re-scan briefly.
  useEffect(() => {
    let tries = 0;
    const id = window.setInterval(() => {
      const found = scanWallets();
      setWallets((prev) => (prev.length === found.length ? prev : found));
      if (++tries >= 10) window.clearInterval(id);
    }, 300);
    return () => window.clearInterval(id);
  }, []);

  const stopCurrent = useCallback(async () => {
    const current = walletRef.current;
    walletRef.current = null;
    await current?.stop().catch(() => undefined);
  }, []);

  const disconnect = useCallback(() => {
    storage.set(phaseKey(phase, "autoconnect"), "false");
    void stopCurrent();
    setState(DISCONNECTED);
  }, [phase, stopCurrent]);

  const connectWith = useCallback(
    async (forPhase: typeof phase, withRole: Role, walletKey: string | null) => {
      setState((prev) => ({ ...prev, status: "connecting", error: null }));
      await stopCurrent();
      try {
        const wallet = await connectWallet(forPhase, { role: withRole, walletKey });
        if (phaseRef.current !== forPhase) {
          await wallet.stop().catch(() => undefined);
          return;
        }
        walletRef.current = wallet;
        if (wallet.unshieldedAddress) {
          const who = forPhase === "browser-wallet" ? "My wallet" : withRole;
          rememberAddress(wallet.unshieldedAddress, who, wallet.networkId, wallet.userAddressBytes);
        }
        setState({
          status: "connected",
          wallet,
          shieldedAddress: wallet.shieldedAddress,
          networkId: wallet.networkId,
          error: null,
        });
        storage.set(phaseKey(forPhase, "autoconnect"), "true");
      } catch (err: unknown) {
        if (phaseRef.current !== forPhase) return;
        setState({ ...DISCONNECTED, status: "error", error: errorMessage(err, "Failed to connect") });
      }
    },
    [stopCurrent],
  );

  const connect = useCallback(
    () => connectWith(phase, role, selectedWalletKey),
    [connectWith, phase, role, selectedWalletKey],
  );

  // On load and on every phase switch: drop the other phase's wallet, restore
  // this phase's choices, and reconnect if the user was connected here before.
  useEffect(() => {
    const savedRole = storage.get(phaseKey(phase, "role"));
    const nextRole = ROLES.includes(savedRole as Role) ? (savedRole as Role) : "ALICE";
    const nextWalletKey = storage.get(phaseKey(phase, "wallet"));
    setRoleState(nextRole);
    setSelectedWallet(nextWalletKey);
    void stopCurrent();
    setState(DISCONNECTED);
    // Phase 1 opens ready to use: nothing to install or approve.
    const auto = storage.get(phaseKey(phase, "autoconnect"));
    if (auto === "true" || (auto === null && phase === "simulated")) {
      void connectWith(phase, nextRole, nextWalletKey);
    }
  }, [phase, connectWith, stopCurrent]);

  // Stop the wallet if the page unloads while connected.
  useEffect(() => () => void walletRef.current?.stop().catch(() => undefined), []);

  return (
    <WalletContext.Provider
      value={{
        ...state,
        role,
        setRole,
        wallets,
        selectedWalletKey,
        setSelectedWalletKey,
        connect,
        disconnect,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}
