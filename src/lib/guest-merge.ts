/**
 * Study records left on this device by guest mode, and the one-time offer to add
 * them to a signed-in account.
 *
 * Rules: only records that were saved as GUEST are ever read (never another
 * account's), nothing is added without the student saying yes, nothing is added
 * twice, and the guest copy is never deleted.
 */
import { chronological, latestTopicScores } from "@/lib/attempt-history";
import { canonicalCourseCode } from "@/lib/course-code";
import type { MockAttempt, Profile, UserCourse } from "@/lib/profile-store";

const PROFILE_PREFIX = "truefluency-profile-v2:user:";
const HANDLED_PREFIX = "truefluency-guest-merge:";

type Readable = Pick<Storage, "length" | "key" | "getItem">;
type Writable = Pick<Storage, "setItem">;

export type GuestProgress = {
  /** Ids of the guest records these come from. */
  sources: string[];
  attempts: MockAttempt[];
  courses: UserCourse[];
};

const isAttempt = (a: unknown): a is MockAttempt => {
  const x = a as Partial<MockAttempt> | null;
  return !!x && typeof x.id === "string" && !!x.id && typeof x.courseCode === "string" &&
    typeof x.submittedAt === "number" && Array.isArray(x.topics);
};
const isCourse = (c: unknown): c is UserCourse => {
  const x = c as Partial<UserCourse> | null;
  return !!x && typeof x.code === "string" && !!x.code.trim();
};

/** What guest mode saved here that this signed-in account does not have yet. */
export function findGuestProgress(storage: Readable, profile: Profile, userId: string): GuestProgress | null {
  if (profile.identity?.kind !== "email" || !userId) return null;
  const haveAttempts = new Set(profile.attempts.map((a) => a.id));
  const haveCourses = new Set(profile.courses.map((c) => canonicalCourseCode(c.code)));
  const found: GuestProgress = { sources: [], attempts: [], courses: [] };

  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(PROFILE_PREFIX)) keys.push(key);
  }
  for (const key of keys.sort()) {
    const id = key.slice(PROFILE_PREFIX.length);
    // "Added" counts for the whole device; "not mine" only for the account that said it.
    if (id === userId || storage.getItem(HANDLED_PREFIX + id) || storage.getItem(`${HANDLED_PREFIX}${id}:${userId}`)) continue;
    let saved: Partial<Profile>;
    try { saved = JSON.parse(storage.getItem(key) || "null") as Partial<Profile>; } catch { continue; }
    if (saved?.identity?.kind !== "guest" || saved.identity.email) continue;

    const attempts = (Array.isArray(saved.attempts) ? saved.attempts : []).filter(isAttempt).filter((a) => !haveAttempts.has(a.id));
    const courses = (Array.isArray(saved.courses) ? saved.courses : []).filter(isCourse).filter((c) => !haveCourses.has(canonicalCourseCode(c.code)));
    // Courses alone, with no practice behind them, are not worth interrupting anyone for.
    if (!attempts.length) continue;
    attempts.forEach((a) => haveAttempts.add(a.id));
    courses.forEach((c) => haveCourses.add(canonicalCourseCode(c.code)));
    found.sources.push(id);
    found.attempts.push(...attempts);
    found.courses.push(...courses);
  }
  return found.sources.length ? found : null;
}

/** The profile changes that add the guest records. The account's own courses and results are kept as they are. */
export function guestMergePatch(profile: Profile, progress: GuestProgress): Partial<Profile> {
  const have = new Set(profile.attempts.map((a) => a.id));
  const haveCourses = new Set(profile.courses.map((c) => canonicalCourseCode(c.code)));
  const attempts = chronological([...profile.attempts, ...progress.attempts.filter((a) => !have.has(a.id))]);
  return {
    attempts,
    courses: [...profile.courses, ...progress.courses.filter((c) => !haveCourses.has(canonicalCourseCode(c.code)))],
    topicScores: latestTopicScores(attempts),
    hasCompletedFirstMock: profile.hasCompletedFirstMock || attempts.length > 0,
  };
}

export function rememberGuestAnswer(storage: Writable, progress: GuestProgress, userId: string, answer: "added" | "not-mine"): void {
  for (const id of progress.sources) {
    try { storage.setItem(answer === "added" ? HANDLED_PREFIX + id : `${HANDLED_PREFIX}${id}:${userId}`, answer); }
    catch { /* storage unavailable: the offer may appear again, and adding twice changes nothing */ }
  }
}
