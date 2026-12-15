import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createContractProviders,
  createProviders,
  DEFAULT_PROVING,
  type ContractProviders,
  type VotingProviders,
  type ProvingOptions,
} from "@/midnight/providers";
import { PRIVATE_STATE_STORAGE } from "@/midnight/contract";
import { WrongPassphraseError } from "@/midnight/private-state";
import type { Phase } from "@/midnight/wallet";
import { useWallet } from "@/hooks/use-wallet";
import { errorMessage } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { phaseKey, usePhase } from "@/providers/phase-context";

interface MidnightProvidersContextValue {
  providers: VotingProviders | null;
  isReady: boolean;
  error: string | null;
  /** Where proofs come from (Phases 2 and 3); remembered per phase. */
  proving: ProvingOptions;
  setProving: (next: ProvingOptions) => void;
  /**
   * True while PRIVATE_STATE_STORAGE is "persistent" and no passphrase has
   * been accepted this session. Providers stay null until unlock() succeeds.
   */
  locked: boolean;
  /** Why the last unlock() failed (e.g. wrong passphrase), if it did. */
  unlockError: string | null;
  unlock: (passphrase: string) => void;
  /**
   * Builds a providers bundle for another compiled contract of this example
   * (`managed/<contract>`), with the same wallet, proving settings and
   * passphrase as `providers`. Null until `providers` is ready; it changes
   * whenever they are rebuilt, so depend on it in an effect.
   */
  providersFor: (<C extends string>(zkAssetsPath: string) => Promise<ContractProviders<C>>) | null;
}

const MidnightProvidersContext =
  createContext<MidnightProvidersContextValue | null>(null);

function savedProving(phase: Phase): ProvingOptions {
  // Phase 2 has no wallet that can prove: always the local proof server.
  const fallback: ProvingOptions =
    phase === "undeployed" ? { ...DEFAULT_PROVING, mode: "local" } : DEFAULT_PROVING;
  try {
    const saved = JSON.parse(storage.get(phaseKey(phase, "proving")) ?? "null") as Partial<ProvingOptions> | null;
    return {
      mode: phase === "undeployed" ? "local" : saved?.mode === "local" ? "local" : fallback.mode,
      proofServerUrl: saved?.proofServerUrl || fallback.proofServerUrl,
    };
  } catch {
    return fallback;
  }
}

/**
 * Rebuilds the MidnightProviders bundle whenever the wallet, the phase or the
 * proving settings change. Components read it with useMidnightProviders().
 */
export function MidnightProvidersProvider({ children }: { children: ReactNode }) {
  const { phase } = usePhase();
  const { wallet, status } = useWallet();
  const [providers, setProviders] = useState<VotingProviders | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proving, setProvingState] = useState<ProvingOptions>(() => savedProving(phase));
  // Held in memory only: never written to storage. A reload asks again.
  const [passphrase, setPassphrase] = useState<string | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const locked = PRIVATE_STATE_STORAGE === "persistent" && passphrase === null;

  useEffect(() => {
    setProvingState(savedProving(phase));
  }, [phase]);

  const setProving = useCallback(
    (next: ProvingOptions) => {
      setProvingState(next);
      storage.set(phaseKey(phase, "proving"), JSON.stringify(next));
    },
    [phase],
  );

  useEffect(() => {
    if (status !== "connected" || !wallet || wallet.phase !== phase || locked) {
      setProviders(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setProviders(null);
    createProviders(wallet, proving, passphrase)
      .then((p) => {
        if (!cancelled) {
          setProviders(p);
          setError(null);
          setUnlockError(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof WrongPassphraseError) {
          setPassphrase(null);
          setUnlockError(err.message);
        } else {
          setError(errorMessage(err, "Failed to create providers"));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [wallet, status, phase, proving, passphrase, locked]);

  const providersFor = useMemo(() => {
    if (!providers || !wallet) return null;
    return <C extends string>(zkAssetsPath: string) =>
      createContractProviders<C>(wallet, proving, passphrase, zkAssetsPath);
  }, [providers, wallet, proving, passphrase]);

  const unlock = useCallback((next: string) => {
    setUnlockError(null);
    setPassphrase(next);
  }, []);

  return (
    <MidnightProvidersContext.Provider
      value={{
        providers,
        isReady: providers !== null,
        error,
        proving,
        setProving,
        locked,
        unlockError,
        unlock,
        providersFor,
      }}
    >
      {children}
    </MidnightProvidersContext.Provider>
  );
}

export function useMidnightProviders(): MidnightProvidersContextValue {
  const context = useContext(MidnightProvidersContext);
  if (!context) {
    throw new Error("useMidnightProviders must be used within a MidnightProvidersProvider");
  }
  return context;
}
