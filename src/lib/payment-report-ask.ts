/** Carries "open the payment report form" from the Support screen to the plans screen, once. */
const KEY = "truefluency-ask-payment-report";

export function askForPaymentReport(): void {
  try { sessionStorage.setItem(KEY, "1"); } catch { /* the button still opens the plans screen */ }
}

export function paymentReportAsked(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function clearPaymentReportAsk(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing was stored */ }
}
