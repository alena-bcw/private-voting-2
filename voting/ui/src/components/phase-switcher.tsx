import { cn } from "@/lib/utils";
import { PHASES } from "@/midnight/wallet";
import { isPhaseEnabled, usePhase } from "@/providers/phase-context";

/**
 * The bar at the top of the page: pick where the contract runs. Each phase
 * keeps its own wallet, deployments and private state, so switching back and
 * forth is safe.
 */
export function PhaseSwitcher() {
  const { phase, setPhase } = usePhase();
  return (
    <nav aria-label="Phase" className="border-b bg-muted/40">
      <div className="mx-auto flex max-w-3xl flex-wrap gap-2 px-4 py-2">
        {PHASES.map((p) => {
          const active = p.id === phase;
          const locked = !isPhaseEnabled(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              disabled={locked}
              title={locked ? `Not built yet: ask for Phase ${p.step} to unlock it.` : p.description}
              onClick={() => setPhase(p.id)}
              className={cn(
                "flex min-w-[10rem] flex-1 flex-col rounded-md border px-3 py-2 text-left text-sm transition-colors",
                active
                  ? "border-primary bg-background shadow-sm"
                  : "border-transparent text-muted-foreground hover:bg-background/60",
                locked && "cursor-not-allowed opacity-50 hover:bg-transparent",
              )}
            >
              <span className="text-xs uppercase tracking-wide">
                Phase {p.step}
                {locked ? " · locked" : ""}
              </span>
              <span className="font-medium text-foreground">{p.title}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
