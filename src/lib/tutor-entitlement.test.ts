import { describe, expect, it } from "vitest";
import { canUseTutorMode, FREE_TUTOR_PER_DAY } from "./entitlements";

describe("Tutor mode: Free gets 2 sessions a day (the server enforces the number)", () => {
  it("is open on the Free plan (limited by the server to FREE_TUTOR_PER_DAY a day)", () => { expect(canUseTutorMode("free")).toBe(true); expect(FREE_TUTOR_PER_DAY).toBe(2); });
  it("waits while the plan is unknown", () => expect(canUseTutorMode(null)).toBe(false));
  it("is open on Core", () => expect(canUseTutorMode("core")).toBe(true));
  it("is open on Exam", () => expect(canUseTutorMode("exam")).toBe(true));
  it("is open during the Core trial", () => expect(canUseTutorMode("trial")).toBe(true));
});
