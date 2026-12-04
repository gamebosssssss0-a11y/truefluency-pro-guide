import { useEffect, useState } from "react";
import { SonicUnfurlLoader } from "@/components/loading-splash";
import { forgetStoredSession } from "@/lib/session-restore";

/** After this long on a loading screen the student is offered a way out. */
export const STALLED_AFTER_MS = 12_000;

function signInAgain() {
  try {
    forgetStoredSession(window.localStorage);
    window.localStorage.setItem("truefluency-profile-v2:onboarding-step", "identity");
  } catch {
    /* storage blocked: the reload below still gives a clean start */
  }
  window.location.replace("/");
}

/**
 * Loading screen while the session and student profile are confirmed. It never
 * spins for ever: a failure, or a long wait, shows what to do next.
 */
export function SigningInScreen({
  caption = "Signing you in...",
  failed = false,
}: {
  caption?: string;
  /** The account could not be reached; do not pretend we are still working. */
  failed?: boolean;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), STALLED_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (failed || slow) {
    return (
      <main
        data-sign-in-recovery=""
        // Above the cookie notice, which would otherwise sit on top of the buttons on a small phone.
        className="fixed inset-0 z-[60] flex w-full flex-col items-center overflow-y-auto px-6 py-6"
        style={{ backgroundColor: "var(--tf-black)" }}
      >
        <div role="alert" className="my-auto w-full max-w-sm text-center">
          <img src="/truefluency-mark.jpg" alt="" aria-hidden="true" className="mx-auto h-16 w-16 rounded-2xl object-cover" />
          <h1 className="mt-5 font-display text-2xl font-bold" style={{ color: "var(--tf-cream)" }}>
            {failed ? "We couldn't reach your account" : "This is taking longer than usual"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--tf-cream)" }}>
            Your sign-in and study data are still saved on this device. Check your connection, then try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 min-h-12 w-full rounded-xl bg-accent text-sm font-semibold text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={signInAgain}
            className="mt-2 min-h-11 w-full rounded-xl border border-accent/60 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ color: "var(--tf-cream)" }}
          >
            Sign in again
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="relative">
      <div role="status" aria-live="polite">
        <SonicUnfurlLoader busy backgroundColor="var(--tf-black)" caption={caption} />
      </div>
      {/* Works even if the page's scripts never load, which is the one case the timer above cannot cover. */}
      <style>{".tf-late-reload{visibility:hidden;animation:tf-late-reload 0s linear 20s forwards}@keyframes tf-late-reload{to{visibility:visible}}"}</style>
      <a
        href="/"
        className="tf-late-reload absolute inset-x-0 top-6 mx-auto w-fit px-4 py-3 text-sm font-medium underline"
        style={{ color: "var(--tf-cream)" }}
      >
        Taking too long? Reload
      </a>
    </div>
  );
}
