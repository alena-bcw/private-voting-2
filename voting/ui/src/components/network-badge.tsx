import { Badge } from "@/components/ui/badge";
import { useWallet } from "@/hooks/use-wallet";
import { phaseInfo } from "@/midnight/wallet";
import { usePhase } from "@/providers/phase-context";

export function NetworkBadge() {
  const { phase } = usePhase();
  const { networkId, status } = useWallet();

  if (status !== "connected" || !networkId) return null;

  return (
    <Badge variant="secondary">
      {phaseInfo(phase).title.toLowerCase()} · {networkId}
    </Badge>
  );
}
