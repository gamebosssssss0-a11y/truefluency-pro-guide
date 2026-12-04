import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Keeps a screen that fails to draw from reaching the page-level error handling, which could remount the whole
 * app, fail again and go round for ever with the tab frozen.
 */
export class ScreenBoundary extends Component<{ onHome?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[app] a screen could not be shown", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { onHome } = this.props;
    return (
      <section role="alert" className="mx-auto max-w-md px-5 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold text-foreground">This screen couldn’t be shown</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your saved study data has not been changed.</p>
        {onHome ? <Button className="mt-5 min-h-11 w-full" onClick={onHome}>Go to Home</Button> : null}
        <Button variant={onHome ? "outline" : "default"} className="mt-2 min-h-11 w-full" onClick={() => window.location.assign("/")}>Reload the app</Button>
      </section>
    );
  }
}
