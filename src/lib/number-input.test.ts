import { describe, expect, it } from "vitest";
import { boostedTarget, cleanDecimal, cleanWhole } from "./number-input";

describe("grade fields", () => {
  it("accept a comma decimal and drop anything else", () => {
    expect(cleanDecimal("3,45")).toBe("3.45");
    expect(cleanDecimal(" 4.5abc")).toBe("4.5");
    expect(cleanDecimal("3.4.5")).toBe("3.45");
    expect(cleanDecimal("3.")).toBe("3.");
    expect(cleanWhole("1,2 units")).toBe("12");
  });
  it("never suggest a target above the scale", () => {
    expect(boostedTarget("3.20", 0.5, 5)).toBe("3.70");
    expect(boostedTarget("4.80", 0.5, 5)).toBe("5.00");
    expect(boostedTarget("", 0.5, 5)).toBeNull();
    expect(boostedTarget("9", 0.5, 5)).toBeNull();
  });
});
