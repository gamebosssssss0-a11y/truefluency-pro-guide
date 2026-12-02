import { useEffect, useState } from "react";
import { msUntilReset, type ResetInfo } from "./reset-time";

/**
 * A live "time left until the AI usage resets" for the ring and the chat box. It re-reads the clock every 20 seconds (the words only change by the
 * minute), always measuring against the SERVER's clock (see reset-time.ts), and calls `onReset` once when the moment passes so the screen can ask
 * the server for the new window. Nothing here changes any allowance: a countdown reaching zero only triggers a fresh read from the server.
 */
export function useResetCountdown(info: ResetInfo | null | undefined, onReset?: () => void): { nowMs: number; remainingMs: number } {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const target = info?.resets_at;
  useEffect(() => {
    if (!target) return;
    setNowMs(Date.now());
    const tick = window.setInterval(() => setNowMs(Date.now()), 20_000);
    const onVisible = () => { if (document.visibilityState === "visible") setNowMs(Date.now()); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(tick); document.removeEventListener("visibilitychange", onVisible); };
  }, [target]);
  const remainingMs = info ? msUntilReset(info, nowMs) : 0;
  useEffect(() => {
    if (!info || !onReset) return;
    const wait = msUntilReset(info, Date.now());
    const timer = window.setTimeout(onReset, Math.min(2_147_000_000, wait + 250));
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info?.resets_at, info?.server_time, info?.received_at_ms]);
  return { nowMs, remainingMs };
}
