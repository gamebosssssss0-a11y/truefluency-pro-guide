/**
 * How the payment screen asks "did that payment go through?".
 *
 * The backend allows each account only a few payment actions an hour, shared with
 * starting a payment and stopping auto-renew. So we ask a handful of times, spread
 * out, and stop at once when told to slow down.
 */
import type { VerifyResult } from "@/lib/billing-api";

/** Coming back from Flutterwave: six checks over about half a minute. */
export const RETURN_CHECK_DELAYS_MS = [0, 3_000, 4_000, 6_000, 8_000, 12_000];
/** The student closed the payment page: check twice in case money still moved. */
export const CANCELLED_CHECK_DELAYS_MS = [0, 3_000];
/** The student pressed "Check again". */
export const MANUAL_CHECK_DELAYS_MS = [0, 4_000];

const NEEDS_A_PERSON = ["needs_review", "underpaid", "refund_due"] as const;

export type CheckOutcome =
  | { kind: "success"; result: VerifyResult }
  /** Flutterwave says it did not go through. */
  | { kind: "failed" }
  /** Money may have moved but a person has to look at it. */
  | { kind: "review"; state: (typeof NEEDS_A_PERSON)[number] }
  /** No such payment on this account. */
  | { kind: "unknown" }
  /** No confirmation yet. `answered` is false when the server never replied at all. */
  | { kind: "pending"; answered: boolean; limited: boolean; problem: string | null }
  /** The screen moved on; ignore this result. */
  | { kind: "stale" };

export async function checkPayment(options: {
  verify: () => Promise<VerifyResult>;
  delays: readonly number[];
  isCurrent?: () => boolean;
  wait?: (ms: number) => Promise<void>;
}): Promise<CheckOutcome> {
  const isCurrent = options.isCurrent ?? (() => true);
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let answered = false;
  let problem: string | null = null;

  for (const delay of options.delays) {
    if (delay) await wait(delay);
    if (!isCurrent()) return { kind: "stale" };
    try {
      const result = await options.verify();
      if (!isCurrent()) return { kind: "stale" };
      answered = true;
      problem = null;
      if (result.state === "success") return { kind: "success", result };
      if (result.state === "failed" || result.state === "abandoned") return { kind: "failed" };
      if (result.state === "unknown_ref") return { kind: "unknown" };
      const review = NEEDS_A_PERSON.find((state) => state === result.state);
      if (review) return { kind: "review", state: review };
    } catch (error) {
      if (!isCurrent()) return { kind: "stale" };
      const status = (error as { status?: unknown }).status;
      problem = (error as Error).message || null;
      if (status === 429) return { kind: "pending", answered, limited: true, problem };
      // Signing in again or fixing the setup is needed; asking again will not help.
      if (status === 401 || status === 403) return { kind: "pending", answered, limited: false, problem };
    }
  }
  return { kind: "pending", answered, limited: false, problem };
}
