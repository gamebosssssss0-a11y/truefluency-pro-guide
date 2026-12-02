/**
 * How the AI usage reset is SHOWN. The reset moment itself is decided by the server (the database clock): every function here only turns the server's
 * `resets_at` / `server_time` into words, and works out how long is left using the SERVER's clock, so a phone with a wrong clock still counts down correctly.
 *
 * Examples of what a student reads:
 *   "AI usage resets in 3h 24m."
 *   "Your next reset is at 4:00 PM."
 *   "You've reached your AI limit. Your allowance resets in 1h 12m."
 */

const LAGOS = "Africa/Lagos";

/** "3h 24m", "1h", "45m", "less than a minute". Rounded UP to the minute: a student is never told it is sooner than it is. */
export function formatResetIn(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  if (minutes < 1) return "less than a minute";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${String(m).padStart(2, "0")}m`;
  return h ? `${h}h` : `${m}m`;
}

/** "4:00 PM", in Lagos time (the windows are Lagos-time blocks, whatever the phone's own time zone is). */
export function formatResetClock(when: Date): string {
  if (Number.isNaN(when.getTime())) return "the next reset";
  return when.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: LAGOS });
}

export type ResetInfo = {
  resets_at: string;
  /** The database clock when the numbers were read: lets the countdown ignore this device's clock. */
  server_time?: string;
  /** Set by the app (not the server) the moment the numbers arrived, in this device's clock. */
  received_at_ms?: number;
  /** null = fine, "window" = this four-hour window is used up, "day" = today's whole allowance is. */
  limit?: "window" | "day" | null;
};

/** How far this device's clock is ahead of the server's (negative = behind). 0 when the server did not say its time. */
export function clockOffsetMs(info: ResetInfo): number {
  const server = info.server_time ? Date.parse(info.server_time) : NaN;
  if (Number.isNaN(server) || typeof info.received_at_ms !== "number") return 0;
  return info.received_at_ms - server;
}

/** Milliseconds until the reset, by the SERVER's clock (never below zero). */
export function msUntilReset(info: ResetInfo, deviceNowMs: number = Date.now()): number {
  const target = Date.parse(info.resets_at);
  if (Number.isNaN(target)) return 0;
  return Math.max(0, target - (deviceNowMs - clockOffsetMs(info)));
}

/** The one-line sentences. `stopped` = the student cannot send right now. */
export function resetSentence(info: ResetInfo, deviceNowMs: number = Date.now(), stopped: boolean = !!info.limit): string {
  const wait = formatResetIn(msUntilReset(info, deviceNowMs));
  if (stopped && info.limit === "day") return `You've used all of today's AI allowance. It resets in ${wait} (${formatResetClock(new Date(info.resets_at))}).`;
  if (stopped) return `You've reached your AI limit. Your allowance resets in ${wait}.`;
  return `AI usage resets in ${wait}.`;
}

export function nextResetSentence(info: ResetInfo): string {
  return `Your next reset is at ${formatResetClock(new Date(info.resets_at))}.`;
}
