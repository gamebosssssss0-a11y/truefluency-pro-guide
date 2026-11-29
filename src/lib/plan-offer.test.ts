import { expect, it } from "vitest";
import { discountPercent, FOUNDING_DISCOUNT_PERCENT } from "./plan-offer";

it("the ₦1,000 founding offer is 50% below the ₦2,000 standard first-30-day price", () => {
  expect(discountPercent(1000, 2000)).toBe(50);
  expect(FOUNDING_DISCOUNT_PERCENT).toBe(50);
});

it("a standard-price quote is not advertised as discounted", () => {
  expect(discountPercent(2000, 2000)).toBeNull();
  expect(discountPercent(4000, 2000)).toBeNull();
});

it("invalid reference prices cannot produce an offer percentage", () => {
  expect(discountPercent(1000, 0)).toBeNull();
  expect(discountPercent(-1000, 2000)).toBeNull();
  expect(discountPercent(Number.NaN, 2000)).toBeNull();
});