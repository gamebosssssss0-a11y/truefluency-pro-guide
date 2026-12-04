import { describe, expect, it, vi } from "vitest";
import {
  CANCELLED_CHECK_DELAYS_MS, MANUAL_CHECK_DELAYS_MS, RETURN_CHECK_DELAYS_MS, checkPayment,
} from "./payment-check";

/** The backend's hourly allowance for checkout, verify and cancel together. */
const BACKEND_HOURLY_ALLOWANCE = 12;
const noWait = () => Promise.resolve();
const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });

describe("checking a payment", () => {
  it("leaves room in the hourly allowance to pay again and to stop auto-renew", () => {
    // checkout + the checks after coming back + one manual check + checkout again + cancel
    const worst = 1 + RETURN_CHECK_DELAYS_MS.length + MANUAL_CHECK_DELAYS_MS.length + 1 + 1;
    expect(worst).toBeLessThanOrEqual(BACKEND_HOURLY_ALLOWANCE);
    expect(CANCELLED_CHECK_DELAYS_MS.length).toBeLessThanOrEqual(2);
  });

  it("stops as soon as the payment is confirmed", async () => {
    const verify = vi.fn().mockResolvedValueOnce({ state: "pending" }).mockResolvedValue({ state: "success", plan: "core" });
    const out = await checkPayment({ verify, delays: RETURN_CHECK_DELAYS_MS, wait: noWait });
    expect(out.kind).toBe("success");
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("stops at once when the server says to slow down", async () => {
    const verify = vi.fn().mockRejectedValue(httpError(429, "Too many requests."));
    const out = await checkPayment({ verify, delays: RETURN_CHECK_DELAYS_MS, wait: noWait });
    expect(out).toMatchObject({ kind: "pending", limited: true });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("keeps trying through a dropped connection, and says nothing answered", async () => {
    const verify = vi.fn().mockRejectedValue(new Error("offline"));
    const out = await checkPayment({ verify, delays: MANUAL_CHECK_DELAYS_MS, wait: noWait });
    expect(out).toMatchObject({ kind: "pending", answered: false, limited: false });
    expect(verify).toHaveBeenCalledTimes(MANUAL_CHECK_DELAYS_MS.length);
  });

  it.each([
    ["failed", "failed"], ["abandoned", "failed"], ["unknown_ref", "unknown"],
    ["needs_review", "review"], ["underpaid", "review"], ["refund_due", "review"],
  ])("does not call %s a bank delay", async (state, kind) => {
    const verify = vi.fn().mockResolvedValue({ state });
    const out = await checkPayment({ verify, delays: RETURN_CHECK_DELAYS_MS, wait: noWait });
    expect(out.kind).toBe(kind);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("stops asking once the student leaves the screen", async () => {
    let current = true;
    const verify = vi.fn().mockImplementation(async () => { current = false; return { state: "pending" }; });
    const out = await checkPayment({ verify, delays: RETURN_CHECK_DELAYS_MS, wait: noWait, isCurrent: () => current });
    expect(out.kind).toBe("stale");
    expect(verify).toHaveBeenCalledTimes(1);
  });
});
