import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProfile } from "@/lib/profile-store";
import { Eye, EyeOff, Loader2, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { deriveSupabasePassword } from "@/lib/supabase-session";

type Tab = "signup" | "login";

const LAST_EMAIL_KEY = "truefluency-last-email";

function readLastEmail(): string {
  try { return localStorage.getItem(LAST_EMAIL_KEY) ?? ""; } catch { return ""; }
}

function rememberLastEmail(em: string) {
  try { localStorage.setItem(LAST_EMAIL_KEY, em); } catch { /* best effort */ }
}

export function IdentityScreen() {
  const { profile, update, go } = useProfile();
  // Only the email is remembered; passwords are left to the browser's own password manager.
  const [savedEmail, setSavedEmail] = useState(readLastEmail);
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const hasLocalAccounts = profile.accounts && profile.accounts.length > 0;
      const returning = localStorage.getItem("truefluency-profile-v2:onboarding-pending") === "1";
      const requested = sessionStorage.getItem("truefluency-open-identity-auth") === "1";
      // If this device has ever signed in an account, prioritize Log In
      if (readLastEmail() || hasLocalAccounts || returning || requested) return "login";
      return "signup";
    } catch {
      return "signup";
    }
  });
  const [authOpen, setAuthOpen] = useState(() => {
    try {
      return !!readLastEmail() ||
        localStorage.getItem("truefluency-profile-v2:onboarding-pending") === "1" ||
        sessionStorage.getItem("truefluency-open-identity-auth") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try { sessionStorage.removeItem("truefluency-open-identity-auth"); }
    catch { /* authentication remains available in the disclosure */ }
  }, []);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(savedEmail);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "signup" | "login" | "guest" | "google">(null);

  const signupHint = passwordHint(password, confirm);
  const signupPasswordOk = password.length >= 8 && confirm === password;


  const finish = (identity: { kind: "email" | "guest"; name: string; email?: string }, extraAccounts?: typeof profile.accounts) => {
    update({ identity, ...(extraAccounts ? { accounts: extraAccounts } : {}) });
    go("goal");
  };

  const withDelay = (kind: "signup" | "login" | "guest", fn: () => void) => {
    setError(null);
    setBusy(kind);
    setTimeout(() => { setBusy(null); fn(); }, 900);
  };

  /** Local record of who has signed in here. It holds no credential. */
  const rememberAccount = (displayName: string, em: string) => {
    const rest = profile.accounts.filter((a) => a.email.toLowerCase() !== em);
    return [...rest, { name: displayName, email: em }];
  };

  const onSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !signupPasswordOk) return;
    const em = email.trim().toLowerCase();
    setError(null);
    setBusy("signup");
    try {
      // The password is stretched in memory and handed straight to Supabase
      // Auth. Nothing usable for sign-in is ever written to this device.
      const secret = await deriveSupabasePassword(em, password);
      const { error: signUpError } = await supabase.auth.signUp({ email: em, password: secret });
      if (signUpError) {
        setError(
          /already/i.test(signUpError.message)
            ? "An account with that email already exists. Try logging in."
            : signUpError.message,
        );
        setBusy(null);
        return;
      }
      setBusy(null);
      rememberLastEmail(em);
      finish({ kind: "email", name: name.trim(), email: em }, rememberAccount(name.trim(), em));
    } catch (err) {
      console.error("[auth] sign-up failed", err);
      setError("We couldn't create your account. Check your connection and try again.");
      setBusy(null);
    }
  };

  const onLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    const em = email.trim().toLowerCase();
    setError(null);
    setBusy("login");
    try {
      const secret = await deriveSupabasePassword(em, password);
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: em,
        password: secret,
      });
      if (signInError || !data.user) {
        setError("Wrong email or password.");
        setBusy(null);
        return;
      }
      rememberLastEmail(em);
      // The profile store keeps the app behind its sign-in screen until this
      // account's own cloud profile has been restored.
      setBusy(null);
    } catch (err) {
      console.error("[auth] sign-in failed", err);
      setError("We couldn't sign you in. Check your connection and try again.");
      setBusy(null);
    }
  };

  const onGoogle = async () => {
    setError(null);
    setBusy("google");
    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (oauthError) {
        console.error("[auth] Google sign-in failed", oauthError);
        setError(oauthError.message);
        setBusy(null);
        return;
      }
      if (data?.url) {
        try { sessionStorage.setItem("truefluency-google-oauth-floor-pending", "1"); }
        catch { /* history floor is best-effort when storage is unavailable */ }
        window.location.href = data.url;
        return;
      }
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user) {
        setError("Google sign-in didn't complete. Tap to try again.");
        setBusy(null);
        return;
      }
      // Reload through the normal startup gate so the active account is
      // restored before any profile or onboarding screen is rendered.
      window.location.reload();
    } catch (err) {
      console.error("[auth] Google sign-in threw", err);
      setError(err instanceof Error ? err.message : "Google sign-in didn't complete.");
      setBusy(null);
    }
  };


  return (
    <AppShell
      title={authOpen ? (tab === "signup" ? "Create your account" : "Welcome back") : "Start studying"}
      subtitle={authOpen
        ? (tab === "login" && savedEmail ? "Sign in with your password or use Google to sync your study data." : "Sign in to sync your progress across devices.")
        : "Continue as a guest now. Add an account later if you want to sync across devices."}
    >
      <button
        onClick={() => withDelay("guest", () => finish({ kind: "guest", name: "Guest" }))}
        disabled={busy !== null}
        className="group mb-5 flex w-full items-center gap-4 rounded-2xl border border-accent/40 bg-accent/5 p-4 text-left shadow-sm transition hover:border-accent hover:shadow-md disabled:opacity-60"
      >
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-accent-foreground">
          {busy === "guest" ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserRound className="h-5 w-5" />}
        </div>
        <div>
          <div className="font-semibold text-foreground">Continue without signing in</div>
          <div className="text-xs text-muted-foreground">Start studying now. Add an account later to sync progress.</div>
        </div>
      </button>

      <details
        open={authOpen}
        onToggle={(event) => setAuthOpen(event.currentTarget.open)}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <summary className="cursor-pointer text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
          Sign in or create an account to sync progress
        </summary>
        <div className="mt-4">
      {/* Existing account creation and sign-in flow, kept in one optional disclosure. */}
      {/* Tabs */}
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(["signup", "login"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setError(null); }}
            className={cn(
              "rounded-lg py-2 text-sm font-semibold transition",
              tab === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {t === "signup" ? "Sign Up" : "Log In"}
          </button>
        ))}
      </div>

      {tab === "signup" ? (
        <form id="tf-auth-signup-form" onSubmit={onSignup} className="space-y-3" autoComplete="on">
          <Field label="Full Name">
            <Input id="tf-signup-name" name="name" type="text" required autoFocus autoComplete="name" placeholder="Ada Okafor" value={name} onChange={(e) => setName(e.target.value)} className="h-12" />
          </Field>
          <Field label="Email Address">
            <Input id="tf-signup-email" name="email" type="email" inputMode="email" required autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username email" placeholder="you@student.ui.edu.ng" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12" />
          </Field>
          <PasswordField id="tf-signup-password" name="password" autoComplete="new-password" password={password} setPassword={setPassword} showPw={showPw} setShowPw={setShowPw} />
          <PasswordField
            id="tf-signup-confirm"
            name="confirm-password"
            autoComplete="new-password"
            label="Confirm password"
            password={confirm}
            setPassword={setConfirm}
            showPw={showPw}
            setShowPw={setShowPw}
            hint={signupHint}
          />
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <Button
            type="submit"
            className="h-12 w-full text-base"
            disabled={busy !== null || !signupPasswordOk}
          >
            {busy === "signup" ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating…</> : "Create Account"}
          </Button>
          <SwitchLine text="Already have an account?" cta="Log In" onClick={() => { setTab("login"); setError(null); }} />
        </form>
      ) : (
        <form id="tf-auth-login-form" onSubmit={onLogin} className="space-y-3" autoComplete="on">
          {savedEmail && email === savedEmail ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/5 px-3 py-2">
              <span className="min-w-0 truncate text-xs font-medium text-foreground">Welcome back, {savedEmail}</span>
              <button
                type="button"
                onClick={() => { try { localStorage.removeItem(LAST_EMAIL_KEY); } catch { /* best effort */ } setSavedEmail(""); setEmail(""); setPassword(""); }}
                className="min-h-11 shrink-0 text-xs font-semibold text-accent-ink underline-offset-2 hover:underline"
              >
                Switch account
              </button>
            </div>
          ) : null}
          <Field label="Email Address">
            <Input id="tf-login-email" name="email" type="email" inputMode="email" required autoFocus={!savedEmail} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username email" placeholder="you@student.ui.edu.ng" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12" />
          </Field>
          <PasswordField id="tf-login-password" name="password" autoComplete="current-password" password={password} setPassword={setPassword} showPw={showPw} setShowPw={setShowPw} />
          <a href="/reset" className="ml-auto flex min-h-11 w-fit items-center text-xs font-semibold text-primary hover:underline">Forgot password?</a>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <Button type="submit" className="h-12 w-full text-base" disabled={busy !== null}>
            {busy === "login" ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in…</> : "Log In"}
          </Button>
          <SwitchLine text="Don't have an account?" cta="Sign Up" onClick={() => { setTab("signup"); setError(null); }} />
        </form>
      )}

      {/* Divider */}
      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs uppercase tracking-wider text-muted-foreground">or</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <button
        type="button"
        onClick={() => void onGoogle()}
        disabled={busy !== null}
        className="mb-3 flex h-12 w-full items-center justify-center gap-3 rounded-2xl border border-border bg-card font-semibold text-foreground shadow-sm transition hover:shadow-md disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleGlyph />}
        <span className="text-[15px]">Continue with Google</span>
      </button>
        </div>
      </details>

    </AppShell>
  );
}

function GoogleGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="var(--tf-google-blue)" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62Z" />
      <path fill="var(--tf-google-green)" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.85.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.34A9 9 0 0 0 9 18Z" />
      <path fill="var(--tf-google-yellow)" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.01-2.34Z" />
      <path fill="var(--tf-google-red)" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.94l3.01 2.34C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function PasswordField({ id, name, autoComplete, password, setPassword, showPw, setShowPw, label = "Password", hint }: {
  id: string; name: string; autoComplete: "new-password" | "current-password";
  password: string; setPassword: (v: string) => void; showPw: boolean; setShowPw: (v: boolean) => void;
  label?: string; hint?: string | null;
}) {
  return (
    <Field label={label}>
      <div className="relative">
        <Input
          id={id}
          name={name}
          autoComplete={autoComplete}
          required
          type={showPw ? "text" : "password"}
          placeholder="At least 8 characters"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-12 pr-11"
        />
        <button
          type="button"
          onClick={() => setShowPw(!showPw)}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
          aria-label={showPw ? "Hide password" : "Show password"}
        >
          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint ? <p className="mt-1.5 text-xs text-destructive">{hint}</p> : null}
    </Field>
  );
}

/**
 * Live sign-up password feedback: one message at a time, the rule that is
 * still missing. Nothing is stored; these values only live in component state.
 */
function passwordHint(password: string, confirm: string): string | null {
  if (password.length > 0 && password.length < 8) return "Use at least 8 characters.";
  if (confirm.length > 0 && confirm !== password) return "Those two passwords do not match.";
  return null;
}

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      {children}
    </div>
  );
}

function SwitchLine({ text, cta, onClick }: { text: string; cta: string; onClick: () => void }) {
  return (
    <p className="text-center text-xs text-muted-foreground">
      {text}{" "}
      <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center px-1 font-semibold text-primary hover:underline">
        {cta}
      </button>
    </p>
  );
}
