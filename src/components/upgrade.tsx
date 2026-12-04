import { PlanSheet, type LandingPlan } from "@/components/landing/plan-sheet";
import { PolicyLinks } from "@/components/legal-policies-dialog";
import { BackButton } from "@/components/ui/back-button";
import { PaymentVerifyingLoader } from "@/components/loading-state";
import { ShieldCheck } from "lucide-react";
/**
 * Plans and payment. Paying goes through Flutterwave's own page (card details never touch this site); the backend then asks
 * Flutterwave whether the payment really happened before any plan is switched on. Nothing here changes a plan by itself.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";
import { startFreeTrialFn } from "@/lib/entitlements.functions";
import { toast } from "sonner";
import { useProfile } from "@/lib/profile-store";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { HeaderLogo } from "@/components/brand";
import { ReceiptSheet } from "@/components/receipt-sheet";
import { PaymentProblemSheet } from "@/components/payment-problem";
import { clearPaymentReportAsk, paymentReportAsked } from "@/lib/payment-report-ask";
import { Checkbox } from "@/components/ui/checkbox";
import { useEntitlement } from "@/hooks/use-entitlement";
import {
  CORE_DAILY_LIMITS,
  CORE_MAX_QUESTIONS,
  EXAM_DAILY_LIMITS,
  EXAM_MAX_QUESTIONS,
  EXAM_PRICE_NAIRA,
  FREE_DAILY_LIMITS,
  FREE_MAX_QUESTIONS,
  MOCK_SOURCE_LIMITS,
  formatNaira,
  STANDARD_PRICE_NAIRA,
  FOUNDING_PRICE_NAIRA,
  FOUNDING_USER_LIMIT,
} from "@/lib/entitlements";
import {
  cancelAutoRenew, clearPaymentReturn, getBillingStatus, readPaymentReturn, readPaymentTransactionId, readPaymentWasCancelled,
  rememberCheckout, PriceChangedError, chargeTiming, startCheckout, verifyPayment, type BillingPlan, type BillingStatus, type Consent,
} from "@/lib/billing-api";
import { CANCELLED_CHECK_DELAYS_MS, MANUAL_CHECK_DELAYS_MS, RETURN_CHECK_DELAYS_MS, checkPayment } from "@/lib/payment-check";

type Step = "offer" | "plans" | "review" | "redirecting" | "verifying" | "success" | "pending" | "failed" | "left" | "attention";

type Attention = "needs_review" | "underpaid" | "refund_due" | "unknown";

const ATTENTION_TEXT: Record<Attention, { title: string; body: string }> = {
  needs_review: { title: "A person needs to check this payment", body: "Your plan hasn’t started yet. Please report it and don’t pay again." },
  underpaid: { title: "Less than the full price arrived", body: "Your plan hasn’t started. Please report it so it can be checked, and don’t pay again yet." },
  refund_due: { title: "This payment needs a refund", body: "It arrived but couldn’t be turned into a plan. Please report it so it can be sorted out." },
  unknown: { title: "We couldn’t find that payment", body: "It isn’t on this account. If you used another account, sign in to that one. If money left your account, please report it." },
};

// Study Chat is sold by usage, not by a number of replies: Free has a daily usage, Core 2x that, Exam 4x.
const CHAT_USAGE_LINE: Record<"free" | BillingPlan, string> = {
  free: "Study Chat: daily usage",
  core: "Study Chat: 2x the free daily usage",
  exam: "Study Chat: 4x the free daily usage",
};

const filesLine = (plan: "free" | BillingPlan) => {
  const n = MOCK_SOURCE_LIMITS[plan];
  return n === 1 ? "1 file at a time for mock tests, topics and flashcards" : `Use up to ${n} files together for mock tests, topics and flashcards`;
};

const PLAN_FEATURES: Record<BillingPlan, string[]> = {
  core: [
    `${CORE_DAILY_LIMITS.mock_sets} mock sets daily · up to ${CORE_MAX_QUESTIONS} questions per set`,
    filesLine("core"),
    "More challenging practice, matched to your goals",
    "Clear “why” explanations and peer-save",
    "Save useful questions to revisit later",
    CHAT_USAGE_LINE.core,
    `${CORE_DAILY_LIMITS.flashcard_decks} flashcard decks daily`,
  ],
  exam: [
    `${EXAM_DAILY_LIMITS.mock_sets} mock sets daily · up to ${EXAM_MAX_QUESTIONS} questions per set`,
    filesLine("exam"),
    "Exam-level difficulty by default",
    "Clear “why” explanations and peer-save",
    "Save useful questions to revisit later",
    CHAT_USAGE_LINE.exam,
    `${EXAM_DAILY_LIMITS.flashcard_decks} flashcard decks daily`,
  ],
};

const EVERY_PLAN_LINE = "Every plan: unlimited uploads, ask the chat about any page (scanned pages too), send photos, and report any question.";

function formatDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
}

const planName = (p?: string | null) => (p === "exam" ? "Exam" : p === "core" ? "Core" : "Free");

/** Shown ONLY to an authorised test account (the server decides): the payment is a Flutterwave TEST payment with fake money. */
function TestModeNotice() {
  return (
    <p role="note" data-test-mode-notice className="my-4 rounded-xl border border-accent/60 bg-secondary p-3 text-xs leading-relaxed text-foreground">
      <strong>TEST MODE.</strong> This is a Flutterwave test payment with fake money. Nothing here is real, and your normal TrueFluency plan is not changed.
    </p>
  );
}

export function UpgradeScreen() {
  const { navigate } = useProfile();
  const { access, refresh: refreshAccess } = useEntitlement();
  const [step, setStep] = useState<Step>(() => (readPaymentReturn() ? "verifying" : "offer"));
  const [selectedPlan, setSelectedPlan] = useState<BillingPlan>("core");
  const [previewPlan, setPreviewPlan] = useState<LandingPlan | null>(null);
  const [autoRenew, setAutoRenew] = useState(true);
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopOpen, setStopOpen] = useState(false);
  const [done, setDone] = useState<{ ref?: string; plan?: BillingPlan; periodEnd?: string | null; autoRenew?: boolean | null; nextAmount?: number | null; nextRenewalLabel?: string | null; renewalLeadDays?: number | null; receiptNo?: string | null; introductory?: boolean | null } | null>(null);
  // The student's explicit agreement to the amounts and schedule shown on the review screen. Never pre-ticked, reset when anything changes.
  const [agreed, setAgreed] = useState(false);
  const [receiptRef, setReceiptRef] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ open: boolean; ref: string | null }>(() => ({ open: paymentReportAsked(), ref: null }));
  useEffect(clearPaymentReportAsk, []);
  // The payment being looked at: the one this browser came back from, or the one it last started.
  const [current, setCurrent] = useState<{ ref: string; transactionId: string | null } | null>(() => {
    const ref = readPaymentReturn();
    return ref ? { ref, transactionId: readPaymentTransactionId() } : null;
  });
  const cameBackCancelled = useRef(readPaymentWasCancelled());
  const [termsState, setTermsState] = useState<"loading" | "ready" | "error">("loading");
  const [checkNote, setCheckNote] = useState<string | null>(null);
  const [attention, setAttention] = useState<Attention>("needs_review");
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  /** True from the tap on Pay until the attempt is given up; stops a second tap and lets Back from Flutterwave recover. */
  const paying = useRef(false);
  const payAttempt = useRef(0);
  const checkRun = useRef(0);
  const [isActivatingTrial, setIsActivatingTrial] = useState(false);
  const canClaimTrial = access?.tier === "free" && access.trialClaimed === false;
  const handleClaimTrial = async () => {
    if (isActivatingTrial) return;
    setIsActivatingTrial(true);
    try {
      await startFreeTrialFn();
      toast.success("Your 7-day Core trial is active!");
      await refreshAccess().catch(() => undefined);
    } catch (e) {
      toast.error((e as Error).message || "Could not activate your trial.");
    } finally {
      setIsActivatingTrial(false);
    }
  };
  const trialCard = canClaimTrial ? (
    <section aria-label="Free trial" className="mt-5 rounded-3xl border-2 border-accent/60 bg-card p-5 shadow-sm">
      <span className="inline-flex rounded-full bg-accent/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-ink">TrueFluency Core</span>
      <h2 className="mt-2 font-display text-xl font-bold text-foreground">Try Core free for 7 days</h2>
      <Button
        onClick={() => void handleClaimTrial()}
        disabled={isActivatingTrial}
        className="mt-4 h-12 w-full bg-accent font-semibold text-accent-foreground shadow-md hover:bg-accent/90"
      >
        {isActivatingTrial ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
        Start 7-Day Free Trial
      </Button>
      <p className="mt-2 text-center text-xs text-muted-foreground">No payment card required. Immediate full access for 7 days.</p>
    </section>
  ) : null;

  const loadStatus = useCallback(async () => {
    setTermsState("loading");
    try {
      setStatus(await getBillingStatus());
      setTermsState("ready");
    } catch {
      // Keep whatever was already on screen; the review step offers a retry.
      setTermsState("error");
    }
  }, []);

  useEffect(() => { void loadStatus(); }, [loadStatus]);
  useEffect(() => {
    const retry = () => void loadStatus();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [loadStatus]);

  // Coming back from Flutterwave: ask the backend (which asks Flutterwave) whether the payment went through.
  const check = useCallback(async (payment: { ref: string; transactionId: string | null }, delays: readonly number[], cancelled = false) => {
    const run = ++checkRun.current;
    setCurrent(payment);
    setCheckNote(null);
    setStep("verifying");
    const outcome = await checkPayment({
      verify: () => verifyPayment(payment.ref, payment.transactionId),
      delays,
      isCurrent: () => checkRun.current === run,
    });
    if (outcome.kind === "stale") return;
    // Keep the return address only while the server has not answered at all, so a reload tries again.
    if (!(outcome.kind === "pending" && !outcome.answered)) clearPaymentReturn();
    if (outcome.kind === "success") {
      const out = outcome.result;
      setDone({ ref: payment.ref, plan: out.plan, periodEnd: out.period_end, autoRenew: out.auto_renew, nextAmount: out.next_amount_naira ?? null, nextRenewalLabel: out.next_renewal_label ?? null, renewalLeadDays: out.renewal_lead_days ?? null, receiptNo: out.receipt_no ?? null, introductory: out.introductory ?? null });
      setStep("success");
      void refreshAccess().catch(() => undefined);
    } else if (outcome.kind === "failed") {
      setStep(cancelled ? "left" : "failed");
    } else if (outcome.kind === "unknown" || outcome.kind === "review") {
      setAttention(outcome.kind === "unknown" ? "unknown" : outcome.state);
      setStep("attention");
    } else if (cancelled && outcome.answered && !outcome.limited) {
      setStep("left");
    } else {
      setCheckNote(outcome.limited ? "We’ve checked several times. Please wait a little while before checking again." : outcome.problem);
      setStep("pending");
    }
    void loadStatus();
  }, [loadStatus, refreshAccess]);

  useEffect(() => {
    const cancelled = cameBackCancelled.current;
    if (current) void check(current, cancelled ? CANCELLED_CHECK_DELAYS_MS : RETURN_CHECK_DELAYS_MS, cancelled);
    // Leaving the screen stops the checking.
    return () => { checkRun.current += 1; payAttempt.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pressing Back on Flutterwave's page can bring this screen back exactly as it was left: still "Taking you to Flutterwave".
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted || !paying.current) return;
      paying.current = false;
      setBusy(false);
      setAgreed(false);
      setStep("left");
      void loadStatus();
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [loadStatus]);

  const seatsLeft = status?.founding_seats_left ?? access?.foundingSeatsLeft ?? null;
  const foundingOpen = status?.quote?.core.founding ?? (access?.foundingPriceAvailable !== false);
  const corePrice = status?.quote?.core.amount_naira ?? (foundingOpen ? FOUNDING_PRICE_NAIRA : STANDARD_PRICE_NAIRA);
  const examPrice = status?.quote?.exam.amount_naira ?? EXAM_PRICE_NAIRA;
  const price = selectedPlan === "core" ? corePrice : examPrice;
  // The introductory price is for the FIRST 30 days only; every renewal is the standard price.
  const coreThen = status?.quote?.core.then_naira ?? STANDARD_PRICE_NAIRA;
  const thenPrice = selectedPlan === "core" ? coreThen : examPrice;
  const introNow = selectedPlan === "core" && price < thenPrice;
  // The date and the sentence come from the SERVER (its clock, Lagos time, the same words it records). Nothing here is computed in the browser,
  // and if the server's text has not loaded there is nothing to agree to.
  const planQuote = status?.quote?.[selectedPlan];
  const renewLabel = planQuote?.first_renewal_label ?? null;
  const consentLine = (autoRenew ? planQuote?.consent_auto : planQuote?.consent_once) ?? null;
  const live = status?.enabled === true;
  const activePlan = status?.plan && status.period_end && new Date(status.period_end).getTime() > Date.now() ? status.plan : null;
  const currentPlan = activePlan ?? (access?.tier === "trial" ? "core" : access?.tier ?? null);

  /** Gives up on a payment that is still opening, so nothing redirects after the student has moved on. */
  const abandonPayAttempt = () => {
    payAttempt.current += 1;
    paying.current = false;
    setBusy(false);
  };

  const back = () => {
    if (paying.current) abandonPayAttempt();
    if (step === "plans") setStep("offer");
    else if (step === "review") setStep("plans");
    else if (step === "redirecting") setStep("review");
    else navigate("account");
  };

  const pay = async () => {
    if (paying.current) return;
    paying.current = true;
    const attempt = ++payAttempt.current;
    setBusy(true);
    setError(null);
    try {
      const consent: Consent = {
        accepted: agreed,
        first_amount_naira: price,
        recurring_amount_naira: autoRenew ? thenPrice : null,
        period_days: 30,
        terms_version: status?.terms_version ?? "",
        first_renewal_on: autoRenew ? (planQuote?.first_renewal_on ?? null) : null,
      };
      const out = await startCheckout(selectedPlan, autoRenew, consent);
      if (payAttempt.current !== attempt) return;
      if (!/^https:\/\//i.test(out.checkout_url)) throw new Error("The payment page address looked wrong, so we stopped. Nothing was charged.");
      rememberCheckout(out.ref);
      setCurrent({ ref: out.ref, transactionId: null });
      cameBackCancelled.current = false;
      setCheckoutUrl(out.checkout_url);
      setStep("redirecting");
      window.location.assign(out.checkout_url);
    } catch (e) {
      if (payAttempt.current !== attempt) return;
      paying.current = false;
      if (e instanceof PriceChangedError) {
        // The server's amounts differ from the screen (a place was taken, or the screen was out of date). Nothing was charged:
        // show the true amounts and ask for agreement again.
        setAgreed(false);
        await loadStatus();
        setError(`${e.message} It is now ${formatNaira(e.firstAmountNaira)} today${e.recurringAmountNaira ? `, then ${formatNaira(e.recurringAmountNaira)}${e.firstRenewalLabel ? `, first charged on ${e.firstRenewalLabel}` : " every 30 days"}` : ""}.`);
      } else {
        setError((e as Error).message);
      }
      setBusy(false);
    }
  };

  const checkAgain = (ref: string) => {
    cameBackCancelled.current = false;
    void check({ ref, transactionId: current?.ref === ref ? current.transactionId : null }, MANUAL_CHECK_DELAYS_MS);
  };

  const toPlans = () => {
    abandonPayAttempt();
    setError(null);
    setAgreed(false);
    setStep("plans");
  };

  const waiting = status?.pending ?? null;
  const waitingCard = waiting ? (
    <section aria-label="Payment waiting for confirmation" className="mt-5 rounded-2xl border border-accent/60 bg-card p-4">
      <p className="text-sm font-semibold text-foreground">A {planName(waiting.plan)} payment has no confirmation yet</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">You opened the payment page{formatDate(waiting.created_at) ? ` on ${formatDate(waiting.created_at)}` : ""}. If you paid, check it. If you didn’t, you can simply choose a plan again.</p>
      <Button variant="outline" className="mt-3 min-h-11 w-full" onClick={() => checkAgain(waiting.ref)}>Check that payment</Button>
    </section>
  ) : null;

  const stopRenewal = async () => {
    setBusy(true);
    try {
      await cancelAutoRenew();
      toast.success("Auto-renew is off", { description: "You keep everything until your paid time ends. You won't be charged again." });
      await loadStatus();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      setStopOpen(false);
    }
  };

  const manage = activePlan ? (
    <section className="mt-5 rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-ink">Your plan</p>
      <h2 className="mt-1 font-display text-xl font-semibold">{planName(activePlan)} · valid until {formatDate(status?.period_end)}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {status?.auto_renew
          ? (status.next_renewal_label
            ? `Next automatic charge: ${formatNaira(status.renewal_price_naira ?? coreThen)} on ${status.next_renewal_label}, ${chargeTiming(status.renewal_lead_days)}. Cancel any time before then.`
            : `Renews automatically one day before that date for ${formatNaira(status.renewal_price_naira ?? coreThen)}. Cancel any time.`)
          : "It won't renew by itself. Pick a plan below before it ends to keep going."}
        {status?.founding ? " Your introductory price covered your first 30 days only." : ""}
      </p>
      {status?.auto_renew ? (
        <Button variant="outline" className="mt-3 w-full" disabled={busy} onClick={() => setStopOpen(true)}>Stop auto-renew</Button>
      ) : null}
      {status?.receipts?.length ? (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-semibold text-muted-foreground">Receipts</p>
          <ul className="mt-2 space-y-1.5">
            {status.receipts.map((r) => (
              <li key={r.ref}>
                <button type="button" onClick={() => setReceiptRef(r.ref)} className="flex min-h-11 w-full items-baseline justify-between gap-2 text-left text-xs text-muted-foreground hover:text-foreground">
                  <span>{formatDate(r.paid_at)} · {planName(r.plan)} · {formatNaira(r.amount_naira)}{r.introductory ? " · introductory" : ""}</span>
                  <span className="font-mono text-xs">{r.receipt_no ?? r.ref}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  ) : null;

  const payments = (
    <section aria-labelledby="payment-history-heading" className="mt-4 rounded-2xl border border-border bg-card p-5">
      <h2 id="payment-history-heading" className="text-sm font-semibold">Payment history</h2>
      {!status && termsState === "error" ? (
        <div className="mt-1">
          <p className="text-xs text-muted-foreground">We couldn’t load your payment history.</p>
          <Button type="button" variant="outline" className="mt-2 min-h-11 w-full" onClick={() => void loadStatus()}>Try again</Button>
        </div>
      ) : status?.receipts?.length && !activePlan ? (
        <ul className="mt-2 divide-y divide-border">
          {status.receipts.map((r) => (
            <li key={r.ref}>
              <button type="button" onClick={() => setReceiptRef(r.ref)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs text-muted-foreground hover:text-foreground">
                <span>{formatDate(r.paid_at)} · {planName(r.plan)} · {formatNaira(r.amount_naira)}</span>
                <span className="font-mono text-xs">{r.receipt_no ?? r.ref}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : !status?.receipts?.length ? (
        <p className="mt-1 text-xs text-muted-foreground">Receipts appear here after a payment is confirmed.</p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Tap a receipt above to view, print or save it.</p>
      )}
      {status?.sandbox ? null : <Button type="button" variant="outline" className="mt-3 w-full" onClick={() => setProblem({ open: true, ref: null })}>Report a payment problem</Button>}
    </section>
  );

  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <div className="mx-auto max-w-md px-5 pb-8 pt-6">
        <div className="mb-5 flex items-center gap-2">
          <BackButton onBack={back} />
          <HeaderLogo />
          <span className="text-xs font-semibold uppercase tracking-wider text-accent-ink">Premium</span>
        </div>
        {status?.sandbox ? <TestModeNotice /> : null}

        {step === "offer" ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-ink">A calmer way to prepare</p>
            <h1 className="mt-2 font-display text-3xl font-bold text-foreground">Full access to your next level.</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Step-by-step Tutor guidance, more practice room and calmer exam preparation.</p>
            {waitingCard}
            {trialCard}
            <div className="relative mt-7 overflow-hidden rounded-3xl border-2 border-accent bg-card p-6 shadow-lg">
              <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-accent/15 blur-2xl" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-accent-foreground"><Sparkles className="h-3 w-3" /> {foundingOpen ? "Introductory price" : "Core"}</span>
              <div className="mt-4 flex flex-wrap items-end gap-x-2"><span className="font-display text-5xl font-bold tabular-nums tracking-tight">{formatNaira(corePrice)}</span><span className="pb-2 text-sm text-muted-foreground">{foundingOpen ? "first 30 days" : "/ 30 days"}</span></div>
              {foundingOpen ? (
                <>
                  <p className="mt-1 text-sm font-medium text-foreground">Then <span className="tabular-nums">{formatNaira(coreThen)}</span> every 30 days.</p>
                  {seatsLeft !== null ? (
                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-muted-foreground"><span>Introductory places</span><span className="tabular-nums font-semibold text-accent-ink">{seatsLeft} of {FOUNDING_USER_LIMIT} left</span></div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.max(4, Math.min(100, ((FOUNDING_USER_LIMIT - seatsLeft) / FOUNDING_USER_LIMIT) * 100))}%` }} /></div>
                    </div>
                  ) : <p className="mt-1 text-xs text-muted-foreground">For the first {FOUNDING_USER_LIMIT} paying students · cancel any time</p>}
                </>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">The introductory places have all been taken · cancel any time</p>
              )}
              <ul className="mt-5 space-y-2.5 border-t border-border pt-5">{PLAN_FEATURES.core.map((line) => <li key={line} className="flex items-start gap-2.5 text-sm text-foreground"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent/15"><Check className="h-3 w-3 text-accent-ink" aria-hidden="true" /></span><span>{line}</span></li>)}</ul>
              <Button className="mt-6 h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-[0.99]" onClick={() => setStep("plans")}>{activePlan ? "Change or renew plan" : "Choose a plan"} →</Button>
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span><span className="font-semibold text-foreground">Secured by Flutterwave</span> · Card, bank transfer or USSD. Your card details are never stored by TrueFluency.</span>
            </div>
            {manage}
            {payments}
            <Button variant="outline" className="mt-3 h-12 w-full" onClick={() => navigate("support")}>Ask us about payment</Button>
            <Button variant="ghost" className="mt-2 w-full" onClick={() => setStep("plans")}>Compare plans</Button>
            {status && !live ? <p className="mt-2 text-center text-xs text-muted-foreground">Payments aren’t live yet. Nothing will be charged.</p> : null}
          </>
        ) : null}

        {step === "plans" ? (
          <>
            <h1 className="font-display text-3xl font-bold text-foreground">Choose what works for you.</h1>
            <p className="mt-2 text-sm text-foreground">Review your current plan, then compare the plans available to you.</p>
            <section aria-labelledby="current-plan-heading" className="mt-5 rounded-2xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent-ink">Your current plan</p>
              <h2 id="current-plan-heading" className="mt-1 font-display text-xl font-semibold">
                {access?.tier === "trial" ? "Core trial" : planName(currentPlan)}
              </h2>
              {activePlan && status?.period_end ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {status.auto_renew
                    ? (status.next_renewal_label
                      ? `Next charge: ${formatNaira(status.renewal_price_naira ?? (activePlan === "core" ? coreThen : examPrice))} on ${status.next_renewal_label}, ${status.renewal_lead_days === 0 ? "when your access ends" : "one day before your access ends"}. Cancel before then to stop it.`
                      : `Renews one day before ${formatDate(status.period_end)} for ${formatNaira(status.renewal_price_naira ?? (activePlan === "core" ? coreThen : examPrice))}. Cancel before renewal to stop the next charge.`)
                    : `Paid through ${formatDate(status.period_end)}. It will not renew automatically.`}
                </p>
              ) : access?.tier === "trial" ? (
                <p className="mt-1 text-sm text-muted-foreground">Your trial is active{access.trialEndsAt ? ` through ${formatDate(access.trialEndsAt)}` : ""}. Choose a paid plan below when you’re ready.</p>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">No payment is active. Free access stays available until you choose a paid plan.</p>
              )}
              {currentPlan === "free" ? (
                <ul className="mt-3 grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                  <li>{FREE_DAILY_LIMITS.mock_sets} mock sets per day</li>
                  <li>{FREE_MAX_QUESTIONS} questions per set</li>
                  <li>Balanced difficulty</li>
                  <li>2 Tutor sessions per day (no limit on Core or Exam)</li>
                  <li>No “why” explanations in the final review</li>
                  <li>No peer-save</li>
                  <li>{filesLine("free")}</li>
                  <li>{CHAT_USAGE_LINE.free}</li>
                  <li>{FREE_DAILY_LIMITS.flashcard_decks} flashcard decks per day</li>
                </ul>
              ) : currentPlan ? (
                <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {PLAN_FEATURES[currentPlan].map((line) => <li key={line}>✓ {line}</li>)}
                </ul>
              ) : null}
              {activePlan && !status?.auto_renew ? (
                <Button className="mt-4 w-full" onClick={() => { setPreviewPlan(activePlan); }}>Renew {planName(activePlan)}</Button>
              ) : null}
            </section>
            {waitingCard}
            {trialCard}
            <h2 className="mt-6 text-sm font-semibold text-foreground">Available plans</h2>
            <Button variant="outline" className="mt-3 h-auto min-h-11 w-full justify-between p-4" onClick={() => setPreviewPlan("free")}>
              <span>Free</span><span>{formatNaira(0)}</span>
            </Button>
            <div className="mt-3 space-y-3">
              {(["core", "exam"] as BillingPlan[]).filter((plan) => plan !== activePlan).map((plan) => (
                <Button key={plan} type="button" variant="ghost" aria-pressed={selectedPlan === plan} onClick={() => setPreviewPlan(plan)} className={`relative block h-auto w-full overflow-hidden whitespace-normal rounded-3xl border-2 p-5 text-left font-normal shadow-sm transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none ${plan === "exam" ? "border-accent bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground" : "border-accent/50 bg-card hover:bg-card"}`}>
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${plan === "exam" ? "bg-accent text-accent-foreground" : "bg-accent/15 text-accent-ink"}`}>{plan === "exam" ? "Maximum power" : foundingOpen ? "Introductory price" : "Everyday study"}</span>
                  <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                    <h2 className="font-display text-2xl font-bold">TrueFluency {planName(plan)}</h2>
                    <span className="text-right text-sm font-semibold">{formatNaira(plan === "core" ? corePrice : examPrice)}{plan === "core" && foundingOpen ? " first 30 days" : " / 30 days"}</span>
                  </div>
                  <p className={`mt-1 text-xs ${plan === "exam" ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                    {plan === "core" && foundingOpen
                      ? `Then ${formatNaira(coreThen)} every 30 days${seatsLeft !== null ? ` · ${seatsLeft} introductory places remain` : ""}`
                      : plan === "core" ? "For steady weekly revision" : "For exam season and top-grade targets"}
                  </p>
                  <ul className={`mt-3 space-y-1.5 text-xs ${plan === "exam" ? "text-primary-foreground/90" : "text-foreground"}`}>{PLAN_FEATURES[plan].map((line) => <li key={line} className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" /><span>{line}</span></li>)}</ul>
                  <span className={`mt-4 flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold ${plan === "exam" ? "bg-accent text-accent-foreground" : "bg-primary text-primary-foreground"}`}>Choose {planName(plan)}</span>
                </Button>
              ))}
            </div>
            <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">{EVERY_PLAN_LINE}</p>
          </>
        ) : null}

        {step === "review" ? (
          <section className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-ink">Review</p>
            <h1 className="mt-2 font-display text-3xl font-bold">{planName(selectedPlan)} plan</h1>
            <p className="mt-2 text-sm font-semibold text-foreground">
              {formatNaira(price)} for 30 days{introNow ? " · introductory price" : ""}
            </p>
            {introNow ? (
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {formatNaira(price)} is the introductory price for your first 30 days only{seatsLeft !== null ? ` (${seatsLeft} places remain)` : ""}. After that, {autoRenew ? `the next automatic charge is ${formatNaira(thenPrice)}` : `a later purchase costs ${formatNaira(thenPrice)}`}.
              </p>
            ) : null}
            <ul className="mt-5 space-y-3">{PLAN_FEATURES[selectedPlan].map((line) => <li key={line} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /><span>{line}</span></li>)}</ul>

            <fieldset className="mt-5 space-y-2" aria-label="How do you want to pay?">
              {[
                { value: true, title: "Renew automatically every 30 days", body: `${introNow ? `${formatNaira(price)} today, then ${formatNaira(thenPrice)}` : formatNaira(price)} is charged to the same card one day before each 30-day period ends${renewLabel ? `, the first time on ${renewLabel}` : ""}, until you cancel. You can stop it here at any time.` },
                { value: false, title: "Just this month", body: "Pay once for 30 days. Nothing is saved and nothing renews. Bank transfer and USSD always work this way." },
              ].map((o) => (
                <button key={String(o.value)} type="button" role="radio" aria-checked={autoRenew === o.value} onClick={() => { setAutoRenew(o.value); setAgreed(false); }} className={`w-full rounded-xl border p-3 text-left text-sm transition ${autoRenew === o.value ? "border-accent bg-accent/10" : "border-border hover:bg-secondary"}`}>
                  <span className="font-medium">{o.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{o.body}</span>
                </button>
              ))}
            </fieldset>

            <dl className="mt-5 divide-y divide-border rounded-xl border border-border bg-background px-3.5">
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted-foreground">Amount due now</dt>
                <dd className="font-semibold text-foreground">{formatNaira(price)}{introNow ? " (introductory)" : ""}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted-foreground">Next automatic charge</dt>
                <dd className="text-right font-medium text-foreground">
                  {autoRenew
                    ? (renewLabel ? `${formatNaira(thenPrice)} on ${renewLabel} (Lagos time), one day before your first 30 days end. After that, one day before each 30-day period ends.` : termsState === "loading" ? "Loading the exact date…" : "Shown once the terms load")
                    : "None. This purchase does not renew."}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-muted-foreground">Cancellation</dt>
                <dd className="text-right text-foreground">
                  {autoRenew
                    ? "Cancel any time before renewal; access continues through the paid period."
                    : "No cancellation needed. This purchase will not renew."}
                </dd>
              </div>
            </dl>

            <p className="mt-4 rounded-xl bg-secondary p-3 text-xs leading-relaxed text-muted-foreground">
              Secured by Flutterwave · {autoRenew ? "Card (so we can renew it for you)" : "Card · Bank Transfer · USSD"}. You pay on Flutterwave’s secure page; we never see your card number. Your plan starts only after Flutterwave confirms the payment.
              {autoRenew ? " If you delete your account, your plan is cancelled and your saved card is removed, so you are never charged again." : ""}
            </p>
            {consentLine ? (
              <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 border-accent/50 bg-background p-3 text-sm font-medium text-foreground">
                <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} aria-label="I agree to the amounts and schedule" className="mt-0.5" />
                <span className="text-xs font-normal leading-relaxed">{consentLine}</span>
              </label>
            ) : termsState === "loading" ? (
              <p role="status" className="mt-4 flex min-h-11 items-start gap-3 rounded-xl border-2 border-accent/50 bg-background p-3 text-xs leading-relaxed text-foreground">
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>Loading the exact terms… The payment service can take up to a minute to wake up.</span>
              </p>
            ) : (
              <div role="alert" className="mt-4 rounded-xl border-2 border-accent/50 bg-background p-3">
                <p className="text-xs leading-relaxed text-foreground">We couldn’t load the current terms, so there is nothing to agree to yet. Nothing has been charged.</p>
                <Button type="button" variant="outline" className="mt-2 min-h-11 w-full" onClick={() => void loadStatus()}>Try again</Button>
              </div>
            )}
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Billed securely via Flutterwave. Read our <PolicyLinks tabs={["refund", "privacy"]} />.
            </p>
            {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
            <Button disabled={busy || !agreed || !consentLine || (status !== null && !live)} className="mt-4 w-full bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => void pay()}>
              {busy ? "Opening Flutterwave…" : status !== null && !live ? "Payments aren’t live yet" : !consentLine ? "Waiting for the terms" : !agreed ? "Tick the box above to continue" : `Pay ${formatNaira(price)} with Flutterwave`}
            </Button>
            <Button variant="outline" className="mt-2 w-full" onClick={toPlans}>Back to plans</Button>
          </section>
        ) : null}

        {step === "redirecting" ? (
          <div className="py-16 text-center">
            <PaymentVerifyingLoader />
            <h1 className="mt-5 font-display text-2xl font-semibold">Taking you to Flutterwave.</h1>
            <p className="mt-2 text-sm text-muted-foreground">Complete the payment there. You’ll come straight back here.</p>
            {checkoutUrl ? <Button asChild variant="outline" className="mt-6 min-h-11 w-full"><a href={checkoutUrl}>Nothing happening? Open the payment page</a></Button> : null}
            <Button variant="ghost" className="mt-1 min-h-11 w-full" onClick={toPlans}>Cancel and go back</Button>
          </div>
        ) : null}

        {step === "verifying" ? <div className="py-16 text-center"><PaymentVerifyingLoader /><h1 className="mt-5 font-display text-2xl font-semibold">Confirming your payment.</h1><p className="mt-2 text-sm text-muted-foreground">We’re asking Flutterwave. This usually takes a few seconds. Please don’t pay again.</p></div> : null}

        {step === "success" ? (
          <section className="py-10 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success/15 text-success"><Check className="h-8 w-8" /></div>
            <h1 className="mt-5 font-display text-3xl font-bold">You’re on {planName(done?.plan)}.</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {done?.periodEnd ? `Valid until ${formatDate(done.periodEnd)}. ` : ""}
              {done?.autoRenew ? `The next automatic charge is ${formatNaira(done.nextAmount ?? coreThen)}${done.nextRenewalLabel ? ` on ${done.nextRenewalLabel}` : ""}, ${chargeTiming(done.renewalLeadDays)}, and you can stop it here whenever you like.` : "It won’t renew by itself."}
            </p>
            {done?.ref ? (
              <Button variant="outline" className="mt-4 w-full" onClick={() => setReceiptRef(done.ref ?? null)}>
                View receipt{done.receiptNo ? ` · ${done.receiptNo}` : ""}
              </Button>
            ) : null}
            <Button className="mt-6 w-full" onClick={() => navigate("home")}>Back to Home</Button>
          </section>
        ) : null}

        {step === "pending" ? (
          <section className="py-10 text-center">
            <h1 className="font-display text-3xl font-bold">Payment not confirmed yet.</h1>
            <p className="mt-2 text-sm text-muted-foreground">Some banks take a few minutes. Please don’t pay again yet: your plan starts as soon as Flutterwave confirms the payment.</p>
            {current ? <p className="mt-2 break-all text-xs text-muted-foreground">Reference: <span className="font-mono">{current.ref}</span></p> : null}
            {checkNote ? <p role="status" className="mt-2 text-xs text-foreground">{checkNote}</p> : null}
            {current ? <Button className="mt-6 min-h-11 w-full" onClick={() => checkAgain(current.ref)}>Check again</Button> : null}
            {status?.sandbox ? null : <Button variant="outline" className="mt-2 w-full" onClick={() => setProblem({ open: true, ref: current?.ref ?? null })}>Report a payment problem</Button>}
            <Button variant="ghost" className="mt-1 w-full" onClick={toPlans}>Back to plans</Button>
            <Button variant="ghost" className="mt-1 w-full" onClick={() => navigate("support")}>Ask us about this payment</Button>
          </section>
        ) : null}

        {step === "left" ? (
          <section className="py-10 text-center">
            <h1 className="font-display text-3xl font-bold">You came back before paying finished.</h1>
            <p className="mt-2 text-sm text-muted-foreground">If you didn’t pay, there’s nothing else to do. If you did pay, check it before paying again.</p>
            <Button className="mt-6 min-h-11 w-full" onClick={toPlans}>Back to plans</Button>
            {current ? <Button variant="outline" className="mt-2 min-h-11 w-full" onClick={() => checkAgain(current.ref)}>I paid: check my payment</Button> : null}
            {status?.sandbox ? null : <Button variant="ghost" className="mt-1 w-full" onClick={() => setProblem({ open: true, ref: current?.ref ?? null })}>Report a payment problem</Button>}
          </section>
        ) : null}

        {step === "attention" ? (
          <section className="py-10 text-center">
            <h1 className="font-display text-3xl font-bold">{ATTENTION_TEXT[attention].title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{ATTENTION_TEXT[attention].body}</p>
            {current ? <p className="mt-2 break-all text-xs text-muted-foreground">Reference: <span className="font-mono">{current.ref}</span></p> : null}
            {status?.sandbox ? null : <Button className="mt-6 min-h-11 w-full" onClick={() => setProblem({ open: true, ref: current?.ref ?? null })}>Report a payment problem</Button>}
            <Button variant="outline" className="mt-2 w-full" onClick={() => navigate("support")}>Ask us about this payment</Button>
            <Button variant="ghost" className="mt-1 w-full" onClick={() => navigate("home")}>Back to Home</Button>
          </section>
        ) : null}

        {step === "failed" ? (
          <section className="py-10 text-center">
            <h1 className="font-display text-3xl font-bold">Payment not completed</h1>
            <p className="mt-2 text-sm text-muted-foreground">Flutterwave reports that this payment did not go through. If money left your account, report it before paying again.</p>
            <Button className="mt-6 min-h-11 w-full" onClick={toPlans}>Try again</Button>
            {status?.sandbox ? null : <Button variant="outline" className="mt-2 w-full" onClick={() => setProblem({ open: true, ref: current?.ref ?? null })}>Report a payment problem</Button>}
            <Button variant="ghost" className="mt-1 w-full" onClick={() => navigate("support")}>Ask us about payment</Button>
          </section>
        ) : null}
      </div>

      <PlanSheet
        plan={previewPlan}
        audience="account"
        price={previewPlan === "core" ? formatNaira(corePrice) : previewPlan === "exam" ? formatNaira(examPrice) : formatNaira(0)}
        priceNote={previewPlan === "core" ? (corePrice < coreThen ? `first 30 days, then ${formatNaira(coreThen)} every 30 days` : "every 30 days") : previewPlan === "exam" ? "every 30 days" : "always"}
        onOpenChange={(open) => { if (!open) setPreviewPlan(null); }}
        onContinue={() => {
          const plan = previewPlan;
          setPreviewPlan(null);
          if (!plan) return;
          if (plan === "free") { navigate("home"); return; }
          setSelectedPlan(plan);
          setAgreed(false);
          setError(null);
          setStep("review");
          if (!status?.quote && termsState !== "loading") void loadStatus();
        }}
      />
      <ReceiptSheet refCode={receiptRef} onOpenChange={(o) => { if (!o) setReceiptRef(null); }} onReport={(r) => { setReceiptRef(null); setProblem({ open: true, ref: r }); }} />
      <PaymentProblemSheet open={problem.open} onOpenChange={(o) => setProblem((p) => ({ ...p, open: o }))} receipts={status?.receipts ?? []} presetRef={problem.ref ?? ""} />

      <AlertDialog open={stopOpen} onOpenChange={(o) => { if (!busy) setStopOpen(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop automatic renewal?</AlertDialogTitle>
            <AlertDialogDescription>You keep your plan until {formatDate(status?.period_end)}. After that it ends and you won’t be charged again.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep auto-renew</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); void stopRenewal(); }}>Stop auto-renew</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function UpgradeReminderSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { navigate } = useProfile();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader className="pr-6 text-left"><p className="text-xs font-semibold uppercase tracking-wider text-accent-ink">A gentle reminder</p><SheetTitle>A little more room to practise?</SheetTitle><SheetDescription>Core gives you more daily mock sets and clearer answer explanations, whenever you’re ready.</SheetDescription></SheetHeader>
        <SheetFooter className="mt-5 flex-col gap-2 sm:flex-col sm:space-x-0"><Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => { onOpenChange(false); navigate("upgrade"); }}>See plans</Button><Button variant="outline" className="w-full" onClick={() => onOpenChange(false)}>Not now</Button></SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
