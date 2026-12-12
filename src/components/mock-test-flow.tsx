import { BackButton } from "@/components/ui/back-button";
import { MockGeneratingLoader, StageSteps } from "@/components/loading-state";
import { useEffect, useMemo, useRef, useState } from "react";
import { useProfile, type MockAttempt, type UserCourse, type Difficulty, type CourseTestSettings, type MockMode } from "@/lib/profile-store";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Check, ChevronLeft, ChevronRight, Sparkles, Zap, Trophy, RotateCcw, Quote, X, Lock, History, Calculator as CalcIcon, LayoutGrid, Flame, Snowflake, Flag, AlertCircle, Clock, FileText } from "lucide-react";
import { DialogPod } from "@/components/ui/dialog-pod";
import { HeaderLogo } from "@/components/brand";
import { AiGeneratedLabel, TopicPill } from "@/components/common";
import { ScientificCalculatorSheet, clearCalculatorSession } from "@/components/calculator/scientific-calculator";
import { cn } from "@/lib/utils";
import { timelineDefaults } from "@/lib/personalization";
import { listMaterialsForCourse, type CourseMaterial } from "@/lib/course-materials";
import { SourcePicker } from "@/components/source-picker";
import { apiSource, pickSource, readSourceChoice, useSourceChoice } from "@/lib/material-pick";
import { canUseTutorMode, FREE_TUTOR_PER_DAY, maxSourceFiles } from "@/lib/entitlements";
import { STUDY_QUOTES } from "@/lib/study-quotes";
import { findResumableMockJob, generateMock, getTutorStatus, submitResults, TutorLimitError, type TutorStatus } from "@/lib/backend-api";
import { consumeFeatureQuota } from "@/lib/entitlements.functions";
import { FREE_MAX_QUESTIONS, PAID_MAX_QUESTIONS, EXAM_MAX_QUESTIONS, type QuotaVerdict } from "@/lib/entitlements";
import { PaywallNotice } from "@/components/paywall-notice";
import { ErrorCard } from "@/components/error-card";
import { PRICE_LINE, EXAM_PRICE_LINE } from "@/lib/pricing-copy";
import { useEntitlement } from "@/hooks/use-entitlement";
import { MathText } from "@/components/math-text";
import { ReportQuestionButton } from "@/components/report-question";
import { pausePractice } from "@/lib/study-continuity";
import { supabase } from "@/integrations/supabase/client";
import { difficultyLabelOf, failsQualityCheck, QUALITY_FAIL_NOTICE } from "@/lib/why-blocks";
import { TeachingExplanationBlocks } from "@/components/teaching-explanation";
import { canonicalCourseCode } from "@/lib/course-code";
import { getStreakState } from "@/lib/streak-state";
import { MockShareSheet } from "@/components/mock-share-sheet";
import { MissedPractice } from "@/components/missed-practice";
import { QuestionBoundary } from "@/components/question-boundary";
import { missedQuestions } from "@/lib/attempt-history";
import { getAdaptiveOwner, recordAdaptiveSessionCompletion } from "@/lib/study-telemetry";
import { takeStudyLaunchIntent } from "@/lib/study-launch";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

// The analysis service accepts at most 60 questions per request.
const MAX_GENERATED_QUESTIONS = EXAM_MAX_QUESTIONS;

/* Shared geometry for the mock-test screens. */
const SCREEN = "mx-auto w-full max-w-[52rem] px-4 sm:px-6";
const PROSE = "max-w-[42rem]";
const STATUS = "mx-auto flex min-h-screen w-full max-w-[40rem] flex-col justify-center px-4 sm:px-6";

/* ---------- types ---------- */

export type AIQuestion = {
  id: number;
  topic: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  verification?: {
    status: "verified" | "unverified" | "rejected";
    checkedAgainstMaterial: boolean;
    sourceFileName?: string;
    sourceLocation?: string | null;
    sourceUnavailable?: boolean;
  };
  flagged?: boolean;
  confirmedInvalid?: boolean;
};

/* ---------- helpers ---------- */

function useActiveCourse(): UserCourse | undefined {
  const { profile, activeCourseCode } = useProfile();
  return profile.courses.find((c) => c.code === activeCourseCode);
}

/* ---------- 1. Generation screen ---------- */

const genSteps = [
  "Scanning predicted topics…",
  "Balancing difficulty…",
  "Sampling from past papers…",
  "Compiling your questions…",
];

const QUOTE_CYCLE_MS = 6000;


export function MockGenerationScreen() {
  const course = useActiveCourse();
  const { navigate, profile, update } = useProfile();
  const activeSessionRef = useRef(profile.inProgressTest);
  activeSessionRef.current = profile.inProgressTest;
  const [pct, setPct] = useState(0);
  const [statusIdx, setStatusIdx] = useState(0);
  // Random starting quote on every visit to this screen.
  const [quoteIdx, setQuoteIdx] = useState(() => Math.floor(Math.random() * STUDY_QUOTES.length));

  const [reduceMotion, setReduceMotion] = useState(false);

  // Reuse the SAME analysis already produced during this course's upload step.
  const analysis = course ? profile.courseTopicAnalysis[course.code] : undefined;
  const avgConfidence = analysis?.topics.length
    ? Math.round((analysis.topics.reduce((s, t) => s + t.confidence, 0) / analysis.topics.length) * 100)
    : null;

  const [error, setError] = useState<string | null>(null);
  /** "n of total ready" while the generator is still working. */
  const [readyLine, setReadyLine] = useState<string | null>(null);
  /** True while one generation job is running: blocks a second job. */
  const inFlightRef = useRef(false);
  const [refused, setRefused] = useState<QuotaVerdict | null>(null);
  /** Set when the server says the Free plan's daily Tutor sessions are used up (text from the server). */
  const [tutorUsedUp, setTutorUsedUp] = useState<string | null>(null);
  /** Bumped by "Try again" so the generation effect runs the same request again. */
  const [retryKey, setRetryKey] = useState(0);
  const fetchedRef = useRef(false);
  // How many files this plan may combine (the server enforces it too); read at the moment generation starts.
  const { access: genAccess } = useEntitlement();
  const maxSourceFilesRef = useRef(maxSourceFiles(genAccess?.tier));
  maxSourceFilesRef.current = maxSourceFiles(genAccess?.tier);
  const quoteCycleStartedRef = useRef(Date.now());
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const aliveRef = useRef(true);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);
    };
  }, []);


  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setReduceMotion(media.matches);
    syncPreference();
    media.addEventListener("change", syncPreference);
    return () => media.removeEventListener("change", syncPreference);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    quoteCycleStartedRef.current = Date.now();
    const quoteTimer = window.setInterval(() => {
      quoteCycleStartedRef.current = Date.now();
      setQuoteIdx((current) => (current + 1) % STUDY_QUOTES.length);
    }, QUOTE_CYCLE_MS);
    return () => window.clearInterval(quoteTimer);
  }, [reduceMotion]);

  useEffect(() => {
    // Never replace saved work with a newly generated set. Route back to the
    // active attempt even if another screen reaches this flow unexpectedly.
    if (profile.inProgressTest) {
      toast.message("Practice already in progress", {
        description: `Continue ${profile.inProgressTest.courseCode} before starting another test.`,
      });
      navigate("mock-run", { courseCode: profile.inProgressTest.courseCode });
      return;
    }
    // One job at a time. Retry can only start a new job once the previous one
    // has settled, so a retry never stacks on top of a running request.
    if (!course || fetchedRef.current || inFlightRef.current) return;
    fetchedRef.current = true;
    inFlightRef.current = true;

    const settings = profile.courseTestSettings[course.code];
    const count = settings?.questionCount ?? 20;
    const difficulty = settings?.difficulty ?? "balanced";
    const topicFocus = settings?.topicFocus ?? [];

    // Animate progress bar
    const start = Date.now();
    const total = 3000;
    const animId = setInterval(() => {
      const t = Math.min(0.9, (Date.now() - start) / total);
      setPct(Math.round(t * 100));
      setStatusIdx(Math.min(genSteps.length - 1, Math.floor(t * genSteps.length)));
    }, 60);

    // Fetch materials for this course then call AI
    const run = async () => {
      try {
        const materials = await listMaterialsForCourse(course.code);
        // "Study from": the file the student chose, or the stand-in for all of their files (default: the newest readable file)
        const ready = pickSource(materials, readSourceChoice(course.code), maxSourceFilesRef.current);

        if (!ready) {
          clearInterval(animId);
          setError("No extracted material found for this course. Please upload a PDF or DOCX first.");
          return;
        }

        // A refresh (or a second tab) lands here while the first request is
        // still generating, or finished before its result was picked up. Ask
        // the backend FIRST and carry on with that job: the plan check below
        // would otherwise refuse a student who had already used their last set
        // on this very mock, and a second start would generate (and charge) twice.
        const resumeJobId = await findResumableMockJob(course.code, apiSource(ready).materialId);

        // Daily set limit and question cap are decided on the server; a refusal
        // is a friendly upsell, not an error.
        let allowedCount = Math.min(MAX_GENERATED_QUESTIONS, count);
        if (!resumeJobId) {
          try {
            const verdict = await consumeFeatureQuota({
              // Preview only: the generation service records the usage and is
              // the authoritative gate, so this must not double-count the set.
              data: { feature: "mock_sets", requestedQuestions: count, dryRun: true },
            });
            if (!verdict.allowed) {
              clearInterval(animId);
              setRefused(verdict);
              return;
            }
            if (verdict.allowedQuestions) {
              allowedCount = Math.min(MAX_GENERATED_QUESTIONS, verdict.allowedQuestions);
            }
          } catch (e) {
            console.warn("[mock] couldn't check your plan, continuing", e);
          }
        }

        // Topics the student left out: the topics analysed for THIS upload that are not in the kept list. The
        // backend keeps them out of the slices it reads and drops any question that is really about them.
        const analysis = profile.courseTopicAnalysis[course.code];
        const analysedTopics = analysis && analysis.materialId === ready.id
          ? Array.from(new Set(analysis.topics.map((tp) => tp.topic)))
          : [];
        const excludeTopics = topicFocus.length > 0 ? analysedTopics.filter((tp) => !topicFocus.includes(tp)) : [];
        const topicSections: Record<string, Array<{ title: string; start: number; end: number }>> = {};
        for (const tp of analysis?.topics ?? []) {
          if (tp.sections?.length && (topicFocus.includes(tp.topic) || excludeTopics.includes(tp.topic))) {
            topicSections[tp.topic] = tp.sections.map(({ title, start, end }) => ({ title, start, end }));
          }
        }

        // Shared client: attaches the signed-in bearer token, normalises the
        // profile fields the service expects, and surfaces real error text.
        const questions = await generateMock(
          {
            ...apiSource(ready),                       // one file, or the stand-in id plus the files ticked under "Study from"
            sourceFiles: materials.filter((m) => (ready.selectedIds ?? [ready.id]).includes(m.id)).map((m) => ({ id: m.id, fileName: m.file_name })),
            courseCode: course.code,
            courseName: course.name,
            questionCount: allowedCount,
            mode: canUseTutorMode(genAccess?.tier) ? (settings?.mode ?? "tutor") : "exam",
            difficulty,
            topicFocus,
            excludeTopics,
            topicSections,
            profile: {
              goal: profile.goal,
              timeline: profile.timeline,
              level: profile.level,
              department: profile.department,
            },
          },
          {
            onProgress: ({ ready: done, total }) => {
              if (done === null) return;
              setReadyLine(`${done} of ${total ?? allowedCount} ready`);
            },
            resumeJobId: resumeJobId ?? undefined,
            onNotes: ({ topicWarnings }) => {
              try { toast.message("About the topics you chose", { description: topicWarnings.join(" ") }); } catch { /* ignore */ }
            },
          },
        );

        if (!questions || questions.length === 0) {
          throw new Error("No questions returned from AI");
        }
        // The student may leave while generation is still running. Keep the
        // backend job resumable, but do not save a test they chose to abandon.
        if (!aliveRef.current) return;

        clearInterval(animId);
        setPct(100);

        // A session could have appeared in another tab while this job was
        // running. Keep those saved answers instead of replacing them.
        const activeSession = activeSessionRef.current;
        if (activeSession) {
          toast.message("Practice already in progress", {
            description: `Continue ${activeSession.courseCode} before starting another test.`,
          });
          navigate("mock-run", { courseCode: activeSession.courseCode });
          return;
        }

        // Store the AI questions under this course code so a set generated for
        // one course can never be served during another course's test.
        const analyticsSessionId = crypto.randomUUID();
        void import("@/lib/analytics.functions").then(({ recordAnalytics }) =>
          recordAnalytics({ data: { eventName: "mock_started", courseCode: course.code, materialId: ready.id, attemptId: analyticsSessionId } })
        ).catch(() => undefined);
        void import("@/lib/analytics.functions").then(({ recordAnalytics }) =>
          recordAnalytics({ data: { eventName: "upload_practice", courseCode: course.code, materialId: ready.id } })
        ).catch(() => undefined);

        update({
          aiQuestionsByCourse: {
            ...profileRef.current.aiQuestionsByCourse,
            [course.code]: questions,
          },
          inProgressTest: {
            courseCode: course.code,
            courseTitle: course.name,
            mode: settings?.mode ?? "tutor",
            questionCount: questions.length,
            durationSec: (settings?.minutes ?? 30) * 60,
            startedAt: Date.now(),
            analyticsSessionId,
            answers: Array(questions.length).fill(null),
            currentIndex: 0,
            questionIds: questions.map((q) => q.id),
            questions,
            tutorRetryUsed: Array(questions.length).fill(false),
            source: "ai",
          },
        });

        const elapsedInQuoteCycle = Date.now() - quoteCycleStartedRef.current;
        const quoteFinishDelay = reduceMotion
          ? 400
          : Math.max(400, QUOTE_CYCLE_MS - (elapsedInQuoteCycle % QUOTE_CYCLE_MS));
        navTimerRef.current = window.setTimeout(() => {
          if (!aliveRef.current) return;
          navigate("mock-run", { courseCode: course.code });
        }, quoteFinishDelay);

      } catch (e: unknown) {
        clearInterval(animId);
        if (aliveRef.current) {
          if (e instanceof TutorLimitError) setTutorUsedUp(e.message);
          else setError(e instanceof Error ? e.message : "Something went wrong generating your mock.");
        }
      } finally {
        inFlightRef.current = false;
      }
    };

    run();

    return () => clearInterval(animId);
    // retryKey re-runs the exact same generation request from "Try again".
  }, [course?.code, retryKey]);

  if (refused) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={STATUS}>
          <PaywallNotice
            feature="mock_sets"
            verdict={refused}
            onDismiss={() => navigate("mock-tests")}
            dismissLabel="Back to Mock Tests"
          />
        </div>
      </div>
    );
  }

  if (tutorUsedUp) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={STATUS}>
          <ErrorCard
            title="Tutor sessions used up for today"
            body={tutorUsedUp}
            actionLabel="Practise in Exam mode now"
            onAction={() => {
              // Same course, same settings, Exam mode: nothing else changes and the Tutor allowance is not touched.
              const current = course ? profile.courseTestSettings[course.code] : undefined;
              if (course && current) {
                update({ courseTestSettings: { ...profile.courseTestSettings, [course.code]: { ...current, mode: "exam" } } });
              }
              fetchedRef.current = false;
              setTutorUsedUp(null);
              setPct(0);
              setStatusIdx(0);
              setRetryKey((k) => k + 1);
            }}
            onLink={() => navigate("mock-tests")}
          />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={STATUS}>
          <ErrorCard
            title="Mock didn't finish"
            body={error}
            actionLabel="Try again"
            onAction={() => {
              // Re-issue the same request rather than dumping the student back
              // on the config screen.
              fetchedRef.current = false;
              setError(null);
              setPct(0);
              setStatusIdx(0);
              setRetryKey((k) => k + 1);
            }}
            onLink={() => navigate("mock-tests")}
          />
        </div>
      </div>
    );
  }


  return (
    <div className="study-utility-page tf-visual-phase2 min-h-screen">
      <div className={STATUS}>
        <div className="absolute left-5 top-6 flex items-center gap-2">
          <BackButton onBack={() => window.dispatchEvent(new Event("truefluency-request-mock-leave"))} />
          <HeaderLogo />
        </div>
        <div className="mb-8 text-center">
          <div className="tf-synthesis-radar relative mx-auto mb-4 grid h-36 w-36 place-items-center" aria-hidden="true">
            <span className="tf-radar-ring absolute inset-0 rounded-full border border-accent/25" />
            <span className="tf-radar-ring tf-radar-ring-delay absolute inset-4 rounded-full border border-primary/20" />
            <span className="grid h-20 w-20 place-items-center rounded-full border border-accent/30 bg-accent/10 shadow-lg">
              <MockGeneratingLoader />
            </span>
          </div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Preparing your mock</h1>
          <p className="mt-1 text-sm text-muted-foreground">{course?.code ? canonicalCourseCode(course.code) : ""} · {course?.name}</p>
        </div>
        <Progress value={pct} className="h-2" />
        <p className="mt-3 text-center text-sm text-muted-foreground" aria-live="polite">
          {readyLine ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent-ink">
              <FileText className="h-3 w-3" aria-hidden="true" /> {readyLine}
            </span>
          ) : genSteps[statusIdx]}
        </p>
        <StageSteps
          steps={["Scanning notes and past papers", "Synthesizing exam-level questions", "Calibrating difficulty and rationale"]}
          active={pct >= 100 ? 3 : Math.min(2, Math.floor((pct / 100) * 3))}
        />

        {analysis && analysis.topics.length > 0 ? (
          <div className="mt-6 overflow-hidden rounded-2xl border border-accent/15 bg-card shadow-sm">
            <div className="bg-gradient-to-br from-primary to-primary/85 p-4 text-primary-foreground">
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-accent/25 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-accent">
                <Sparkles className="h-3 w-3" /> Mock prediction ready
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-primary-foreground/15 pt-3">
                <GenStat label="Topics found" value={String(analysis.topics.length)} />
                <GenStat label="Avg prominence" value={`${avgConfidence}%`} />
                <GenStat label="Analyzed" value={new Date(analysis.analyzedAt).toLocaleDateString()} />
              </div>
            </div>
            <div className="p-4">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Top predicted topics
              </div>
              <div className="flex flex-wrap gap-1.5">
                {analysis.topics.slice(0, 5).map((t) => (
                  <TopicPill key={t.topic} label={t.topic} strength={t.confidence} />
                ))}
              </div>
              <AiGeneratedLabel className="mt-3" />
            </div>
          </div>
        ) : null}

        <figure
          key={reduceMotion ? "static-quote" : quoteIdx}
          className={cn(
            "quote-card relative mt-7 overflow-hidden rounded-2xl px-6 py-5 text-center",
            !reduceMotion && "quote-card-cycle",
          )}
        >
          <Quote
            className="pointer-events-none absolute -left-1 -top-2 h-16 w-16 text-accent/25"
            aria-hidden="true"
          />
          <blockquote className="quote-text relative font-display text-base font-semibold leading-relaxed">
            “{STUDY_QUOTES[quoteIdx].quote}”
          </blockquote>
          <figcaption className="relative mt-2 text-xs font-normal text-muted-foreground">
            {STUDY_QUOTES[quoteIdx].author}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

function GenStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-display text-lg font-semibold leading-none">{value}</div>
      <div className="mt-1 text-xs uppercase tracking-wider text-primary-foreground/85 font-medium">{label}</div>
    </div>
  );
}


/* ---------- 2. Config screen ---------- */

/** Question-count range. Anything above the free limit is a future paid tier. */
export const MIN_QUESTIONS = 20;
/** Caps live in @/lib/entitlements so the UI and the server gate can't drift. */
export const MAX_QUESTIONS = EXAM_MAX_QUESTIONS;

export const QUESTION_OPTIONS = [
  { count: FREE_MAX_QUESTIONS, label: "Standard set", minutes: 40 },
  { count: PAID_MAX_QUESTIONS, label: "Core set", minutes: 55 },
  { count: EXAM_MAX_QUESTIONS, label: "Exam set", minutes: 75 },
] as const;

export function defaultMinutesForCount(n: number): number {
  if (n <= FREE_MAX_QUESTIONS) return 40;
  if (n <= PAID_MAX_QUESTIONS) return 55;
  return 75;
}

const DIFFICULTY_OPTIONS: { key: Difficulty; label: string; blurb: string }[] = [
  { key: "gentle", label: "Gentle", blurb: "Ease in" },
  { key: "balanced", label: "Balanced", blurb: "Recommended" },
  { key: "challenging", label: "Challenging", blurb: "Push harder" },
  { key: "exam", label: "Exam-level", blurb: "Full pressure" },
];

// Topics are opt-OUT: every topic in the upload is included by default and
// the student can exclude ones they don't want. topicFocus (what's sent to
// the backend) is therefore [] unless something was excluded — and [] makes
// the backend sample evenly across the WHOLE document (main.py
// sample_across_document) at the same prompt size, so a full-coverage mock
// costs no extra generation time. It used to be "pick exactly 3 topics",
// which blocked the Generate button and narrowed every set to 3 topics.
function smartDefaultsFor(_courseCode: string, _profile: ReturnType<typeof useProfile>["profile"]): CourseTestSettings {
  return {
    questionCount: FREE_MAX_QUESTIONS,
    minutes: defaultMinutesForCount(FREE_MAX_QUESTIONS),
    difficulty: "balanced",
    topicFocus: [],
  };
}

export function MockConfigScreen() {
  const course = useActiveCourse();
  const { navigate, update, profile, back } = useProfile();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [readiness, setReadiness] = useState<"checking" | "ready" | "blocked">("checking");
  const [materials, setMaterials] = useState<CourseMaterial[] | null>(null);
  const [sourceChoice] = useSourceChoice(course?.code ?? "__none__");
  const { access: planAccess } = useEntitlement();
  // The file (or files) the mock will be made from; topics only apply when the analysis belongs to the same choice.
  const readyMaterialId = materials ? pickSource(materials, sourceChoice, maxSourceFiles(planAccess?.tier))?.id ?? null : null;
  const analysisForCourse = course ? profile.courseTopicAnalysis[course.code] : undefined;
  const defaults = useMemo(() => timelineDefaults(profile.timeline), [profile.timeline]);

  useEffect(() => {
    if (!course) {
      navigateRef.current("mock-tests");
      return;
    }
    let cancelled = false;
    setReadiness("checking");
    void listMaterialsForCourse(course.code)
      .then((list) => {
        // A mock only needs an upload whose text has been read: generation
        // samples the whole document itself. Topic analysis (predict) is
        // optional — it only adds topic chips to leave topics out with.
        const allowed = Boolean(pickSource(list, null));
        if (cancelled) return;
        setMaterials(list);
        setReadiness(allowed ? "ready" : "blocked");
        if (!allowed) navigateRef.current("course-detail", { courseCode: course.code });
      })
      .catch((error) => {
        console.error("[mock-config] readiness check failed", error);
        if (cancelled) return;
        setReadiness("blocked");
        navigateRef.current("course-detail", { courseCode: course.code });
      });
    return () => { cancelled = true; };
  }, [course?.code, analysisForCourse?.materialId, analysisForCourse?.analyzedAt]);

  const smart = useMemo(
    () => (course ? smartDefaultsFor(course.code, profile) : null),
    [course?.code],
  );
  const remembered = course ? profile.courseTestSettings[course.code] : undefined;
  const initial = remembered ?? smart!;

  const { access, maxQuestionsPerSet } = useEntitlement();
  const examDefaultsAppliedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!course || !access || remembered || launchIntent || examDefaultsAppliedFor.current === course.code) return;
    const isExam = access.tier === "exam";
    const isCoreAccess = access.tier === "core" || access.tier === "trial";
    if (!isExam && !isCoreAccess) return;
    examDefaultsAppliedFor.current = course.code;
    const defaultCount = isExam ? EXAM_MAX_QUESTIONS : PAID_MAX_QUESTIONS;
    setCount(defaultCount);
    setMinutes(defaultMinutesForCount(defaultCount));
    setDifficulty(isExam ? "exam" : "challenging");
  }, [access?.tier, course?.code, remembered]);
  const [launchIntent] = useState(() => course ? takeStudyLaunchIntent(getAdaptiveOwner(), course.code) : null);
  const initialCount = launchIntent?.count ?? (QUESTION_OPTIONS.some((o) => o.count === (initial?.questionCount ?? FREE_MAX_QUESTIONS))
    ? (initial?.questionCount ?? FREE_MAX_QUESTIONS)
    : FREE_MAX_QUESTIONS);
  const [count, setCount] = useState(initialCount);
  const [minutes, setMinutes] = useState(launchIntent?.minutes ?? initial?.minutes ?? defaultMinutesForCount(initialCount));
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? "balanced");
  // Tutor is open to every known plan; Free gets FREE_TUTOR_PER_DAY sessions a day and the SERVER counts them. Until the plan has loaded the picker waits (Exam mode).
  const tutorLocked = !canUseTutorMode(access?.tier);
  const [mode, setMode] = useState<MockMode>(launchIntent?.mode ?? initial?.mode ?? "exam");
  const [tutorStatus, setTutorStatus] = useState<TutorStatus | null>(null);
  useEffect(() => { if (tutorLocked) setMode("exam"); }, [tutorLocked]);
  useEffect(() => {
    if (access?.tier !== "free") { setTutorStatus(null); return; }
    let live = true;
    void getTutorStatus().then((s) => { if (live) setTutorStatus(s); });
    return () => { live = false; };
  }, [access?.tier]);
  const freeTutorLeft = access?.tier === "free" && tutorStatus?.counting ? tutorStatus.remaining : null;
  const freeTutorUsedUp = freeTutorLeft !== null && freeTutorLeft <= 0;
  useEffect(() => { if (freeTutorUsedUp) setMode("exam"); }, [freeTutorUsedUp]);
  const mockLimit = access?.dailyLimits.mock_sets ?? null;
  const mocksUsedToday = access?.usageToday.mock_sets ?? 0;
  const mockCapReached = !!access && mockLimit !== null && mocksUsedToday >= mockLimit;
  const nextTierName = access?.tier === "exam" ? null : access?.tier === "free" ? "Core" : "Exam";

  // Topic options come from THIS course's stored analysis, not from a
  // previously generated question set (which may belong to another course).
  // Only when the analysis belongs to the upload the mock will use — topics
  // from an older upload would point the generator at the wrong material.
  const ALL_TOPICS = useMemo(
    () =>
      analysisForCourse && readyMaterialId && analysisForCourse.materialId === readyMaterialId
        ? Array.from(new Set(analysisForCourse.topics.map((t) => t.topic)))
        : [],
    [analysisForCourse, readyMaterialId],
  );
  // A remembered non-empty topicFocus means "these were kept", so everything
  // else in today's topic list starts out excluded.
  const [excludedRaw, setExcluded] = useState<string[]>(() => {
    const kept = launchIntent?.topicFocus ?? initial?.topicFocus ?? [];
    return kept.length ? ALL_TOPICS.filter((t) => !kept.includes(t)) : [];
  });
  // The topic list only arrives after the readiness check, so restore a
  // remembered "left out" choice once, when it first appears.
  const restoredExclusions = useRef(false);
  useEffect(() => {
    if (restoredExclusions.current || ALL_TOPICS.length === 0) return;
    restoredExclusions.current = true;
    const kept = launchIntent?.topicFocus ?? initial?.topicFocus ?? [];
    if (kept.length) setExcluded(ALL_TOPICS.filter((t) => !kept.includes(t)));
  }, [ALL_TOPICS]);
  // Ignore exclusions for topics a re-analysis no longer lists.
  const excluded = excludedRaw.filter((t) => ALL_TOPICS.includes(t));
  const topicFocus = excluded.length ? ALL_TOPICS.filter((t) => !excluded.includes(t)) : [];

  useEffect(() => {
    setCount((c) => Math.min(c, maxQuestionsPerSet));
  }, [maxQuestionsPerSet]);

  useEffect(() => {
    setCount((c) => Math.min(c, maxQuestionsPerSet));
    if (access?.tier === "free") {
      setDifficulty("balanced");
    } else if ((access?.tier === "core" || access?.tier === "trial") && difficulty === "exam") {
      setDifficulty("challenging");
    }
  }, [maxQuestionsPerSet, access?.tier, difficulty]);

  useEffect(() => {
    setMinutes((m) => Math.max(launchIntent ? 5 : 15, Math.min(75, m)));
  }, []);

  if (!course || !smart || readiness !== "ready") return null;

  const resetToDefaults = () => {
    const isExam = access?.tier === "exam";
    const isCoreAccess = access?.tier === "core" || access?.tier === "trial";
    const defaultCount = isExam ? EXAM_MAX_QUESTIONS : isCoreAccess ? PAID_MAX_QUESTIONS : smart.questionCount;
    setCount(defaultCount);
    setMinutes(defaultMinutesForCount(defaultCount));
    setDifficulty(isExam ? "exam" : isCoreAccess ? "challenging" : smart.difficulty);
    setExcluded([]);
  };

  const toggleExcluded = (t: string) => {
    setExcluded((cur) => {
      if (cur.includes(t)) return cur.filter((x) => x !== t);
      // Never exclude the last remaining topic — that would leave nothing to ask about.
      if (ALL_TOPICS.length - cur.length <= 1) return cur;
      return [...cur, t];
    });
  };

  const difficultyLabel = DIFFICULTY_OPTIONS.find((d) => d.key === difficulty)?.label ?? "Balanced";


  const generate = () => {
    const effectiveCount = Math.min(count, maxQuestionsPerSet);
    const effectiveDifficulty: Difficulty =
      access?.tier === "exam"
        ? difficulty
        : access?.tier === "core" || access?.tier === "trial"
          ? difficulty === "exam" ? "challenging" : difficulty
          : "balanced";
    if (mockCapReached) { navigate("upgrade"); return; }
    const nextSettings: CourseTestSettings = {
      mode: tutorLocked ? "exam" : mode,
      questionCount: effectiveCount,
      minutes,
      difficulty: effectiveDifficulty,
      topicFocus,
    };
    update({
      courseTestSettings: { ...profile.courseTestSettings, [course.code]: nextSettings },
    });
    navigate("mock-gen", { courseCode: course.code });
  };

  return (
    <div className="study-utility-page tf-visual-phase2 min-h-screen">
      <div className={`${SCREEN} pb-16 pt-6`}>
        <div className="mb-4 flex items-center gap-2">
          <HeaderLogo />
          <BackButton onBack={back} />
        </div>

        <section className="tf-studio-hero relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent-ink">
              {canonicalCourseCode(course.code)}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-sand/60 px-3 py-1 text-xs font-medium text-foreground">
              <FileText className="h-3 w-3" aria-hidden="true" /> {materials?.length ?? 0} {materials?.length === 1 ? "file" : "files"}
            </span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Customize your test</h1>
          <p className="mt-1 text-sm text-muted-foreground">{course.name} · questions are drawn from the files you choose below.</p>
          {launchIntent ? (
            <p className="mt-2 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-foreground">Today’s CGPA plan: {Math.min(count, maxQuestionsPerSet)} questions{launchIntent.quick ? " · quick keep-warm" : ""}{launchIntent.diagnostic ? " · baseline" : ""}. Your plan limits still apply.</p>
          ) : null}
          {defaults.toneLine ? (
            <p className="mt-2 text-[12px] italic text-muted-foreground">{defaults.toneLine}</p>
          ) : null}
        </section>

        <div className="mt-6 space-y-5 rounded-2xl border border-border bg-card p-4">
          {/* One of your files, or all of them: the questions come from what you pick here. */}
          <SourcePicker courseCode={course.code} files={materials} showSingle />

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Questions
            </label>
            <div className="grid grid-cols-3 gap-2">
              {QUESTION_OPTIONS.map(({ count: n, label }) => {
                const locked = n > maxQuestionsPerSet;
                const on = count === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        navigate("upgrade");
                        return;
                      }
                      setCount(n);
                      setMinutes(defaultMinutesForCount(n));
                    }}
                    className={cn(
                      "relative overflow-hidden rounded-xl border p-3 text-left transition",
                      on ? "border-accent bg-accent/10" : "border-border bg-background hover:border-accent/50",
                      locked && "bg-sand/40 opacity-70",
                    )}
                  >
                    {locked ? (
                      <span className="absolute right-2 top-2 text-amber">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    ) : null}
                    <div className="font-display text-xl font-semibold text-foreground">{n}</div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      {locked ? (n === EXAM_MAX_QUESTIONS ? "Exam plan" : "Core plan") : label}
                    </div>
                  </button>
                );
              })}
            </div>
            {maxQuestionsPerSet < EXAM_MAX_QUESTIONS ? (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted-foreground">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{access?.tier === "core" || access?.tier === "trial" ? EXAM_PRICE_LINE : PRICE_LINE}</span>
              </p>
            ) : null}
          </div>


          <div>
            <ConfigSlider label="Duration" unit="minutes" value={minutes} min={15} max={75} step={5} onChange={setMinutes} />
            <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-sand/60 px-3 py-2 text-xs text-foreground">
              <Clock className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
              Pace: about {(minutes / Math.max(1, count)).toFixed(1)} minutes per question
            </p>
          </div>

          <fieldset>
            <legend className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Practice mode</legend>
            <div className="grid grid-cols-2 gap-2">
              {([
                {
                  key: "tutor",
                  title: "Tutor",
                  detail: tutorLocked
                    ? "See an explanation after each answer."
                    : access?.tier === "free"
                      ? freeTutorUsedUp
                        ? `You've used today's ${FREE_TUTOR_PER_DAY} Tutor sessions. Exam mode is still open, and Tutor refills tomorrow.`
                        : `See an explanation after each answer. Free includes ${FREE_TUTOR_PER_DAY} Tutor sessions a day${freeTutorLeft !== null ? ` (${freeTutorLeft} left today)` : ""}.`
                      : "See an explanation after each answer.",
                },
                { key: "exam", title: "Exam", detail: "Review answers after you finish." },
              ] as const).map((option) => (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={mode === option.key}
                  aria-label={option.key === "tutor" && freeTutorUsedUp ? "Tutor mode, used up for today" : undefined}
                  aria-disabled={option.key === "tutor" && (tutorLocked || freeTutorUsedUp) ? true : undefined}
                  onClick={() => {
                    if (option.key === "tutor" && (tutorLocked || freeTutorUsedUp)) return;       // waiting for the plan, or today's Free sessions are used up
                    setMode(option.key);
                  }}
                  className={cn(
                    "relative min-h-11 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
                    mode === option.key ? "border-accent bg-accent/10" : "border-border bg-background hover:border-accent/50",
                    option.key === "tutor" && (tutorLocked || freeTutorUsedUp) && "bg-sand/40 opacity-70",
                  )}
                >
                  {option.key === "tutor" && access?.tier === "free" ? (
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber/15 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                      {freeTutorUsedUp ? <Lock className="h-3 w-3 text-amber" aria-hidden="true" /> : null} {FREE_TUTOR_PER_DAY} a day
                    </span>
                  ) : null}
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    {option.key === "tutor" ? <Sparkles className="h-4 w-4 text-accent-ink" aria-hidden="true" /> : <Clock className="h-4 w-4 text-accent-ink" aria-hidden="true" />}
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{option.detail}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Difficulty</label>
            <div className="grid grid-cols-2 gap-2">
              {DIFFICULTY_OPTIONS.map((d) => {
                const on = difficulty === d.key;
                const locked =
                  access?.tier === "free"
                    ? d.key !== "balanced"
                    : access?.tier !== "exam" && d.key === "exam";
                return (
                  <button key={d.key} type="button" disabled={locked}
                    onClick={() => locked ? navigate("upgrade") : setDifficulty(d.key)}
                    className={cn("rounded-xl border p-2.5 text-left transition", on ? "border-accent bg-accent/10" : "border-border bg-background hover:border-accent/50", locked && "opacity-60")}>
                    <div className="flex items-center gap-1 text-sm font-semibold text-foreground">{d.label}{locked ? <Lock className="h-3 w-3" aria-hidden="true" /> : null}</div>
                    <div className="text-xs text-muted-foreground">{locked ? "Included with a higher plan" : d.blurb}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {ALL_TOPICS.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Topics
              </label>
              <p className="mb-2 text-xs text-muted-foreground">
                {excluded.length === 0
                  ? "Questions cover your whole upload. Tap a topic to leave it out."
                  : `Leaving out ${excluded.length} topic${excluded.length > 1 ? "s" : ""}. Tap again to include.`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALL_TOPICS.map((t) => {
                  const out = excluded.includes(t);
                  const lastOne = !out && ALL_TOPICS.length - excluded.length <= 1;
                  return (
                    <button key={t} type="button" onClick={() => toggleExcluded(t)} disabled={lastOne}
                      aria-pressed={!out}
                      className={cn("rounded-full border px-2.5 py-1 text-xs transition",
                        out
                          ? "border-border bg-background text-muted-foreground line-through opacity-60"
                          : "border-accent bg-accent/15 text-accent-foreground hover:border-accent/50")}>
                      {t}
                    </button>
                  );
                })}
              </div>
              {excluded.length > 0 ? (
                <button type="button" onClick={() => setExcluded([])}
                  className="mt-2 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Include all topics
                </button>
              ) : null}
            </div>
          )}

          {ALL_TOPICS.length === 0 && analysisForCourse && readyMaterialId && analysisForCourse.materialId !== readyMaterialId ? (
            <p className="rounded-xl border border-dashed border-border bg-background p-3 text-xs text-muted-foreground">
              Your predicted topics were made for a different choice of files. To pick topics for this choice, open the course page and tap Analyze.
              You can still generate a test from it now.
            </p>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Question type</label>
            <div className="rounded-xl border border-dashed border-border bg-background p-3 text-xs text-muted-foreground">
              Multiple choice. More formats coming soon.
            </div>
          </div>

          <button type="button" onClick={resetToDefaults}
            className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            <RotateCcw className="h-3 w-3" /> Reset to default
          </button>
        </div>

        {profile.inProgressTest ? (
          <div className="mt-5 rounded-2xl border border-accent/40 bg-accent/10 p-4">
            <div className="text-sm font-semibold text-foreground">
              {canonicalCourseCode(profile.inProgressTest.courseCode)} test in progress
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Your answers and remaining time are saved. Finish or submit that test before starting a new set.
            </p>
            <Button
              size="lg"
              className="mt-3 w-full"
              onClick={() => {
                const inProgress = profile.inProgressTest;
                if (inProgress) navigate("mock-run", { courseCode: inProgress.courseCode });
              }}
            >
              Resume test
            </Button>
          </div>
        ) : mockCapReached ? (
          <div role="status" className="mt-5 rounded-2xl border border-amber/50 bg-card p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Lock className="h-4 w-4 text-amber" aria-hidden="true" /> Daily Mock Limit Reached
            </div>
            <p className="mt-1 text-sm text-foreground">
              You have used all {mockLimit} of your mock tests for today. Your daily quota refreshes at midnight (Lagos WAT).
            </p>
            {nextTierName ? (
              <Button size="lg" className="mt-3 min-h-11 w-full bg-amber text-cream hover:bg-amber/90" onClick={() => navigate("upgrade")}>
                Upgrade to {nextTierName} Plan
              </Button>
            ) : null}
          </div>
        ) : (
          <Button size="lg" className="mt-5 h-auto min-h-14 w-full rounded-2xl py-4 shadow-md transition-all active:scale-[0.99]" onClick={generate}>
            <Zap className="mr-2 h-4 w-4" />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-base font-semibold">Generate {count}-Question Mock</span>
              <span className="text-xs font-normal opacity-90">
                {count} questions · {minutes} min · {difficultyLabel}
                {excluded.length > 0 ? ` · ${topicFocus.length} of ${ALL_TOPICS.length} topics` : ""}
              </span>
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}

function ConfigSlider({ label, unit, value, min, max, step, onChange, hardCeiling }: {
  label: string; unit: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
  /** Values above this are shown on the track but cannot be selected. */
  hardCeiling?: number;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</label>
        <span className="font-display text-2xl font-semibold text-primary">
          {value} <span className="text-xs font-medium text-muted-foreground">{unit}</span>
        </span>
      </div>
      <input type="range" min={min} max={hardCeiling ?? max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full accent-accent" />
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{min}</span>
        {hardCeiling && hardCeiling < max ? (
          <span className="inline-flex items-center gap-1">
            {hardCeiling}
            <span className="rounded-full bg-muted px-1.5 py-0.5 font-semibold uppercase tracking-wider">
              {max} soon
            </span>
          </span>
        ) : (
          <span>{max}</span>
        )}
      </div>
    </div>
  );
}

/* ---------- 3. Run screen ---------- */

/** Changes only at 5 minutes, 1 minute and 30 seconds, so it is announced once at each. */
function timeWarning(remaining: number, duration: number): string {
  for (const [limit, words] of [[30, "30 seconds left"], [60, "1 minute left"], [300, "5 minutes left"]] as const) {
    if (duration > limit && remaining <= limit) return words;
  }
  return "";
}

export function MockRunScreen() {
  const { profile, update, navigate, setTutorSnapshot, recordStudyActivity } = useProfile();
  const t = profile.inProgressTest;
  // Legacy sessions without a mode retain the existing end-only answer reveal. Whether a Free student really HAS Tutor explanations is decided by the
  // server when the set is made (it withholds them from Exam mode and past the daily limit), so what is saved with the session is what is shown.
  const mode: MockMode = t?.mode ?? "exam";
  // Only this course's generated set, so questions never cross courses.
  const aiQuestions: AIQuestion[] = t ? (t.questions ?? profile.aiQuestionsByCourse[t.courseCode] ?? []) : [];

  const [now, setNow] = useState(Date.now());
  const [mapOpen, setMapOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const calcSessionId = t ? (t.analyticsSessionId ?? String(t.startedAt)) : "none";
  useEffect(() => () => clearCalculatorSession(calcSessionId), [calcSessionId]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [questionDirection, setQuestionDirection] = useState<"next" | "prev" | "none">("none");
  const submittedRef = useRef(false);
  const updateRef = useRef(update);
  const testRef = useRef(t);
  updateRef.current = update;
  testRef.current = t;

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  // Freeze the active-time clock whenever the runner is hidden or unmounted.
  // A ref keeps this lifecycle listener independent of answer/index updates.
  useEffect(() => {
    const pause = () => {
      const current = testRef.current;
      // Submission clears inProgressTest before async persistence finishes.
      // The unmount cleanup must not pause and resurrect that submitted test.
      if (!current || current.isPaused || submittedRef.current) return;
      const resumedAt = current.resumedAt ?? current.startedAt;
      const elapsedSec = (current.elapsedSec ?? 0) + Math.max(0, Math.floor((Date.now() - resumedAt) / 1000));
      const paused = { ...current, elapsedSec, resumedAt: undefined, isPaused: true };
      testRef.current = paused;
      updateRef.current({ inProgressTest: paused });
    };
    const onVisibility = () => { if (document.visibilityState !== "visible") pause(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", pause);
      pause();
    };
  }, []);

  // Persist current state periodically without changing the active-time baseline.
  useEffect(() => {
    if (!t) return;
    const id = window.setInterval(() => { const current = testRef.current; if (current) updateRef.current({ inProgressTest: { ...current } }); }, 15_000);
    return () => window.clearInterval(id);
  }, [Boolean(t)]);

  const remaining = useMemo(() => {
    if (!t) return 0;
    const baseElapsed = t.elapsedSec ?? 0;
    const activeSince = t.isPaused ? 0 : Math.max(0, Math.floor((now - (t.resumedAt ?? t.startedAt)) / 1000));
    return Math.max(0, t.durationSec - baseElapsed - activeSince);
  }, [t, now]);

  // Use AI questions instead of hardcoded sampleQuestions
  const questions = useMemo(() => {
    if (!t) return [];
    if (t.questions?.length) return t.questions;
    if (aiQuestions.length === 0) return [];
    return t.questionIds.map((id) => aiQuestions.find((q) => q.id === id)).filter(Boolean) as AIQuestion[];
  }, [t, aiQuestions]);

  const discardTest = () => {
    if (!t || submittedRef.current) return;
    submittedRef.current = true;
    update({ inProgressTest: null });
    navigate("mock-tests", { courseCode: t.courseCode });
  };

  const submit = async (trigger: "student" | "time-up" = "student") => {
    if (!t || submittedRef.current) return;
    const answeredBeforeSubmit = t.answers.filter((answer) => answer !== null && answer !== undefined).length;
    if (answeredBeforeSubmit === 0) {
      if (trigger === "student") {
        toast.error("Answer at least one question before submitting. Your test is still here.");
        return;
      }
      toast.error("Time ran out before any question was answered, so there was nothing to mark.");
      discardTest();
      return;
    }
    submittedRef.current = true;

    let correct = 0;
    const topicMap = new Map<string, { correct: number; total: number }>();
    questions.forEach((q, i) => {
      if (t.answers[i] === q.correct_index) correct += 1;
      // A question the student never answered says nothing about the topic: it still counts against the
      // score above, but not as a "weak topic" (a blank submission used to mark every topic as failed).
      if (t.answers[i] === null || t.answers[i] === undefined) return;
      const bucket = topicMap.get(q.topic) ?? { correct: 0, total: 0 };
      bucket.total += 1;
      if (t.answers[i] === q.correct_index) bucket.correct += 1;
      topicMap.set(q.topic, bucket);
    });
    const score = Math.round((correct / Math.max(1, questions.length)) * 100);

    const topics = Array.from(topicMap.entries()).map(([topic, b]) => ({
      topic, score: Math.round((b.correct / b.total) * 100),
    }));

    const attempt: MockAttempt = {
      id: crypto.randomUUID(),
      courseCode: t.courseCode,
      courseTitle: t.courseTitle,
      score,
      correct,
      total: questions.length,
      submittedAt: Date.now(),
      topics,
      // Snapshot the exact questions and selections so the review screen can
      // replay this attempt without regenerating anything.
      questions: questions.map((q, i) => ({ ...q, flagged: Boolean(q.flagged) })),
      answers: questions.map((_, i) => t.answers[i] ?? null),
      flaggedQuestionIndexes: questions.flatMap((q, i) => q.flagged ? [i] : []),
      settings: profile.courseTestSettings[t.courseCode],
    };


    const newTopicScores = [...profile.topicScores];
    for (const tp of topics) {
      const idx = newTopicScores.findIndex((s) => s.course === t.courseCode && s.topic === tp.topic);
      const entry = { course: t.courseCode, topic: tp.topic, score: tp.score };
      if (idx >= 0) newTopicScores[idx] = entry; else newTopicScores.push(entry);
    }

    const avg = (() => {
      const rel = [...profile.attempts, attempt].filter((a) => a.courseCode === t.courseCode && (a.answers
        ? a.answers.filter((answer) => answer !== null && answer !== undefined).length >= 5
        : a.total >= 5));
      return rel.reduce((s, a) => s + a.score, 0) / rel.length;
    })();
    const mastered = profile.masteredCourses.slice();
    if (avg >= 70 && !mastered.includes(t.courseCode)) mastered.push(t.courseCode);

    update({
      attempts: [...profile.attempts, attempt],
      topicScores: newTopicScores,
      inProgressTest: null,
      lastResultId: attempt.id,
      hasCompletedFirstMock: true,
      masteredCourses: mastered,
    });
    recordStudyActivity();
    const adaptiveOwner = getAdaptiveOwner();
    const answeredIndexes = questions.flatMap((_, i) => t.answers[i] === null || t.answers[i] === undefined ? [] : [i]);
    if (adaptiveOwner && answeredIndexes.length > 0) {
      const missedBefore = new Set(profile.attempts.filter((a) => canonicalCourseCode(a.courseCode) === canonicalCourseCode(t.courseCode)).flatMap((a) => (a.questions ?? []).flatMap((q, i) => a.answers?.[i] !== null && a.answers?.[i] !== undefined && a.answers[i] !== q.correct_index ? [q.question.trim().toLowerCase()] : [])));
      recordAdaptiveSessionCompletion(adaptiveOwner, t.courseCode, {
        id: attempt.id, date: attempt.submittedAt, mode: t.mode ?? "exam", timed: (t.mode ?? "exam") === "exam",
        questionsAnswered: answeredIndexes.length, correct: answeredIndexes.filter((i) => t.answers[i] === questions[i]?.correct_index).length,
        topic: [...topics].sort((a, b) => a.score - b.score)[0]?.topic ?? "",
        fixedMistakeIds: answeredIndexes.flatMap((i) => { const q = questions[i]; const id = q?.question.trim().toLowerCase(); return q && id && t.answers[i] === q.correct_index && missedBefore.has(id) ? [id] : []; }),
      });
    }

    // The result is saved locally first; display it while cloud persistence and
    // the remaining follow-up work continue in the background.
    navigate("mock-result", { courseCode: t.courseCode });

    // Two writes belong to a submitted mock, in the same handler:
    // 1. the attempt row (History reads this),
    // 2. meaningful study activity (recorded locally above, then synchronized).
    // (The daily mock-set count is recorded by the generation service.)
    let attemptSaved = false;
    try {
      const { pushMockAttempt } = await import("@/lib/cloud-sync");
      await pushMockAttempt(attempt);
      attemptSaved = true;
    } catch (error) {
      console.error("[mock] attempt save failed", error);
      toast.error("Couldn't save this test to your account.", {
        duration: 15000,
        action: {
          label: "Retry",
          onClick: () => {
            void import("@/lib/cloud-sync")
              .then(({ pushMockAttempt }) => pushMockAttempt(attempt))
              .then(() => toast.success("Test saved to your account."))
              .catch(() => toast.error("Still couldn't save. Check your connection and try again."));
          },
        },
      });
    }

    // No daily-count write here any more. The generation service already
    // recorded this set (when it succeeded); counting it again on submit made
    // every finished mock cost TWO of a free student's daily sets.
    if (attemptSaved && t.analyticsSessionId) {
      void import("@/lib/analytics.functions").then(({ recordAnalytics }) =>
        recordAnalytics({ data: { eventName: "mock_submitted", courseCode: attempt.courseCode, attemptId: t.analyticsSessionId! } })
      ).catch(() => undefined);
    }

    // Fire-and-forget: send results to backend feedback loop
    // Never blocks or throws — student always sees their results regardless
    // Only questions the student actually answered: unanswered ones are not "wrong answers" for the feedback loop.
    const answeredResults = questions.flatMap((q, i) =>
      t.answers[i] === null || t.answers[i] === undefined
        ? []
        : [{
            topic: q.topic,
            item_type: (q as { item_type?: string }).item_type,
            difficulty: profile.courseTestSettings[t.courseCode]?.difficulty,
            was_correct: t.answers[i] === q.correct_index,
          }],
    );
    if (answeredResults.length > 0) submitResults({ courseCode: t.courseCode, results: answeredResults });

  };

  useEffect(() => {
    if (!t) return;
    if (remaining === 0) void submit("time-up");
  }, [remaining, t]);

  // Only repair legacy records that have no clock state. A deliberately paused
  // test stays paused across navigation and reload until the student resumes it.
  useEffect(() => {
    if (!t || t.isPaused || t.resumedAt) return;
    const resumed = { ...t, isPaused: false, resumedAt: Date.now() };
    testRef.current = resumed;
    updateRef.current({ inProgressTest: resumed });
  }, [t?.courseCode, t?.isPaused, t?.resumedAt, t?.startedAt]);

  if (!t) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={`${SCREEN} pt-6`}>
          <BackButton onBack={() => navigate("home")} />
          <section className="mt-6 rounded-2xl border border-border bg-card p-5">
            <h1 className="font-display text-lg font-semibold text-foreground">No questions yet</h1>
            <p className="mt-2 text-sm text-muted-foreground">Start a practice set from one of your courses. Your progress will be saved as you go.</p>
            <Button className="mt-4 w-full" onClick={() => navigate("mock-tests")}>Choose a practice set</Button>
          </section>
        </div>
      </div>
    );
  }

  if (t.isPaused) {
    const resume = () => {
      const resumed = { ...t, isPaused: false, resumedAt: Date.now() };
      testRef.current = resumed;
      update({ inProgressTest: resumed });
      setNow(Date.now());
    };
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className="mx-auto w-full max-w-[40rem] px-4 pt-12 sm:px-6">
          <section className="rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
            <h1 className="font-display text-xl font-semibold text-foreground">Your test is saved</h1>
            <p className="mt-2 text-sm text-muted-foreground">Your answers and remaining time are saved. The timer stays paused until you continue.</p>
            <Button size="lg" className="mt-5 w-full" onClick={resume}>Resume test</Button>
            <Button variant="outline" size="lg" className="mt-2 w-full" onClick={() => navigate("home")}>Return home</Button>
          </section>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={`${SCREEN} pt-6`}>
          <section className="mt-6 rounded-2xl border border-border bg-card p-5">
            <h1 className="font-display text-lg font-semibold text-foreground">This test's questions weren't saved</h1>
            <p className="mt-2 text-base text-muted-foreground">
              We couldn't find the questions for this attempt on this device. You can discard it and start a new set.
            </p>
            <Button className="mt-4 w-full" onClick={() => { update({ inProgressTest: null }); navigate("mock-tests"); }}>
              Discard and choose a new set
            </Button>
            <Button variant="outline" className="mt-2 w-full" onClick={() => navigate("home")}>Return home</Button>
          </section>
        </div>
      </div>
    );
  }

  const idx = Math.min(t.currentIndex, questions.length - 1);
  const q = questions[idx];
  const answered = t.answers.filter((a) => a !== null && a !== undefined).length;
  const pct = Math.round((remaining / t.durationSec) * 100);
  const timerColor = pct <= 20 ? "text-destructive" : pct <= 50 ? "text-accent-ink" : "text-primary";

  const setAnswer = (a: number) => {
    const previous = t.answers[idx];
    if (a === previous) return;
    const retryUsed = t.tutorRetryUsed?.[idx] ?? false;
    if (mode === "tutor" && previous !== null && previous !== undefined) {
      const previousWasWrong = previous !== q.correct_index;
      if (!previousWasWrong || retryUsed) return;
      const retries = [...(t.tutorRetryUsed ?? Array(questions.length).fill(false))];
      retries[idx] = true;
      const next = [...t.answers]; next[idx] = a;
      update({ inProgressTest: { ...t, answers: next, tutorRetryUsed: retries } });
      return;
    }
    const next = [...t.answers]; next[idx] = a;
    update({ inProgressTest: { ...t, answers: next } });
  };
  const move = (delta: number) => {
    const nextIdx = Math.max(0, Math.min(questions.length - 1, idx + delta));
    if (nextIdx === idx) return;
    setQuestionDirection(delta > 0 ? "next" : "prev");
    update({ inProgressTest: { ...t, currentIndex: nextIdx } });
  };

  const mm = Math.floor(remaining / 60);
  const ss = remaining % 60;

  const submitWithWarning = () => {
    if (questions.length - answered > 0) {
      setConfirmOpen(true);
      return;
    }
    void submit();
  };

  const jumpTo = (target: number) => {
    if (target !== idx) setQuestionDirection(target > idx ? "next" : "prev");
    update({ inProgressTest: { ...t, currentIndex: target } });
    setMapOpen(false);
  };

  return (
    <div className="study-utility-page tf-visual-phase2 min-h-screen">
      <div className={`${SCREEN} pb-8 pt-6`}>
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <BackButton onBack={() => window.dispatchEvent(new Event("truefluency-request-mock-leave"))} />
            <HeaderLogo className="hidden min-[400px]:block shrink-0" />
            <div className="min-w-0">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">{t.courseCode}</div>
            <div className="truncate text-sm font-semibold text-foreground">{t.courseTitle}</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              onClick={() => setCalcOpen(true)}
              aria-label="Open calculator"
              variant="outline" size="icon" className="h-11 w-11 shrink-0"
            >
              <CalcIcon className="h-4 w-4" />
            </Button>
            <div role="timer" aria-label={`${mm} minutes ${ss} seconds remaining`} className={cn("shrink-0 whitespace-nowrap rounded-xl border border-border bg-card px-2.5 py-1.5 text-center font-display text-base font-semibold tabular-nums shadow-sm sm:px-3 sm:py-2 sm:text-lg", timerColor)}>
              {mm}:{String(ss).padStart(2, "0")}
            </div>
            <span role="status" aria-live="polite" className="sr-only">{timeWarning(remaining, t.durationSec)}</span>
          </div>
        </div>

        <div className="mb-2 flex items-center gap-3">
          <Progress value={((idx + 1) / questions.length) * 100} className="h-2 flex-1" />
          <span className="text-xs text-muted-foreground">Q {idx + 1} of {questions.length}</span>
        </div>

        <button
          type="button"
          onClick={() => setMapOpen(true)}
          className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-3 py-1.5 text-xs font-medium text-success transition hover:bg-success/15"
        >
          <LayoutGrid className="h-3 w-3" />
          <span>{answered} answered</span>
          <span className="text-destructive">· {questions.length - answered} left</span>
        </button>


        {q ? (
          <QuestionBoundary questionIndex={idx} onSkip={idx < questions.length - 1 ? () => move(1) : undefined}>
          <section
            key={`question-${idx}`}
            aria-label={`Question ${idx + 1}`}
            className={cn(
              "min-h-[24rem] rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6",
              questionDirection === "next" ? "animate-question-next" : questionDirection === "prev" ? "animate-question-prev" : "",
            )}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">{q.topic}</div>
              <span role="progressbar" aria-label="Practice progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((idx + 1) / questions.length) * 100)} aria-valuetext={`Question ${idx + 1} of ${questions.length}`} className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{Math.round(((idx + 1) / questions.length) * 100)}% complete</span>
            </div>
            <div className={`${PROSE} break-words whitespace-pre-wrap text-lg font-semibold leading-8 text-foreground`}><MathText examMath>{q.question}</MathText></div>

            <div className="mt-4 space-y-2">
              {q.options.map((opt, i) => {
                const on = t.answers[idx] === i;
                const currentAnswer = t.answers[idx];
                const canRetry = mode === "tutor" && currentAnswer !== null && currentAnswer !== undefined
                  && currentAnswer !== q.correct_index && !(t.tutorRetryUsed?.[idx] ?? false);
                const locked = mode === "tutor" && currentAnswer !== null && currentAnswer !== undefined && !canRetry;
                const isCorrectOption = mode === "tutor" && locked && i === q.correct_index;
                const isWrongSelection = mode === "tutor" && on && i !== q.correct_index;
                return (
                  <button key={i} type="button" aria-pressed={on} aria-disabled={locked}
                    onClick={() => setAnswer(i)}
                    className={cn("group flex min-h-14 w-full items-start gap-3 rounded-xl border bg-card p-4 text-left transition duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
                      isCorrectOption ? "border-success bg-success/10" : isWrongSelection ? "border-destructive bg-destructive/10" : on ? "border-accent bg-accent/10" : "border-border hover:border-accent/50")}>
                    <div
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                        isCorrectOption
                          ? "border-success bg-success/10 text-success"
                          : isWrongSelection
                            ? "border-destructive bg-destructive/10 text-destructive"
                            : on
                              ? "border-accent bg-accent text-accent-foreground"
                              : "border-border bg-muted/50 text-muted-foreground",
                      )}
                    >
                      {isCorrectOption ? <Check className="h-3.5 w-3.5" /> : isWrongSelection ? <X className="h-3.5 w-3.5" /> : on ? <Check className="h-3.5 w-3.5" /> : String.fromCharCode(65 + i)}
                    </div>
                    <div className="min-w-0 flex-1 break-words whitespace-pre-wrap text-base leading-7 text-foreground"><MathText examMath>{opt}</MathText></div>
                    {mode === "tutor" && locked && isCorrectOption ? <span className="sr-only">Correct answer</span> : null}
                    {mode === "tutor" && locked && isWrongSelection ? <span className="sr-only">Your selected answer is incorrect</span> : null}
                  </button>
                );
              })}
            </div>
            {mode === "tutor" && t.answers[idx] !== null && t.answers[idx] !== undefined ? (() => {
              const selected = t.answers[idx] as number;
              const wasWrong = selected !== q.correct_index;
              const explanation = q.explanation?.trim() ?? "";
              const chosenText = q.options[selected] ?? "your selected option";
              const answerText = q.options[q.correct_index] ?? "the correct option";
              // First wrong try in Tutor mode: no correct answer, no worked solution, only why this pick fails.
              const isFirstWrongAttempt = wasWrong && !(t.tutorRetryUsed?.[idx] ?? false);
              return (
                <section
                  className={`animate-explanation-unfurl mt-4 space-y-3 rounded-xl border border-border bg-background p-4 ${PROSE}`}
                  aria-live="polite"
                  aria-atomic="true"
                  aria-label="Answer feedback"
                >
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("grid h-6 w-6 place-items-center rounded-full text-xs font-bold", wasWrong ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>
                      {wasWrong ? "!" : "✓"}
                    </span>
                    <h2 className="text-sm font-semibold text-foreground">{wasWrong ? "Not quite" : "Correct"}</h2>
                  </div>
                  {wasWrong && !(t.tutorRetryUsed?.[idx] ?? false) ? (
                    <p className="text-sm font-medium text-accent">Not quite. Choose one more answer to retry before moving on.</p>
                  ) : wasWrong && (t.tutorRetryUsed?.[idx] ?? false) ? (
                    <p className="text-xs text-muted-foreground">Retry used. Continue when you’re ready.</p>
                  ) : null}
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {isFirstWrongAttempt ? "Hint before your retry" : wasWrong ? "Why your selected answer was wrong" : "Why this answer is correct"}
                    </h3>
                    <div className="mt-1 break-words whitespace-pre-wrap text-base leading-7 text-foreground">
                      {failsQualityCheck(explanation) ? (
                        <p className="text-muted-foreground">{QUALITY_FAIL_NOTICE}</p>
                      ) : explanation ? (
                        <>
                          {wasWrong && !isFirstWrongAttempt ? <div className="mb-2 text-muted-foreground">Your answer: <MathText examMath>{chosenText}</MathText>. Correct answer: <MathText examMath>{answerText}</MathText>.</div> : null}
                          <TeachingExplanationBlocks explanation={explanation} pickedIndex={selected} correctIndex={q.correct_index} hintOnly={isFirstWrongAttempt} />
                        </>
                      ) : (
                        <p className="text-muted-foreground">No explanation was saved for this question.</p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    onClick={async () => {
                      const paused = pausePractice(t, Date.now());
                      testRef.current = paused;
                      update({ inProgressTest: paused });
                      const { data } = await supabase.auth.getSession();
                      const ownerId = data.session?.user.id;
                      if (!ownerId) { toast.error("Sign in to ask Verilo. Your test is paused."); return; }
                      setTutorSnapshot({ ownerId, sessionId: t.analyticsSessionId ?? String(t.startedAt),
                        courseCode: t.courseCode, questionIndex: idx + 1, totalQuestions: questions.length,
                        question: { ...q, options: [...q.options] }, selectedAnswer: selected });
                      navigate("chatbot", { courseCode: t.courseCode });
                    }}
                  >
                    Ask Verilo about this question
                  </Button>

                </section>
              );
            })() : null}
            <div className="mt-4 flex items-start justify-between gap-3">
              <AiGeneratedLabel />
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  aria-pressed={Boolean(q.flagged)}
                  onClick={() => {
                    const nextQuestions = [...questions];
                    nextQuestions[idx] = { ...q, flagged: !q.flagged };
                    update({ inProgressTest: { ...t, questions: nextQuestions } });
                  }}
                  className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium", q.flagged ? "bg-warning/15 text-warning" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />{q.flagged ? "Flagged for review" : "Flag for review"}
                </button>
              </div>
            </div>
          </section>
          </QuestionBoundary>
        ) : null}

        <div aria-hidden="true" className="h-[calc(96px+env(safe-area-inset-bottom))]" />
        <nav
          data-mock-nav=""
          aria-label="Question navigation"
          className={cn(
            "fixed inset-x-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-40 mx-auto flex h-16 max-w-md items-center justify-between gap-3 rounded-3xl border border-border bg-card/90 px-3 shadow-lg backdrop-blur-[16px] transition-all",
            calcOpen ? "pointer-events-none translate-y-4 opacity-0 duration-200" : "translate-y-0 opacity-100 duration-300",
          )}
        >
          <Button variant="outline" onClick={() => move(-1)} disabled={idx === 0} className="h-11 rounded-2xl px-3">
            <ChevronLeft className="mr-1 h-4 w-4" /> Prev
          </Button>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="truncate text-xs font-semibold tabular-nums text-foreground">Question {idx + 1} of {questions.length}</span>
            <span className="h-1 w-full max-w-[120px] overflow-hidden rounded-full bg-secondary" aria-hidden="true">
              <span className="block h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((idx + 1) / Math.max(1, questions.length)) * 100}%` }} />
            </span>
          </div>
          {idx === questions.length - 1 ? (
            <Button onClick={submitWithWarning} className="h-11 rounded-2xl bg-accent px-4 font-semibold text-accent-foreground hover:bg-accent/90" disabled={answered === 0}>
              {mode === "tutor" ? "Finish" : `Submit (${answered}/${questions.length})`}
            </Button>
          ) : (
            <Button onClick={() => move(1)} className="h-11 rounded-2xl bg-accent px-5 font-semibold text-accent-foreground hover:bg-accent/90">
              Next <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          )}
        </nav>

        {mapOpen ? (
          <QuestionMapSheet
            total={questions.length}
            answers={t.answers}
            flagged={questions.map((question) => Boolean(question.flagged))}
            current={idx}
            onJump={jumpTo}
            onClose={() => setMapOpen(false)}
            onSubmit={() => { setMapOpen(false); submitWithWarning(); }}
          />
        ) : null}

        {calcOpen ? <ScientificCalculatorSheet attemptId={calcSessionId} onClose={() => setCalcOpen(false)} /> : null}
        {confirmOpen ? (
          <SubmitConfirmSheet
            total={questions.length}
            onDiscard={() => { setConfirmOpen(false); discardTest(); }}
            unanswered={t.answers.flatMap((answer, questionIndex) => answer === null || answer === undefined ? [questionIndex] : [])}
            onClose={() => setConfirmOpen(false)}
            onReview={(questionIndex) => {
              setConfirmOpen(false);
              update({ inProgressTest: { ...t, currentIndex: questionIndex } });
            }}
            onSubmit={() => { setConfirmOpen(false); void submit(); }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** Question map: green = answered, wine = unanswered, amber ring = current, gold dot = flagged. */
function QuestionMapSheet({ total, answers, flagged, current, onJump, onClose, onSubmit }: {
  total: number;
  flagged: boolean[];
  answers: (number | null)[];
  current: number;
  onJump: (i: number) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const answered = answers.filter((a) => a !== null && a !== undefined).length;
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="bottom" className="mx-auto max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <SheetHeader className="mb-3 text-left">
          <SheetTitle className="text-sm">Question map</SheetTitle>
          <SheetDescription>Choose a question to review before submitting.</SheetDescription>
        </SheetHeader>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2">
          {Array.from({ length: total }).map((_, i) => {
            const isAnswered = answers[i] !== null && answers[i] !== undefined;
            return (
              <button
                key={i}
                type="button"
                onClick={() => { onClose(); onJump(i); }}
                aria-label={`Question ${i + 1}, ${isAnswered ? "answered" : "not answered"}${flagged[i] ? ", flagged for review" : ""}`}
                aria-current={i === current ? "step" : undefined}
                className={cn(
                  "relative grid h-11 place-items-center rounded-xl border text-xs font-semibold tabular-nums transition",
                  isAnswered
                    ? "border-success/40 bg-success/15 text-success"
                    : "border-destructive/40 bg-destructive/10 text-destructive",
                  i === current && "ring-2 ring-accent ring-offset-1 ring-offset-card",
                )}
              >
                {i + 1}
                {flagged[i] ? <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-card bg-accent" /> : null}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {answered} answered · {total - answered} left{flagged.some(Boolean) ? ` · ${flagged.filter(Boolean).length} flagged (gold dot)` : ""}
        </p>
        <Button size="lg" className="mt-3 w-full" onClick={onSubmit}>Submit test</Button>
      </SheetContent>
    </Sheet>
  );
}

function SubmitConfirmSheet({ unanswered, total, onReview, onSubmit, onDiscard, onClose }: {
  unanswered: number[];
  total: number;
  onDiscard: () => void;
  onReview: (questionIndex: number) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  if (unanswered.length >= total) {
    return (
      <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
        <SheetContent side="bottom" className="mx-auto max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <SheetHeader className="text-left">
            <DialogPod icon={AlertCircle} eyebrow="Nothing to mark yet" tone="warn" />
            <SheetTitle className="mt-3 font-display text-xl font-bold">You haven’t answered any question</SheetTitle>
            <SheetDescription className="mt-1 text-base">Answer at least one to get a result. Discarding removes this set for good.</SheetDescription>
          </SheetHeader>
          <Button size="lg" className="mt-4 min-h-11 w-full rounded-xl" onClick={onClose}>Keep answering</Button>
          <Button size="lg" variant="outline" className="mt-2 min-h-11 w-full rounded-xl text-destructive" onClick={onDiscard}>Discard this test</Button>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="bottom" className="mx-auto max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <SheetHeader className="text-left">
          <DialogPod icon={AlertCircle} eyebrow="Before you submit" tone="warn" />
          <SheetTitle className="mt-3 font-display text-xl font-bold">
          {unanswered.length} question{unanswered.length > 1 ? "s" : ""} not answered
          </SheetTitle>
          <SheetDescription className="mt-1 text-base">
            Blank answers count as missed. Your answers are saved either way.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 grid grid-cols-4 gap-2" aria-label="Unanswered questions">
          {unanswered.map((questionIndex) => (
            <Button key={questionIndex} type="button" size="sm" variant="outline" onClick={() => onReview(questionIndex)}>
              Question {questionIndex + 1}
            </Button>
          ))}
        </div>
        {unanswered.length ? <Button size="lg" className="mt-4 min-h-11 w-full rounded-xl" onClick={() => onReview(unanswered[0])}>Review unanswered</Button> : null}
        <Button size="lg" variant="outline" className="mt-2 min-h-11 w-full rounded-xl" onClick={onSubmit}>Submit anyway</Button>
      </SheetContent>
    </Sheet>
  );
}

/* ---------- 4. Result screen ---------- */

export function MockResultScreen() {
  const { profile, navigate } = useProfile();
  const [shareOpen, setShareOpen] = useState(false);
  const [practising, setPractising] = useState(false);
  const { access, explanationsUnlocked } = useEntitlement();
  const streak = getStreakState(profile, access?.watToday);
  const attempt = profile.attempts.find((a) => a.id === profile.lastResultId);

  if (!attempt) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={`${SCREEN} pt-6`}>
          <BackButton onBack={() => navigate("home")} />
          <p className="mt-6 text-sm text-muted-foreground">No result to show.</p>
        </div>
      </div>
    );
  }

  const missed = missedQuestions(attempt);
  if (practising && missed.length) {
    return (
      <MissedPractice
        questions={missed}
        courseCode={attempt.courseCode}
        onDone={() => setPractising(false)}
        renderWhy={(question, picked) => explanationsUnlocked && question.explanation?.trim()
          ? <WhyPanel explanation={question.explanation} pickedIndex={picked} correctIndex={question.correct_index} />
          : null}
      />
    );
  }

  const celebratory = attempt.score >= 70;
  const groups: { key: string; label: string; tone: string; topics: typeof attempt.topics }[] = [
    { key: "strong", label: "Strong", tone: "text-good", topics: attempt.topics.filter((t) => t.score >= 70) },
    {
      key: "developing",
      label: "Developing",
      tone: "text-warn",
      topics: attempt.topics.filter((t) => t.score >= 40 && t.score < 70),
    },
    { key: "needs", label: "Needs work", tone: "text-bad", topics: attempt.topics.filter((t) => t.score < 40) },
  ].filter((g) => g.topics.length > 0);
  const topicQuestionCounts = new Map<string, number>();
  for (const [i, question] of (attempt.questions ?? []).entries()) {
    if (attempt.invalidQuestionIndexes?.includes(i) || question.confirmedInvalid) continue;
    topicQuestionCounts.set(question.topic, (topicQuestionCounts.get(question.topic) ?? 0) + 1);
  }

  return (
    <div className="study-utility-page tf-visual-phase2 min-h-screen">
      <div className={`${SCREEN} pb-16 pt-6`}>
        <div className="mb-4 flex items-center gap-2">
          <HeaderLogo />
        </div>
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <div className="mb-3 flex justify-start"><BackButton onBack={() => navigate("mock-tests")} /></div>
          <div className={cn("mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl",
            celebratory ? "bg-success/15 text-success" : "bg-secondary text-primary")}>
            <Trophy className="h-6 w-6" />
          </div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {celebratory ? "Nice work!" : "Result"}
          </div>
          <div className="mt-1 font-display text-5xl font-semibold text-foreground">
            {attempt.correct} <span className="text-2xl text-muted-foreground">/ {attempt.total}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {attempt.score}% · {attempt.courseCode}
          </div>
          <div className="mt-2">
            <DifficultyChip difficulty={attempt.settings?.difficulty} />
          </div>
          {streak.state !== "none" ? (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">
              {streak.state === "frozen" ? <Snowflake aria-hidden="true" className="h-3 w-3" /> : <Flame aria-hidden="true" className="h-3 w-3" />} {streak.days}-day streak{streak.state === "frozen" ? " frozen" : ""}
            </div>
          ) : null}
        </div>

        <div className="mt-5 rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Topic analysis</h2>
          {groups.length === 0 ? (
            <p className="text-xs text-muted-foreground">No topic breakdown for this attempt.</p>
          ) : (
            <div className="space-y-3">
              {groups.map((g) => (
                <div key={g.key}>
                  <div className={cn("text-xs font-semibold uppercase tracking-wider", g.tone)}>{g.label}</div>
                  <div className="mt-1 space-y-1">
                    {g.topics.map((t) => (
                      <div key={t.topic} className="flex items-start justify-between gap-3 text-sm">
                        <span className="min-w-0 break-words text-foreground">
                          {t.topic}
                          {(topicQuestionCounts.get(t.topic) ?? 0) <= 1 ? (
                            <span className="ml-2 text-xs font-normal text-muted-foreground">Not enough questions to assess this topic</span>
                          ) : null}
                        </span>
                        <span className={cn("shrink-0 font-semibold", g.tone)}>{t.score}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          <AiGeneratedLabel className="mt-3" />
        </div>

        <Button
          size="lg"
          className="mt-5 w-full bg-amber text-white hover:bg-amber/90"
          onClick={() => navigate("attempt-review", { attemptId: attempt.id })}
        >
          {attempt.flaggedQuestionIndexes?.length ? `Review missed and flagged questions (${attempt.flaggedQuestionIndexes.length} flagged)` : "Review missed and flagged questions"}
        </Button>

        {missed.length ? (
          <Button size="lg" variant="outline" className="mt-2 min-h-11 w-full" onClick={() => setPractising(true)}>
            Practise missed questions ({missed.length})
          </Button>
        ) : null}

        <Button size="lg" variant="outline" className="mt-2 w-full" disabled={!attempt.questions?.length} onClick={() => setShareOpen(true)}>
          <span className="mr-2">↗</span>Share mock
        </Button>
        <MockShareSheet open={shareOpen} onOpenChange={setShareOpen} attemptId={attempt.id} attempt={attempt} />


        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={() => navigate("test-history")}>
            <History className="mr-1.5 h-4 w-4" /> History
          </Button>
          <Button size="lg" onClick={() => navigate("mock-gen", { courseCode: attempt.courseCode })}>
            <Zap className="mr-1.5 h-4 w-4" /> Try again
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 5. Attempt review screen ---------- */

export function AttemptReviewScreen() {
  const { profile, navigate, update, activeAttemptId } = useProfile();
  const { explanationsUnlocked } = useEntitlement();
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewFilter, setReviewFilter] = useState<"all" | "missed" | "correct" | "flagged">("all");
  const [oneAtATime, setOneAtATime] = useState(false);
  const questionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stepReview = useRef<(delta: number) => void>(() => undefined);
  useEffect(() => {
    if (!oneAtATime) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [role='dialog']")) return;
      stepReview.current(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [oneAtATime]);
  const attempt = profile.attempts.find((a) => a.id === activeAttemptId);


  if (!attempt) {
    return (
      <div className="study-utility-page tf-visual-phase2 min-h-screen">
        <div className={`${SCREEN} pt-6`}>
          <BackButton onBack={() => navigate("home")} />
          <p className="mt-6 text-sm text-muted-foreground">That attempt is no longer available.</p>
        </div>
      </div>
    );
  }

  const questions = attempt.questions ?? [];
  const answers = attempt.answers ?? [];
  const invalidIndexes = attempt.invalidQuestionIndexes ?? (attempt.questions ?? [])
    .flatMap((question, i) => question.confirmedInvalid ? [i] : []);

  const confirmInvalidQuestion = (questionIndex: number) => {
    if (invalidIndexes.includes(questionIndex)) return;
    const invalidQuestionIndexes = [...invalidIndexes, questionIndex];
    const includedIndexes = questions.map((_, i) => i).filter((i) => !invalidQuestionIndexes.includes(i));
    const correct = includedIndexes.filter((i) => answers[i] === questions[i].correct_index).length;
    const total = includedIndexes.length;
    const topicMap = new Map<string, { correct: number; total: number }>();
    for (const i of includedIndexes) {
      if (answers[i] === null || answers[i] === undefined) continue;
      const topic = questions[i].topic;
      const bucket = topicMap.get(topic) ?? { correct: 0, total: 0 };
      bucket.total += 1;
      if (answers[i] === questions[i].correct_index) bucket.correct += 1;
      topicMap.set(topic, bucket);
    }
    const updatedAttempt: MockAttempt = {
      ...attempt,
      invalidQuestionIndexes,
      questions: questions.map((question, i) => i === questionIndex ? { ...question, confirmedInvalid: true } : question),
      correct,
      total,
      score: Math.round((correct / Math.max(1, total)) * 100),
      topics: Array.from(topicMap, ([topic, result]) => ({ topic, score: Math.round((result.correct / result.total) * 100) })),
    };
    update({
      attempts: profile.attempts.map((item) => item.id === attempt.id ? updatedAttempt : item),
      lastResultId: profile.lastResultId === attempt.id ? attempt.id : profile.lastResultId,
    });
    void import("@/lib/cloud-sync").then(({ pushMockAttempt }) => pushMockAttempt(updatedAttempt)).catch((error) => {
      console.error("[mock] updated invalid-question score failed to sync", error);
      toast.error("The score was updated here but couldn't sync yet.");
    });
    toast.message("Result updated", { description: `Question ${questionIndex + 1} was confirmed invalid and removed from scoring.` });
  };

  const visible = questions.map((_, i) => i).filter((i) => {
    const invalid = invalidIndexes.includes(i);
    const right = answers[i] !== null && answers[i] !== undefined && answers[i] === questions[i].correct_index;
    if (reviewFilter === "missed") return !invalid && !right;
    if (reviewFilter === "correct") return !invalid && right;
    if (reviewFilter === "flagged") return Boolean(questions[i].flagged);
    return true;
  });
  const position = Math.max(0, visible.indexOf(reviewIndex));
  stepReview.current = (delta) => {
    const next = visible[Math.max(0, Math.min(visible.length - 1, position + delta))];
    if (next !== undefined) setReviewIndex(next);
  };
  const shown = oneAtATime ? visible.slice(position, position + 1) : visible;

  return (
    <div className="study-utility-page tf-visual-phase2 min-h-screen">
      <div className={`${SCREEN} pb-16 pt-6`}>
        <div className="mb-4 flex items-center gap-2">
          <HeaderLogo />
          <BackButton onBack={() => navigate("test-history")} /><span className="text-sm text-muted-foreground">Test history</span>
        </div>

        {/* Header */}
        <div className="rounded-3xl border border-border bg-card p-5">
          <div className="text-xs font-medium text-muted-foreground">{attempt.courseCode}</div>
          <div className="mt-0.5 break-words font-display text-xl font-semibold leading-tight text-foreground">
            {attempt.courseTitle}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Completed{" "}
            {new Date(attempt.submittedAt).toLocaleString("en-GB", {
              timeZone: "Africa/Lagos",
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
          <div className="mt-2">
            <DifficultyChip difficulty={attempt.settings?.difficulty} />
          </div>
          <div className="mt-4 flex items-baseline gap-2 border-t border-border pt-4">
            <span className="font-display text-4xl font-semibold leading-none text-foreground">
              {attempt.correct} <span className="text-xl text-muted-foreground">/ {attempt.total}</span>
            </span>
            <span className="text-xs text-muted-foreground">{attempt.score}%</span>
          </div>
        </div>

        {!explanationsUnlocked ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-accent/40 bg-accent/10 p-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <p className="min-w-0 text-xs leading-relaxed text-foreground">
              {PRICE_LINE} Unlock WHY for this set.
            </p>
          </div>
        ) : null}

        {questions.length > 0 ? (
          <ReviewMiniMap
            questions={questions}
            answers={answers}
            current={reviewIndex}
            onPick={(i) => {
              setReviewIndex(i);
              setReviewFilter("all");
              questionRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        ) : null}

        <AiGeneratedLabel className="mt-4" />

        {questions.length > 0 ? (() => {
          const correctCount = questions.filter((q, i) => !invalidIndexes.includes(i) && answers[i] != null && answers[i] === q.correct_index).length;
          const missedCount = questions.filter((q, i) => !invalidIndexes.includes(i) && (answers[i] == null || answers[i] !== q.correct_index)).length;
          const flaggedCount = questions.filter((q) => q.flagged).length;
          const opts: { key: typeof reviewFilter; label: string }[] = [
            { key: "all", label: `All (${questions.length})` },
            { key: "missed", label: `Missed (${missedCount})` },
            { key: "correct", label: `Correct (${correctCount})` },
            ...(flaggedCount ? [{ key: "flagged" as const, label: `Flagged (${flaggedCount})` }] : []),
          ];
          return (
            <div role="tablist" aria-label="Filter questions" className={cn("mt-4 grid gap-1 rounded-2xl border border-border bg-card p-1", flaggedCount ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
              {opts.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  role="tab"
                  aria-selected={reviewFilter === o.key}
                  onClick={() => setReviewFilter(o.key)}
                  className={cn(
                    "min-h-11 rounded-xl px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
                    reviewFilter === o.key ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          );
        })() : null}


        {questions.length > 1 ? (
          <div role="group" aria-label="Review layout" className="mt-2 grid grid-cols-2 gap-2">
            <Button type="button" variant={oneAtATime ? "outline" : "secondary"} aria-pressed={!oneAtATime} className="min-h-11" onClick={() => setOneAtATime(false)}>All in a list</Button>
            <Button type="button" variant={oneAtATime ? "secondary" : "outline"} aria-pressed={oneAtATime} className="min-h-11" onClick={() => { setOneAtATime(true); if (visible[position] !== undefined) setReviewIndex(visible[position]); }}>One at a time</Button>
          </div>
        ) : null}

        {questions.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-border bg-card/60 p-4 text-center text-xs text-muted-foreground">
            This attempt was recorded before question-by-question review was available, so its
            individual questions weren't saved.
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {visible.length === 0 ? <p className="text-center text-sm text-muted-foreground">No questions in this view.</p> : null}
            {shown.map((i) => {
              const q = questions[i];
              const selected = answers[i] ?? null;
              const invalid = invalidIndexes.includes(i);
              const isCorrect = selected !== null && selected !== undefined && selected === q.correct_index;
              return (
                <div
                  key={`${q.id}-${i}`}
                  ref={(el) => { questionRefs.current[i] = el; }}
                  className={cn(
                    "rounded-xl border bg-card p-4 shadow-sm",
                    reviewIndex === i ? "border-amber ring-2 ring-amber/60" : "border-border",
                  )}
                >

                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs uppercase tracking-wider text-muted-foreground">
                      Q{i + 1} · {q.topic}{q.flagged ? " · Flagged" : ""}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wider",
                        invalid ? "bg-warning/15 text-warning" : isCorrect ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
                      )}
                    >
                      {invalid ? <Flag className="h-3 w-3" /> : isCorrect ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                      {invalid ? "Excluded from score" : selected === null || selected === undefined ? "Not answered" : isCorrect ? "Correct" : "Incorrect"}
                    </span>
                  </div>

                  <div className="break-words whitespace-pre-wrap text-base font-medium leading-7 text-foreground"><MathText examMath>{q.question}</MathText></div>

                  <div className="mt-3 space-y-1.5">
                    {q.options.map((opt, oi) => {
                      const isAnswer = oi === q.correct_index;
                      const isPicked = oi === selected;
                      const wrongPick = isPicked && !isAnswer;
                      return (
                        <div
                          key={oi}
                          className={cn(
                            "flex items-start gap-2.5 rounded-xl border border-border bg-card p-2.5 text-sm",
                            isAnswer && "border-l-[3px] border-l-success",
                            wrongPick && "border-l-[3px] border-l-destructive",
                          )}
                        >
                          <span className="mt-0.5 shrink-0">
                            {isAnswer ? (
                              <Check className="h-4 w-4 text-good" aria-label="Correct answer" />
                            ) : isPicked ? (
                              <X className="h-4 w-4 text-wine" aria-label="Your incorrect answer" />
                            ) : (
                              <span className="grid h-4 w-4 place-items-center text-xs font-semibold text-muted-foreground">
                                {String.fromCharCode(65 + oi)}
                              </span>
                            )}
                          </span>
                          <div
                            className={cn(
                              "min-w-0 flex-1 break-words whitespace-pre-wrap text-base leading-6",
                              isAnswer || wrongPick ? "text-foreground" : "text-muted-foreground",
                            )}
                          >
                            <MathText examMath>{opt}</MathText>
                          </div>
                          {isPicked ? (
                            <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Your answer
                            </span>
                          ) : isAnswer ? (
                            <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Correct
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {selected === null ? (
                    <p className="mt-2 text-xs font-semibold text-muted-foreground">
                      Not answered
                      <span className="sr-only"> You left this question unanswered.</span>
                    </p>
                  ) : null}

                  <ReportQuestionButton
                    courseCode={attempt.courseCode}
                    question={q.question}
                    options={q.options}
                    markedIndex={q.correct_index}
                    onVerified={() => confirmInvalidQuestion(i)}
                  />

                  {explanationsUnlocked && q.explanation?.trim() ? (
                    <WhyPanel explanation={q.explanation} pickedIndex={selected} correctIndex={q.correct_index} />
                  ) : (
                    /* Locked: lock icon only. The single price banner sits at the top. */
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3">
                      <Lock className="h-4 w-4 shrink-0 text-accent" aria-label="Explanation locked" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-foreground">Why</span>
                    </div>
                  )}

                </div>
              );
            })}
            {oneAtATime && visible.length ? (
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <Button type="button" variant="outline" className="min-h-11" disabled={position === 0} onClick={() => stepReview.current(-1)}><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button>
                <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">{position + 1} of {visible.length}</span>
                <Button type="button" variant="outline" className="min-h-11" disabled={position >= visible.length - 1} onClick={() => stepReview.current(1)}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button>
              </div>
            ) : null}
          </div>
        )}

        <AiGeneratedLabel className="mt-5" />

        <Button
          size="lg"
          className="mt-4 w-full"
          onClick={() => {
            if (attempt.settings) {
              update({
                courseTestSettings: {
                  ...profile.courseTestSettings,
                  [attempt.courseCode]: attempt.settings,
                },
              });
            }
            navigate("mock-gen", { courseCode: attempt.courseCode });
          }}
        >
          <Zap className="mr-1.5 h-4 w-4" /> Retake This Test
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Generates a fresh set of questions using the same course and settings.
        </p>
      </div>
    </div>
  );
}

/* ---------- Review mini-map ---------- */

function ReviewMiniMap({
  questions, answers, current, onPick,
}: {
  questions: AIQuestion[];
  answers: (number | null)[];
  current: number;
  onPick: (index: number) => void;
}) {
  return (
    <div className="mt-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Question map</div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-good" /> Correct</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-wine" /> Wrong or blank</span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5">
        {questions.map((q, i) => {
          const right = (answers[i] ?? null) === q.correct_index;
          return (
            <button
              key={`${q.id}-${i}`}
              type="button"
              onClick={() => onPick(i)}
              aria-label={`Question ${i + 1}, ${right ? "correct" : "wrong or blank"}${q.flagged ? ", flagged for review" : ""}`}
              className={cn(
                "grid h-11 place-items-center rounded-lg border bg-card text-xs font-semibold",
                right ? "border-good/50 text-good" : "border-wine/50 text-wine",
                q.flagged && "ring-1 ring-warning",
                current === i && "ring-2 ring-amber ring-offset-1 ring-offset-cream",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Difficulty chip + WHY panel ---------- */

function DifficultyChip({ difficulty }: { difficulty?: Difficulty | string | null }) {
  return (
    <span className="inline-flex items-center rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-navy">
      {difficultyLabelOf(difficulty)}
    </span>
  );
}


function WhyPanel({ explanation, pickedIndex, correctIndex }: { explanation: string; pickedIndex?: number | null; correctIndex?: number }) {
  if (failsQualityCheck(explanation)) {
    return (
      <div className="mt-3 rounded-xl border border-border bg-background p-3">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {QUALITY_FAIL_NOTICE} Try another set.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-card p-3">
      <TeachingExplanationBlocks explanation={explanation} pickedIndex={pickedIndex} correctIndex={correctIndex} />
    </div>
  );
}
