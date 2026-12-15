import { useRef, useState } from "react";
import { ClipboardPaste, FileUp, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  HAS_HOSTED_NETWORK,
  LOCAL_CONFIG,
  NETWORK_SOURCE,
  NETWORK_STATUS,
  ROLES,
  parseNetworkConfig,
  saveNetwork,
} from "@/midnight/local-network";

const SOURCE_LABEL = {
  imported: "imported network",
  hosted: "this app's network (midnight-config.json)",
  local: "local network",
} as const;

/**
 * Which undeployed network to use: the app's own `midnight-config.json` when
 * it was published with one (Studio), the local stack otherwise, or one
 * imported here as its config JSON (pasted, read from the clipboard, or loaded
 * from a file). Importing saves it in this browser and reloads the page;
 * every UI on this origin shares it.
 */
export function NetworkSettings() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (json: string) => {
    try {
      const network = parseNetworkConfig(json);
      if (network.status && network.status !== "ready") {
        if (!window.confirm(`This network reports status "${network.status}", not "ready". Use it anyway?`)) return;
      }
      saveNetwork(network);
      window.location.reload();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const paste = async () => {
    setError(null);
    try {
      const clip = await navigator.clipboard.readText();
      setText(clip);
      setOpen(true);
      apply(clip);
    } catch {
      setOpen(true);
      setError("Couldn't read the clipboard. Paste the JSON into the box instead.");
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const content = await file.text();
    setText(content);
    setOpen(true);
    apply(content);
  };

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{SOURCE_LABEL[NETWORK_SOURCE]}</Badge>
        {NETWORK_STATUS && <Badge variant={NETWORK_STATUS === "ready" ? "secondary" : "destructive"}>{NETWORK_STATUS}</Badge>}
        <span className="text-muted-foreground">wallets: {ROLES.join(", ")}</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-xs">
        {(["node", "indexer", "proofServer"] as const).map((k) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-all">{LOCAL_CONFIG[k]}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void paste()}>
          <ClipboardPaste />
          Paste from clipboard
        </Button>
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
          <FileUp />
          Import JSON file
        </Button>
        <Button variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide editor" : "Paste manually"}
        </Button>
        {NETWORK_SOURCE === "imported" && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              saveNetwork(null);
              window.location.reload();
            }}
          >
            <RotateCcw />
            {HAS_HOSTED_NETWORK ? "Use this app's network" : "Use local network"}
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Network config file"
          onChange={(e) => void importFile(e.target.files?.[0])}
        />
      </div>
      {open && (
        <div className="flex flex-col gap-2">
          <textarea
            aria-label="Network config JSON"
            className="min-h-40 rounded-md border border-input bg-transparent p-2 font-mono text-xs"
            placeholder='{ "networkId": "undeployed", "node": "https://…", "nodeWS": "wss://…", "indexer": "https://…/api/v4/graphql", "indexerWS": "wss://…/api/v4/graphql/ws", "proofServer": "https://…", "wallets": [{ "name": "alice", "seed": "…" }] }'
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div>
            <Button size="sm" disabled={!text.trim()} onClick={() => apply(text)}>
              Apply and reload
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
