/** Keeps typed or pasted grade fields to digits, accepting a comma as the decimal point. */
export function cleanDecimal(value: string): string {
  const [whole = "", ...rest] = value.replace(/,/g, ".").replace(/[^0-9.]/g, "").split(".");
  return rest.length ? `${whole.slice(0, 2)}.${rest.join("").slice(0, 2)}` : whole.slice(0, 2);
}

export function cleanWhole(value: string): string {
  return value.replace(/[^0-9]/g, "").slice(0, 3);
}

/** A target set a fixed step above the current average, never beyond the scale. */
export function boostedTarget(current: string, step: number, max: number): string | null {
  const value = Number(current);
  if (!current.trim() || !Number.isFinite(value) || value < 0 || value > max) return null;
  return Math.min(max, value + step).toFixed(2);
}
