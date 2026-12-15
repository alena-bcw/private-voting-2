// A generic form for one circuit: one field per argument (see
// lib/circuit-args.ts for the supported types), and a submit button labelled
// with the circuit name. The generated panel renders one per circuit; replace
// it with a purpose-built form when the example deserves one.
//
// When `onSubmit` resolves to a CircuitOutcome, the form also:
//   - shows the circuit's return value (anything but `[]`);
//   - records every ShieldedCoinInfo in it (lib/coin-book.ts), so a later
//     `shieldedCoin` argument can pick it;
//   - drops the coins this call took as `shieldedCoin` arguments, which the
//     tx has now spent or handed over.
//
// Template-owned: the generator replaces this file unless you have edited it.
import { useContext, useId, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { knownAddresses } from "@/lib/address-book";
import { toHex } from "@midnightntwrk/midnight-js-utils";
import { walletCoinPublicKey, walletUserAddress } from "@/lib/addresses";
import { defaultText, parseArgs, type ArgSpec } from "@/lib/circuit-args";
import { describeCoin, recordCoins, removeCoin, useCoinBook } from "@/lib/coin-book";
import { errorMessage } from "@/lib/errors";
import { humanize, type Suggestion } from "@/lib/friendly";
import { formatResult } from "@/lib/ledger-format";
import { WalletContext } from "@/providers/wallet-context";

/**
 * What a submitted call came to. `ok: false` means it failed and the error is
 * shown elsewhere (useDeployment's `error`), so the form only resets its
 * result line.
 */
export type CircuitOutcome = { ok: true; result: unknown } | { ok: false };

export function CircuitForm({
  name,
  args,
  busy,
  disabled,
  onSubmit,
  suggestions = [],
}: {
  name: string;
  args: ArgSpec[];
  /** True while this circuit's call is in flight. */
  busy: boolean;
  disabled: boolean;
  /** Submit the call. Resolve to its outcome to show and book its result. */
  onSubmit: (values: unknown[]) => void | Promise<CircuitOutcome>;
  /** Values to pick from in byte fields, e.g. names already on the ledger. */
  suggestions?: readonly Suggestion[];
}) {
  const [texts, setTexts] = useState(() => args.map((a) => defaultText(a.type, a.name)));
  const [fillError, setFillError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const coins = useCoinBook();
  const listId = useId();
  // Optional: the form also renders (and is unit-tested) outside a WalletProvider.
  const wallet = useContext(WalletContext);
  const parsed = parseArgs(args, texts, { networkId: wallet?.networkId, coins });
  const set = (i: number, value: string) =>
    setTexts((prev) => prev.map((t, j) => (j === i ? value : t)));
  /** A "Use my ..." button's fill: read from the wallet, or say why not. */
  const fill = (i: number, read: () => Promise<Uint8Array>, what: string) => {
    setFillError(null);
    read()
      .then((bytes) => set(i, toHex(bytes)))
      .catch((e: unknown) => setFillError(errorMessage(e, `couldn't read the wallet's ${what}`)));
  };

  const submit = async (values: unknown[]) => {
    setResult(null);
    const outcome = await onSubmit(values);
    if (!outcome?.ok) return;
    // Coins passed in are gone from the sender's hands once the tx is final.
    args.forEach((a, i) => a.type.kind === "shieldedCoin" && removeCoin(texts[i] ?? ""));
    recordCoins(name, outcome.result);
    // "" when the circuit returns nothing: still worth saying it worked.
    setResult(formatResult(outcome.result) ?? "");
  };

  // Offered as you type; typing something else still works.
  const addresses = knownAddresses(wallet?.networkId);
  const list = (key: string, options: readonly Suggestion[]) =>
    options.length > 0 && (
      <datalist id={`${listId}${key}`}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </datalist>
    );
  // Said up front: otherwise nothing explains the disabled button.
  const missingCoin = coins.length === 0 && args.some((a) => a.type.kind === "shieldedCoin");
  const untouched = texts.every((t, i) => t === defaultText(args[i]!.type, args[i]!.name));

  return (
    <form
      className="flex flex-col gap-2"
      aria-label={name}
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed.ok) void submit(parsed.value as unknown[]);
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        {args.map((arg, i) => {
          const label = `${name} ${arg.name}`;
          const text = texts[i] ?? "";
          switch (arg.type.kind) {
            case "boolean":
              return (
                <label key={arg.name} className="flex items-center gap-1 text-sm">
                  <input
                    type="checkbox"
                    aria-label={label}
                    checked={text === "true"}
                    onChange={(e) => set(i, String(e.target.checked))}
                  />
                  {humanize(arg.name)}
                </label>
              );
            case "enum":
              return (
                <Labelled key={arg.name} text={humanize(arg.name)}>
                  <select
                    aria-label={label}
                    className="h-9 rounded-md border border-input bg-transparent px-2 text-sm text-foreground"
                    value={text}
                    onChange={(e) => set(i, e.target.value)}
                  >
                    {arg.type.values.map((v, j) => (
                      <option key={v} value={String(j)}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Labelled>
              );
            case "userAddress": {
              const seed = wallet?.wallet;
              return (
                <div key={arg.name} className="flex min-w-64 flex-1 gap-2">
                  <Input
                    aria-label={label}
                    className="flex-1"
                    placeholder={placeholder(arg)}
                    list={`${listId}addresses`}
                    value={text}
                    onChange={(e) => set(i, e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!seed}
                    onClick={() =>
                      seed && fill(i, async () => walletUserAddress(seed).bytes, "address")
                    }
                  >
                    Use my address
                  </Button>
                </div>
              );
            }
            case "coinPublicKey": {
              const seed = wallet?.wallet;
              return (
                <div key={arg.name} className="flex min-w-64 flex-1 gap-2">
                  <Input
                    aria-label={label}
                    className="flex-1"
                    placeholder={placeholder(arg)}
                    list={`${listId}addresses`}
                    value={text}
                    onChange={(e) => set(i, e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!seed}
                    onClick={() =>
                      seed && fill(i, async () => walletCoinPublicKey(seed).bytes, "coin public key")
                    }
                  >
                    Use my key
                  </Button>
                </div>
              );
            }
            case "shieldedCoin":
              return (
                <select
                  key={arg.name}
                  aria-label={label}
                  className="h-9 min-w-64 flex-1 rounded-md border border-input bg-transparent px-2 text-sm"
                  value={text}
                  onChange={(e) => set(i, e.target.value)}
                >
                  <option value="">
                    {coins.length ? `${humanize(arg.name)}: pick a coin` : `${humanize(arg.name)}: no coins yet`}
                  </option>
                  {coins.map((c) => (
                    <option key={c.id} value={c.id}>
                      {describeCoin(c.coin)} ({c.source})
                    </option>
                  ))}
                </select>
              );
            default: {
              const numeric = arg.type.kind === "uint" || arg.type.kind === "field";
              const input = (
                <Input
                  key={arg.name}
                  aria-label={label}
                  className={numeric ? "w-full text-foreground" : "w-auto min-w-32 flex-1"}
                  placeholder={placeholder(arg)}
                  list={arg.type.kind === "bytes" ? `${listId}values` : undefined}
                  inputMode={numeric ? "numeric" : undefined}
                  value={text}
                  onChange={(e) => set(i, e.target.value)}
                />
              );
              // A number often starts filled in, which hides the placeholder.
              return numeric ? (
                <Labelled key={arg.name} text={humanize(arg.name)}>
                  {input}
                </Labelled>
              ) : (
                input
              );
            }
          }
        })}
        <Button type="submit" disabled={disabled || !parsed.ok}>
          {busy && <Loader2 className="animate-spin" />}
          {humanize(name)}
        </Button>
      </div>
      {list("values", suggestions)}
      {list("addresses", addresses)}
      {!parsed.ok && (!untouched || missingCoin) && <p className="text-xs text-muted-foreground">{parsed.reason}</p>}
      {fillError && <p className="text-xs text-destructive">{fillError}</p>}
      {result !== null && (
        <p className="break-all text-xs">
          <span className="text-muted-foreground">Done.</span>
          {result && (
            <>
              {" "}
              <span className="text-muted-foreground">Result:</span> <code>{result}</code>
            </>
          )}
        </p>
      )}
    </form>
  );
}

function Labelled({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="flex min-w-32 flex-1 flex-col gap-1 text-xs text-muted-foreground">
      {text}
      {children}
    </label>
  );
}

function placeholder({ name, type }: ArgSpec): string {
  const label = humanize(name);
  switch (type.kind) {
    case "uint":
      return type.max <= 1000n ? `${label} (0 to ${type.max})` : label;
    case "bytes":
      return `${label} (type a name or pick one)`;
    case "userAddress":
    case "coinPublicKey":
      return `${label} (pick or paste an address)`;
    default:
      return label;
  }
}
