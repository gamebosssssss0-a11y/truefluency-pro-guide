import { useProfile } from "@/lib/profile-store";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { PRICE_LINE, TRIAL_LINE } from "@/lib/pricing-copy";
import { FREE_MAX_QUESTIONS, PAID_MAX_QUESTIONS } from "@/lib/entitlements";

/**
 * One-time, purely informational notice that a trial is available to claim. It never
 * grants, extends or changes the trial: that logic lives entirely server-side
 * and is untouched here. Shown once, gated on profile.trialNoticeSeen.
 */
export function TrialWelcomeScreen() {
  const { profile, go, navigate, update } = useProfile();

  const start = () => {
    update({ trialNoticeSeen: true });
    go("dashboard");
    // Continue directly to the first action the student chose in onboarding.
    switch (profile.studyPreference) {
      case "practice": {
        const firstCourse = profile.courses.find((course) => !course.code.toUpperCase().startsWith("GES")) ?? profile.courses[0];
        navigate(firstCourse ? "course-detail" : "add-course", { courseCode: firstCourse?.code ?? null });
        break;
      }
      case "cgpa":
        navigate("cgpa");
        break;
      case "tutor":
        navigate("chatbot");
        break;
      case "flashcards":
        navigate("flashcards");
        break;
      case "reading":
        navigate("library");
        break;
      default:
        navigate("home");
    }
  };

  return (
    <AppShell
      title="Your 7-day full-access trial is ready"
      subtitle={`You can claim a ${TRIAL_LINE} from Plans whenever you are ready.`}
    >
      <div className="space-y-3 rounded-2xl border border-[var(--tf-border-warm)] bg-surface p-4 text-sm leading-relaxed text-[var(--tf-navy)] shadow-sm">
        <p>
          Once you claim it, you get 7 days of full access: unlimited mock tests of up to{" "}
          {PAID_MAX_QUESTIONS} questions, unlimited topic refreshes, and the WHY
          behind every answer.
        </p>
        <details className="rounded-xl border border-border bg-background/60 p-3">
          <summary className="cursor-pointer font-medium text-foreground">On the Free plan</summary>
          <p className="mt-2">
            A free account gets 2 mock sets a day and {FREE_MAX_QUESTIONS} questions per set.
          </p>
          <p className="mt-2 break-words text-xs text-muted-foreground">{PRICE_LINE}</p>
        </details>
      </div>

      <Button
        size="lg"
        className="mt-6 h-12 w-full bg-amber text-cream hover:bg-amber/90"
        onClick={start}
      >
        Got it, let's start
      </Button>
    </AppShell>
  );
}
