import { FOUNDING_PRICE_NAIRA, STANDARD_PRICE_NAIRA } from "./entitlements";

/** Presentation only; eligibility and the charge still come from billing. */
export function discountPercent(offer: number, standard: number): number | null {
  if (!Number.isFinite(offer) || !Number.isFinite(standard) || offer < 0 || standard <= 0 || offer >= standard) return null;
  return Math.round((1 - offer / standard) * 100);
}

export const FOUNDING_DISCOUNT_PERCENT = discountPercent(FOUNDING_PRICE_NAIRA, STANDARD_PRICE_NAIRA);