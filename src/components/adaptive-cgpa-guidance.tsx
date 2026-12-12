import { useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEntitlement } from "@/hooks/use-entitlement";
import { canonicalCourseCode } from "@/lib/course-code";
import { listMaterialsForCourse } from "@/lib/course-materials";
import { useProfile, type CgpaPlan, type Profile, type CourseTestSettings } from "@/lib/profile-store";
import { storeStudyLaunchIntent } from "@/lib/study-launch";
import { CLUSTERS, dayNumber, finite, projectGradePace, resolvePlanPresets, type CourseStats, type Phase, type Preset } from "@/lib/study-presets";
import { ADAPTIVE_CHANGED, completePlanDays, courseProgress, dismissAdaptiveWeek, evaluateMilestones, getAdaptiveOwner, persistAdaptiveMilestones, prescribeAdaptiveSession, readAdaptiveTelemetry } from "@/lib/study-telemetry";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
function statsFor(profile: Profile, code: string, weakTopics: string[]): CourseStats {
  const key = canonicalCourseCode(code);
  const attempts = profile.attempts.filter((a) => canonicalCourseCode(a.courseCode) === key && finite(a.total) > 0).sort((a, b) => a.submittedAt - b.submittedAt).slice(-3);
  const rollingAccuracy = attempts.length ? attempts.reduce((n, a) => n + finite(a.score), 0) / attempts.length : 0;
  return { attempts: attempts.length, rollingAccuracy, weakTopics };
}
function phaseFor(days: number): Phase { return days <= 3 ? "final_revision" : days > 13 ? "volume" : "simulation"; }

export function AdaptiveCgpaGuidance({ plan, profile, daysLeft, weakTopics }: { plan: CgpaPlan; profile: Profile; daysLeft: number; weakTopics: (code: string) => string[] }) {
  const { navigate, update } = useProfile();
  const { access } = useEntitlement();
  const [version, setVersion] = useState(0);
  const [forceRecovery, setForceRecovery] = useState(false);
  const [queuedOpen, setQueuedOpen] = useState(false);
  const [notes, setNotes] = useState<Record<string, boolean>>({});
  const [now] = useState(() => Date.now());
  const owner = getAdaptiveOwner();
  useEffect(() => { const on = () => setVersion((v) => v + 1); window.addEventListener(ADAPTIVE_CHANGED, on); return () => window.removeEventListener(ADAPTIVE_CHANGED, on); }, []);
  const telemetry = useMemo(() => readAdaptiveTelemetry(owner), [owner, version]);
  const courses = Array.isArray(plan.courses) ? plan.courses : [];
  const result = useMemo(() => {
    const stats: Record<string, CourseStats> = {}; const progress: Record<string, ReturnType<typeof courseProgress>> = {};
    for (const c of courses) { const key = canonicalCourseCode(c.code); stats[key] = statsFor(profile, c.code, weakTopics(c.code)); progress[key] = courseProgress(telemetry.courses[key], now); }
    return resolvePlanPresets(courses, plan, stats, { now, phase: phaseFor(daysLeft), forceRecovery, courses: progress });
  }, [courses, plan, profile, telemetry, now, daysLeft, forceRecovery, weakTopics]);
  useEffect(() => {
    let live = true;
    void Promise.all(courses.map(async (c) => [canonicalCourseCode(c.code), (await listMaterialsForCourse(c.code).catch(() => [])).length > 0] as const)).then((rows) => { if (live) setNotes(Object.fromEntries(rows)); });
    return () => { live = false; };
  }, [courses.map((c) => c.code).join("|")]);
  const planStart = finite(plan.lockedAt ?? plan.createdAt, now);
  const week = Math.max(0, Math.floor((dayNumber(now) - dayNumber(planStart)) / 7));
  useEffect(() => {
    if (!owner) return;
    const top = [...courses].sort((a, b) => b.units - a.units || a.code.localeCompare(b.code))[0];
    const awards = evaluateMilestones(telemetry, { now, planStart, highestLeverageCode: top?.code ?? "", units: Object.fromEntries(courses.map((c) => [canonicalCourseCode(c.code), c.units])), characters: Object.fromEntries(result.presets.map((p) => [canonicalCourseCode(p.course.code), p.character])), targets: Object.fromEntries(result.presets.map((p) => [canonicalCourseCode(p.course.code), p.target])) });
    if (!awards.length) return;
    persistAdaptiveMilestones(owner, awards);
    for (const a of awards.slice(0, 2)) toast.message(a.name, { description: a.copy, duration: 4000 });
  }, [owner, telemetry, result.presets, now, planStart]);

  if (result.semesterUnits <= 0) return <p className="mt-4 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">Add your current semester courses and units to unlock daily presets.</p>;
  const focus = result.presets.filter((p) => p.focused), queued = result.presets.filter((p) => !p.focused);
  const top = focus[0] ?? result.presets[0];
  const projection = projectGradePace(result.presets, plan);
  const allLogs = Object.values(telemetry.courses).flatMap((c) => c.log);
  const lastPlan = Math.max(0, ...allLogs.filter((s) => s.prescribed).map((s) => s.date));
  const missed = lastPlan > 0 && dayNumber(now) - dayNumber(lastPlan) >= 3;
  const showCheckIn = owner && week > 0 && !telemetry.dismissedWeeks.includes(week);
  const prevStart = planStart + (week - 1) * 7 * DAY;
  const gains = result.presets.map((p) => { const log = telemetry.courses[canonicalCourseCode(p.course.code)]?.log.filter((s) => s.date >= prevStart && s.date < prevStart + 7 * DAY) ?? []; const first = log[0], last = log[log.length - 1]; return { code: p.course.code, gain: first && last ? Math.round((last.correct / last.questionsAnswered - first.correct / first.questionsAnswered) * 100) : 0 }; }).sort((a, b) => b.gain - a.gain)[0];

  const launch = (p: Preset, kind: "primary" | "diagnostic" | "keep-warm") => {
    if (!owner) { toast.error("Sign in again to start this plan session."); return; }
    const c = CLUSTERS[p.cluster];
    const topic = p.weakTopics[0];
    const verilo = kind === "primary" ? c.mode === "verilo" : false;
    if (verilo) {
      try { sessionStorage.setItem("truefluency-verilo-pending-prompt", JSON.stringify({ courseCode: p.course.code, prompt: p.cluster === "C12" ? `Plan my next study session for ${p.course.code}` : `Help me make sense of my ${p.course.code} notes` })); } catch { /* chat can still open */ }
      navigate("chatbot", { courseCode: p.course.code }); return;
    }
    const mode = kind === "keep-warm" ? "exam" : kind === "diagnostic" ? "tutor" : c.mode === "verilo" ? "tutor" : c.mode;
    const count = kind === "keep-warm" ? 4 : p.questions;
    const minutes = Math.max(5, Math.ceil(count * (p.character === "calc" ? 3 : p.character === "practical" ? 2 : p.character === "ges" ? .75 : 1.5)));
    const topicFocus = topic && kind === "primary" ? [topic] : [];
    const key = canonicalCourseCode(p.course.code);
    const existing = profile.courseTestSettings[p.course.code] ?? profile.courseTestSettings[key];
    const settings: CourseTestSettings = { mode, questionCount: count, minutes, difficulty: existing?.difficulty ?? "balanced", topicFocus };
    update({ courseTestSettings: { ...profile.courseTestSettings, [p.course.code]: settings } });
    prescribeAdaptiveSession(owner, { courseCode: p.course.code, target: count, mode, timed: mode === "exam" && c.timed, diagnostic: kind === "diagnostic" || p.noData, beganNoData: p.noData, reentry: courseProgress(telemetry.courses[key], now).daysSinceLastSession >= 2, topic: topic ?? "", focusCodes: focus.map((f) => f.course.code), issuedAt: Date.now() });
    storeStudyLaunchIntent({ __v: 1, owner, courseCode: p.course.code, issuedAt: Date.now(), count, minutes, mode, timed: mode === "exam" && c.timed, diagnostic: kind === "diagnostic", filter: p.cluster === "C11" ? "flagged" : topic ? "weakest" : null, quick: kind === "keep-warm", topicFocus });
    navigate("mock-config", { courseCode: p.course.code });
  };

  return (
    <section className="mt-5" aria-labelledby="adaptive-plan-title">
      <h3 id="adaptive-plan-title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Today’s study budget</h3>
      <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">Planned today: ~{result.plannedMinutes} min across {focus.length} {focus.length === 1 ? "course" : "courses"} · Daily cap: {result.cap} min</p>
      {result.alreadyAbove ? <Note>You are already above your {plan.targetCgpa.toFixed(2)} target. Plan switched to Maintenance Mode: light spaced retrieval to protect your lead, not over-studying.</Note> : null}
      {result.unreachable ? <Note>Reaching {plan.targetCgpa.toFixed(2)} in one semester requires a {plan.requiredSemesterGpa.toFixed(2)} GPA, above UI’s 5.00 ceiling. The most you can reach this semester is {result.maxAchievable.toFixed(2)} (straight A’s). A realistic path is two semesters: aim for 4.30+ now, then {plan.targetCgpa.toFixed(2)} next semester. <Button size="sm" variant="outline" className="mt-2 min-h-11 w-full" onClick={() => setForceRecovery(true)}>Apply multi-semester recovery</Button></Note> : null}
      {result.lightLoad ? <Note>Light unit load ({result.semesterUnits} units): each grade shift carries concentrated semester GPA impact.</Note> : null}
      {result.heavyRotation && focus[0] && focus[1] && queued[0] ? <Note>3+ heavy courses active. Today focuses on {focus[0].course.code} and {focus[1].course.code} to stay under {result.cap} min. {queued[0].course.code} rotates in tomorrow.</Note> : null}
      {daysLeft <= 3 ? <Note>Exam in {daysLeft} {daysLeft === 1 ? "day" : "days"}: focus strictly on high-yield patterns, past mistakes, and rest. Avoid heavy cramming.</Note> : null}
      {missed && top ? <Note>Plan recalibrated. Start back with a lighter re-entry set on {top.course.code}.</Note> : null}
      {projection && top ? <Note>{projection.projectedCgpa < plan.targetCgpa && projection.lever ? `Current pace projects ${projection.projectedCgpa.toFixed(2)} vs. ${plan.targetCgpa.toFixed(2)} target. Moving ${projection.lever.course} from ${Math.round(projection.lever.accuracy)}% to 70% closes ${Math.round(projection.lever.closed)}% of that gap.` : projection.projectedCgpa >= plan.targetCgpa ? `Projected ${projection.projectedCgpa.toFixed(2)} (ahead of ${plan.targetCgpa.toFixed(2)}). ${top.course.code} shifted to maintenance so you protect your lead.` : null}</Note> : null}
      {showCheckIn && top ? <Note>Week {week} check-in: {Math.min(5, completePlanDays(telemetry, prevStart, prevStart + 7 * DAY))} of 5 planned days completed · Top gain: {gains?.code ?? top.course.code} ({(gains?.gain ?? 0) >= 0 ? "+" : ""}{gains?.gain ?? 0}% accuracy) · Next week’s #1 lever: {top.course.code}.
        <div className="mt-2 grid gap-2 sm:grid-cols-2"><Button size="sm" className="min-h-11" onClick={() => owner && dismissAdaptiveWeek(owner, week, now, `When I finish afternoon lectures, I will open ${top.course.code} first.`)}>Lock next week’s focus</Button><Button size="sm" variant="ghost" className="min-h-11" onClick={() => owner && dismissAdaptiveWeek(owner, week, now)}>Dismiss</Button></div></Note> : null}
      {telemetry.intentionCue ? <p className="mt-2 text-xs text-muted-foreground">Your cue: {telemetry.intentionCue}</p> : null}
      <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Today’s Focus</h3>
      <div className="space-y-3">{focus.map((p, i) => <PresetCard key={p.course.code} preset={p} slot={`Today’s Focus #${i + 1}`} open={i < 2 || p.highLeverage} hasNotes={notes[canonicalCourseCode(p.course.code)]} free={access?.tier === "free"} onStart={launch} onUpload={() => navigate("course-detail", { courseCode: p.course.code })} sessions={telemetry.courses[canonicalCourseCode(p.course.code)]?.sessionsCompleted ?? 0} />)}</div>
      {queued.length ? <div className="mt-4"><Button variant="ghost" className="min-h-11 w-full justify-between" aria-expanded={queuedOpen} onClick={() => setQueuedOpen((v) => !v)}>Queued Tomorrow ({queued.length}) <ChevronDown className={cn("h-4 w-4 transition-transform duration-200 motion-reduce:transition-none", queuedOpen && "rotate-180")} /></Button>{queuedOpen ? <div className="mt-2 space-y-3">{queued.map((p) => <PresetCard key={p.course.code} preset={p} slot="Queued Tomorrow" open={false} hasNotes={notes[canonicalCourseCode(p.course.code)]} free={access?.tier === "free"} onStart={launch} onUpload={() => navigate("course-detail", { courseCode: p.course.code })} sessions={telemetry.courses[canonicalCourseCode(p.course.code)]?.sessionsCompleted ?? 0} />)}</div> : null}</div> : null}
      {telemetry.earnedMilestones.length ? <details className="mt-5 rounded-2xl border border-border bg-card p-3 text-sm"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-foreground">Milestones earned ({telemetry.earnedMilestones.length})</summary><ul className="space-y-2 text-xs text-muted-foreground">{telemetry.earnedMilestones.map((m) => <li key={m.key}><span className="font-semibold text-foreground">{m.name}:</span> {m.copy}</li>)}</ul></details> : null}
    </section>
  );
}
function Note({ children }: { children: React.ReactNode }) { return <div className="mt-2 flex gap-2 rounded-2xl border border-border bg-card p-3 text-xs leading-relaxed text-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" /><div className="min-w-0">{children}</div></div>; }
function PresetCard({ preset: p, slot, open, hasNotes, free, onStart, onUpload, sessions }: { preset: Preset; slot: string; open: boolean; hasNotes?: boolean; free: boolean; onStart: (p: Preset, k: "primary" | "diagnostic" | "keep-warm") => void; onUpload: () => void; sessions: number }) {
  const [expanded, setExpanded] = useState(open); const c = CLUSTERS[p.cluster];
  const modeLabel = c.mode === "exam" ? "Mock Qs" : "Tutor Qs";
  const noDataCta = p.character === "concept" || p.character === "ges" ? `Map ${p.course.code} Notes in Verilo` : `Run ${p.questions}-Q Diagnostic in Tutor Mode`;
  const quick = slot === "Queued Tomorrow";
  return <article className={cn("rounded-2xl border bg-card p-4 shadow-sm transition-transform duration-[120ms] ease-out active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100", p.highLeverage ? "border-l-4 border-l-primary border-y-border border-r-border" : "border-border")}>
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h4 className="text-sm font-semibold text-foreground">{p.course.code}</h4><p className="break-words text-xs text-muted-foreground">{p.course.name}</p></div><span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground">{p.course.units} units</span></div>
    <div className="mt-2 flex flex-wrap gap-1.5 text-xs tabular-nums"><Pill>{p.days} {p.days === 1 ? "day" : "days"} left</Pill><Pill>{p.noData ? "No practice yet" : `${Math.round(p.accuracy)}%`}</Pill><Pill>Target: {p.course.requiredGrade} · {p.course.requiredPercent}</Pill>{p.highLeverage ? <Pill>+{p.leverage.toFixed(2)} GPA per grade</Pill> : null}{sessions < 3 ? <Pill>Starter Ramp {Math.min(3, sessions + 1)}/3</Pill> : null}</div>
    <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{slot}</p>
    <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">{c.mode === "verilo" ? "Verilo map + " : ""}{p.questions} {modeLabel} + {p.reviewMinutes} min worked review · ~{p.estimatedMinutes} min</p>
    <p className="mt-1 text-xs text-muted-foreground">{p.rationale}</p>
    {p.highLeverage ? <p className="mt-2 text-xs text-foreground">+1 grade here = +{p.leverage.toFixed(2)} semester GPA.</p> : null}
    {!p.weakTopics.length ? <p className="mt-2 text-xs text-muted-foreground">No topic breakdown yet. Upload slides or run a 6-Q baseline to unlock topic targeting.</p> : null}
    {p.noData ? <p className="mt-2 text-xs text-muted-foreground">No attempts logged in {p.course.code} yet. Complete one short baseline (4 to 8 questions) so your daily plan locks onto your real starting level instead of guessing.</p> : null}
    <Button variant="ghost" size="sm" className="mt-2 min-h-11 px-0" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? "Hide breakdown" : "Show breakdown"}</Button>
    {expanded ? <div className="animate-in fade-in-0 duration-200 motion-reduce:animate-none"><div className="mt-1 flex h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true"><span className="bg-primary" style={{ width: `${c.share}%` }} /></div><p className="mt-2 text-xs text-muted-foreground">{c.mix}</p>{sessions < 3 ? <p className="mt-2 text-xs text-foreground">{[0, 1, 2].map((i) => i <= sessions ? "●" : "○").join(" ")} Session {Math.min(3, sessions + 1)} of 3</p> : null}<p className="mt-2 text-xs text-foreground">{p.days <= 3 ? "Exam window plan" : "Weekly goal"}: {c.criterion}</p></div> : null}
    {free && c.mode === "tutor" ? <p className="mt-2 text-xs text-muted-foreground">Free plan: 2 Tutor sessions a day.</p> : null}
    {p.noData && hasNotes === false ? <Button variant="outline" className="mt-3 min-h-11 w-full whitespace-normal" onClick={onUpload}><BookOpen className="mr-2 h-4 w-4" />Upload lecture slides first</Button> : <Button className="mt-3 min-h-11 w-full whitespace-normal" onClick={() => onStart(p, quick ? "keep-warm" : p.noData && (p.character === "calc" || p.character === "practical") ? "diagnostic" : "primary")}>{quick ? "Optional 4-Q keep-warm" : p.noData ? noDataCta : `${c.cta}${c.mode === "verilo" ? "" : ` (${p.questions} Qs)`}`}</Button>}
  </article>;
}
function Pill({ children }: { children: React.ReactNode }) { return <span className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 font-medium text-foreground">{children}</span>; }
