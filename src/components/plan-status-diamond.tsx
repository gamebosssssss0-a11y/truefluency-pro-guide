import { cn } from "@/lib/utils";

/** Presentation only: never grants access or changes a subscription. */
export function PlanStatusDiamond({ tier, className }: { tier?: string; className?: string }) {
  const plan = tier === "trial" ? "core" : tier;
  if (plan !== "free" && plan !== "core" && plan !== "exam") return null;
  return (
    <svg
      width="28" height="28" viewBox="0 0 28 28"
      role="img" aria-label={tier === "trial" ? "Prep trial" : plan === "free" ? "Free plan" : plan === "core" ? "Prep plan" : "Mastery plan"}
      className={cn("tf-plan-diamond shrink-0", `tf-plan-diamond--${plan}`, className)}
      fill="none" strokeLinecap="round" strokeLinejoin="round"
    >
      {plan === "free" ? (
        <>
          <circle cx="14" cy="14" r="10.5" fill="var(--card)" stroke="var(--muted-foreground)" strokeWidth="1.4" />
          <path d="M14 3.5V6 M24.5 14H22 M14 24.5V22 M3.5 14H6" stroke="var(--muted-foreground)" strokeWidth="1.4" />
          <path d="M14 8 18 14 14 20 10 14Z" fill="var(--muted)" stroke="var(--foreground)" strokeWidth="1.2" />
          <path d="M14 8V14H10Z" fill="var(--foreground)" />
        </>
      ) : plan === "core" ? (
        <>
          <path d="M14 2.5 25.5 14 14 25.5 2.5 14Z" fill="var(--plan-prep-fill)" stroke="var(--plan-prep-stroke)" strokeWidth="1.6" />
          <path d="M14 5.5 22.5 14 14 22.5 5.5 14Z" fill="var(--plan-prep-accent)" />
          <path d="M14 5.5 14 14 5.5 14Z" fill="var(--plan-jewel-light)" fillOpacity="0.75" />
          <path d="M14 14 22.5 14 14 22.5Z" fill="var(--plan-jewel-dark)" fillOpacity="0.45" />
          <path d="M14 5.5V22.5 M5.5 14H22.5" stroke="var(--plan-jewel-light)" strokeOpacity="0.55" strokeWidth="0.8" />
          <path d="m14 10 4 4-4 4-4-4Z" fill="var(--tf-gold-bright)" stroke="var(--plan-prep-stroke)" strokeWidth="0.8" />
        </>
      ) : (
        <>
          <path d="M14 2.5 23 7.5 25 17 14 25.5 3 17 5 7.5Z" fill="var(--plan-jewel-dark)" stroke="var(--plan-mastery-stroke)" strokeWidth="1.6" />
          <path d="M14 5.5 20.5 9 22 16 14 22.5 6 16 7.5 9Z" stroke="var(--tf-gold-bright)" strokeWidth="0.8" />
          <path d="M14 5.5 14 22.5 6 16 7.5 9Z" fill="var(--tf-gold)" fillOpacity="0.22" />
          <path d="M14 8 16 12 20 14 16 16 14 20 12 16 8 14 12 12Z" fill="var(--tf-gold-bright)" />
          <path d="M5 7.5 7.5 9 M23 7.5 20.5 9 M3 17 6 16 M25 17 22 16" stroke="var(--tf-gold-bright)" strokeWidth="1.2" />
        </>
      )}
    </svg>
  );
}
