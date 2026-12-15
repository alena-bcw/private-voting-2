// Keeps a crash in the panel from blanking the page. The usual cause is a
// saved contract deployed by an older version of the app, which the new code
// can't read, so the way out offered first is to start fresh.
//
// Template-owned: the generator replaces this file unless you have edited it.
import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Drop every remembered contract address, then reload. */
function startFresh() {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.includes("-ui:contract-address:")) window.localStorage.removeItem(key);
    }
  } catch {
    /* storage blocked: nothing was remembered */
  }
  window.location.reload();
}

export class PanelBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Something went wrong</CardTitle>
          <CardDescription>
            This often happens after the app has been updated. Starting fresh forgets the saved
            session in this browser and lets you begin a new one.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button className="self-start" onClick={startFresh}>
            Start fresh
          </Button>
          <p className="break-all text-xs text-muted-foreground">{this.state.error.message}</p>
        </CardContent>
      </Card>
    );
  }
}
