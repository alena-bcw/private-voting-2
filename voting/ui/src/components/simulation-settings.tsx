import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSimChainVersion } from "@/hooks/use-sim-chain";
import { getDelay, height, resetChain, setDelay } from "@/midnight/sim/chain";

/**
 * Controls for the simulated network: whether calls wait like a real network
 * (proving plus a block), and a reset that wipes every contract, balance and
 * private state, in every open tab.
 */
export function SimulationSettings() {
  useSimChainVersion();
  const delay = getDelay();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground">
        Contracts run in this browser: the compiled Compact code executes for real, but nothing is
        proved or sent to a node. State is shared by every tab of this page, so open a second tab
        to act as another wallet. Block height: <span className="font-mono">{height()}</span>.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={delay === "realistic"}
            onChange={(e) => setDelay(e.target.checked ? "realistic" : "off")}
          />
          Simulate network delay (proving and block time)
        </label>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (window.confirm("Reset the simulated chain? Every contract, balance and private state is wiped.")) {
              resetChain();
            }
          }}
        >
          <RotateCcw />
          Reset simulated chain
        </Button>
      </div>
    </div>
  );
}
