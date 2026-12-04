import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogoMark } from "@/components/logo-mark";
import { useProfile } from "@/lib/profile-store";
import {
  facultyData,
  gesCoursesByLevel,
  getDepartmentEntries,
  isUnverifiedEntries,
  type CatalogEntry,
  type Level,
} from "@/lib/uni-data";
import { AddCourseFlow, StatusBadge } from "@/components/add-course-flow";
import type { UserCourse } from "@/lib/profile-store";
import {
  BookOpen, Check, ChevronRight, Info, Lock, Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Sign-up can resume on a step whose earlier answers are gone (interrupted setup, a signed-out refresh).
 * These steps cannot be drawn without them, so the student is taken to the first missing one.
 */
function useResumeAt(missing: "faculty" | "department" | "level" | null): boolean {
  const { go } = useProfile();
  useEffect(() => { if (missing) go(missing); }, [missing, go]);
  return missing !== null;
}

/* -------- Faculty -------- */
export function FacultyScreen() {
  const { update, go } = useProfile();
  const [query, setQuery] = useState("");
  const faculties = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return Object.keys(facultyData).filter((faculty) => faculty.toLocaleLowerCase().includes(search));
  }, [query]);

  return (
    <AppShell
      step={4}
      total={7}
      title="Pick your faculty"
      subtitle="Search or choose a faculty. You can change this later in Settings."
    >
      <label className="relative mb-4 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Search faculties</span>
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search faculties…"
          className="h-12 pl-10 text-base"
        />
      </label>
      {faculties.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          No faculties match “{query.trim()}”. Try another search.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {faculties.map((faculty) => {
            const incomplete = facultyData[faculty].length === 0;
            return (
              <button
                key={faculty}
                type="button"
                onClick={() => { update({ faculty, department: null }); go("department"); }}
                className="group flex min-h-28 w-full items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                  <LogoMark className="h-7 w-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold leading-snug text-foreground">{faculty}</div>
                  <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {incomplete ? "Department list may be incomplete" : `${facultyData[faculty].length} departments`}
                  </div>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-accent" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
/* -------- Department -------- */
export function DepartmentScreen() {
  const { profile } = useProfile();
  return useResumeAt(profile.faculty ? null : "faculty") ? null : <DepartmentForm />;
}

function DepartmentForm() {
  const { profile, update, go } = useProfile();
  const [q, setQ] = useState("");
  const [customDept, setCustomDept] = useState("");
  const faculty = profile.faculty!;
  const depts = facultyData[faculty] ?? [];

  const filtered = useMemo(
    () => depts.filter((d) => d.toLowerCase().includes(q.toLowerCase())),
    [depts, q]
  );

  if (depts.length === 0) {
    return (
      <AppShell
        step={5}
        total={7}
        title="Type your department"
        subtitle={`We don't have departments for ${faculty} listed yet. Type yours in and we'll add it.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!customDept.trim()) return;
            update({ department: customDept.trim() });
            go("level");
          }}
          className="space-y-4"
        >
          <Input autoFocus placeholder="e.g. Data Science" value={customDept} onChange={(e) => setCustomDept(e.target.value)} className="h-12 text-base" />
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => go("faculty")}>Back</Button>
            <Button type="submit" className="flex-1">Continue</Button>
          </div>
        </form>
      </AppShell>
    );
  }

  return (
    <AppShell step={5} total={7} title="Your department" subtitle={faculty}>
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your department…" className="h-12 pl-10 text-base" />
      </div>
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No matches. Try another term.</p>
        ) : filtered.map((d) => (
          <button
            key={d}
            onClick={() => { update({ department: d }); go("level"); }}
            className="flex w-full items-center justify-between rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition hover:border-accent hover:shadow-md"
          >
            <span className="text-sm font-medium text-foreground">{d}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        ))}
      </div>
      <div className="mt-4">
        <Button variant="ghost" size="sm" onClick={() => go("faculty")}>← Change faculty</Button>
      </div>
    </AppShell>
  );
}

/* -------- Level -------- */
export function LevelScreen() {
  const { profile } = useProfile();
  return useResumeAt(!profile.faculty ? "faculty" : !profile.department ? "department" : null) ? null : <LevelForm />;
}

function LevelForm() {
  const { update, go } = useProfile();
  const levels: Level[] = ["100", "200", "300", "400", "500"];
  return (
    <AppShell step={6} total={7} title="What level are you in?" subtitle="Pick your current academic level.">
      <div className="grid grid-cols-2 gap-3">
        {levels.map((l) => (
          <button
            key={l}
            onClick={() => { update({ level: l }); go("courses"); }}
            className="group flex flex-col items-start gap-1 rounded-2xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-accent hover:shadow-md"
          >
            <span className="font-display text-3xl font-semibold text-primary group-hover:text-accent">{l}L</span>
            <span className="text-xs text-muted-foreground">
              {l === "500" ? "500 Level (Final Year)" : `${l} Level`}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <Button variant="ghost" size="sm" onClick={() => go("department")}>← Back</Button>
      </div>
    </AppShell>
  );
}

/* -------- Course confirmation (Screen 4) -------- */
export function CoursesScreen() {
  const { profile } = useProfile();
  const missing = !profile.faculty ? "faculty" : !profile.department ? "department" : !profile.level ? "level" : null;
  return useResumeAt(missing) ? null : <CourseConfirmation />;
}

function CourseConfirmation() {
  const { profile, update, go, navigate } = useProfile();
  const level = profile.level!;
  const dept = profile.department!;

  const ges = gesCoursesByLevel[level];
  const rawDept = getDepartmentEntries(dept, level);
  const deptUnverified = isUnverifiedEntries(rawDept);
  const deptEntries: CatalogEntry[] = deptUnverified ? [] : rawDept!;

  // Selected department courses (verified ones, toggled by user).
  const [selectedDept, setSelectedDept] = useState<string[]>(deptEntries.map((c) => c.code));
  // Manually / browse-added courses (used when catalog is missing or user wants extras).
  const [manualCourses, setManualCourses] = useState<UserCourse[]>([]);

  const toggleDept = (code: string) => {
    setSelectedDept((cur) => cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]);
  };

  const finish = () => {
    const gesCourses: UserCourse[] = ges.map((c) => ({ ...c, source: "verified" }));
    const chosenDept: UserCourse[] = deptEntries
      .filter((c) => selectedDept.includes(c.code))
      .map((c) => ({ ...c, source: "verified" }));
    const all: UserCourse[] = [...gesCourses, ...chosenDept, ...manualCourses];
    // CGPA tools stay available in Account; don't make their introduction
    // an extra gate before a student's first study action.
    // The 7-day trial is claimed on demand from Plans/Home, so never route
    // to a screen that announces it as already started.
    update({ courses: all, setupComplete: true, cgpaIntroSeen: true, trialNoticeSeen: true });
    {
      go("dashboard");
      switch (profile.studyPreference) {
        case "practice": {
          const firstCourse = chosenDept[0] ?? manualCourses[0] ?? gesCourses[0];
          navigate(firstCourse ? "course-detail" : "add-course", { courseCode: firstCourse?.code ?? null });
          break;
        }
        case "cgpa": navigate("cgpa"); break;
        case "tutor": navigate("chatbot"); break;
        case "flashcards": navigate("flashcards"); break;
        case "reading": navigate("library"); break;
        default: navigate("home");
      }
    }
  };

  const totalPicked = ges.length + selectedDept.length + manualCourses.length;

  return (
    <AppShell step={7} total={7} title="Confirm your courses" subtitle={`${dept} · ${level}L`} compact>
      {/* GES */}
      <section className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">General Studies</h2>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
            Compulsory for all students
          </span>
        </div>

        {ges.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/60 p-4 text-center text-xs text-muted-foreground">
            No additional general courses at this level.
          </div>
        ) : (
          <div className="space-y-2">
            {ges.map((c) => (
              <div key={c.code} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
                  <Lock className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-foreground">{c.code}</div>
                  <div className="truncate text-xs text-muted-foreground">{c.name}</div>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Department courses OR manual-entry fallback */}
      <section className="mb-6">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Your department courses
        </h2>

        {deptUnverified ? (
          <AddCourseFlow
            existing={manualCourses}
            onAdd={(c) => setManualCourses((cur) => [...cur, c])}
            onRemove={(code) => setManualCourses((cur) => cur.filter((c) => c.code !== code))}
            level={level}
            emptyStateMessage={`We don't have a verified course list for ${dept} at ${level} Level yet. Add your courses manually below. Search our catalogue first, then free-text as a fallback.`}
          />
        ) : (
          <>
            <div className="space-y-2">
              {deptEntries.map((c) => {
                const on = selectedDept.includes(c.code);
                return (
                  <button
                    key={c.code}
                    onClick={() => toggleDept(c.code)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left shadow-sm transition",
                      on ? "border-accent bg-accent/5" : "border-border bg-card hover:border-accent/50"
                    )}
                  >
                    <div className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-lg transition",
                      on ? "bg-accent text-accent-foreground" : "bg-secondary text-primary"
                    )}>
                      {on ? <Check className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-foreground">{c.code}</span>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="truncate text-xs text-muted-foreground">{c.name}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Add-more area, also using the browse-first flow */}
            <details className="mt-4 rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer text-sm font-semibold text-foreground">
                Add a course not shown above
              </summary>
              <div className="mt-4">
                <AddCourseFlow
                  existing={manualCourses}
                  onAdd={(c) => setManualCourses((cur) => [...cur, c])}
                  onRemove={(code) => setManualCourses((cur) => cur.filter((c) => c.code !== code))}
                  level={level}
                />
              </div>
            </details>
          </>
        )}
      </section>

      <div className="sticky bottom-0 -mx-5 border-t border-border bg-background/95 px-5 py-4 backdrop-blur">
        <Button size="lg" className="w-full" onClick={finish} disabled={totalPicked === 0}>
          Finish Setup {totalPicked > 0 ? `· ${totalPicked} course${totalPicked === 1 ? "" : "s"}` : ""}
        </Button>
      </div>
    </AppShell>
  );
}
