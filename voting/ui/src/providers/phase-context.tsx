import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { invitedPhase } from "@/lib/invite";
import { storage } from "@/lib/storage";
import { PHASES, type Phase } from "@/midnight/wallet";
import { ENABLED_PHASES } from "@/midnight/phases.config";

const PHASE_KEY = "voting-ui:phase";

interface PhaseContextValue {
  phase: Phase;
  setPhase: (phase: Phase) => void;
}

const PhaseContext = createContext<PhaseContextValue | null>(null);

/** True when this app has been built for `phase` (see midnight/phases.config.ts). */
export const isPhaseEnabled = (phase: Phase) => ENABLED_PHASES.includes(phase);

function initialPhase(): Phase {
  const saved = invitedPhase() ?? storage.get(PHASE_KEY);
  if (PHASES.some((p) => p.id === saved) && isPhaseEnabled(saved as Phase)) return saved as Phase;
  return ENABLED_PHASES[0] ?? "simulated";
}

/**
 * Which phase the UI runs in: 1 · Simulated, 2 · Undeployed network, or
 * 3 · Browser wallet. Remembered across reloads. Every phase keeps its own
 * wallet connection, remembered contract address and private state (their
 * storage keys include the phase), so switching back resumes where you were.
 */
export function PhaseProvider({ children }: { children: ReactNode }) {
  const [phase, setPhaseState] = useState<Phase>(initialPhase);
  const setPhase = useCallback((next: Phase) => {
    if (!isPhaseEnabled(next)) return;
    setPhaseState(next);
    storage.set(PHASE_KEY, next);
  }, []);
  return <PhaseContext.Provider value={{ phase, setPhase }}>{children}</PhaseContext.Provider>;
}

export function usePhase(): PhaseContextValue {
  const context = useContext(PhaseContext);
  if (!context) throw new Error("usePhase must be used within a PhaseProvider");
  return context;
}

/** A storage key scoped to the current phase. */
export const phaseKey = (phase: Phase, key: string) => `voting-ui:${phase}:${key}`;
