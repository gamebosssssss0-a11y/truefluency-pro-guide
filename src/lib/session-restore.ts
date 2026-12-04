/**
 * Rules for restoring a signed-in session. Kept apart from the profile store so
 * each rule can be tested on its own.
 */
import { chronological, latestTopicScores } from "@/lib/attempt-history";
import type { MockAttempt, Profile, UserCourse } from "@/lib/profile-store";

/** How long the first session check may take before we say something is wrong. */
export const SESSION_CHECK_LIMIT_MS = 10_000;
/** How long sign-in waits for the cloud profile before carrying on. */
export const CLOUD_WAIT_MS = 8_000;
/** A cloud read that has not answered by now is treated as failed, so it can be retried. */
export const CLOUD_LOAD_LIMIT_MS = 25_000;
/** Quiet retries after a failed cloud read. After the last one we wait for the browser to come back online. */
export const CLOUD_RETRY_DELAYS_MS = [5_000, 20_000, 60_000];
/** The auth library repeats "signed in" whenever the tab regains focus; do not reload the account more often than this. */
export const RESYNC_AFTER_MS = 5 * 60_000;

/**
 * True when the auth server could not be reached or is failing, as opposed to
 * having looked at the saved session and rejected it. In the first case the
 * session is still good and must not be shown as "signed out".
 */
export function isAuthUnreachable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, status } = error as { name?: unknown; status?: unknown };
  if (name === "AuthRetryableFetchError") return true;
  return typeof status === "number" && (status === 0 || status >= 500);
}

/** True when this browser is holding a saved Supabase session, valid or not. */
export function hasStoredSession(storage: Pick<Storage, "length" | "key">): boolean {
  for (let i = 0; i < storage.length; i += 1) {
    if (/^sb-[a-z0-9]+-auth-token$/i.test(storage.key(i) ?? "")) return true;
  }
  return false;
}

/** Removes only the saved sign-in token. Saved study data stays on the device. */
export function forgetStoredSession(storage: Pick<Storage, "length" | "key" | "removeItem">): void {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && /^sb-[a-z0-9]+-auth-token(\.\d+|-code-verifier|-user)?$/i.test(key)) keys.push(key);
  }
  keys.forEach((key) => storage.removeItem(key));
}

export function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    work.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/** Per-course records: the cloud's entries, with whatever changed on this device during the read laid on top. */
function mergeRecord<T>(start: Record<string, T>, latest: Record<string, T>, cloud: Record<string, T>): Record<string, T> {
  const out = { ...cloud };
  for (const key of new Set([...Object.keys(start), ...Object.keys(latest)])) {
    if (latest[key] === start[key]) continue;
    if (key in latest) out[key] = latest[key];
    else delete out[key];
  }
  return out;
}

/** The cloud's course list, plus courses added here during the read, minus courses removed here during it. */
function mergeCourses(start: UserCourse[], latest: UserCourse[], cloud: UserCourse[]): UserCourse[] {
  const before = new Map(start.map((c) => [c.code, c]));
  const now = new Map(latest.map((c) => [c.code, c]));
  const out = new Map(cloud.map((c) => [c.code, c]));
  for (const [code, course] of now) if (before.get(code) !== course) out.set(code, course);
  for (const code of before.keys()) if (!now.has(code)) out.delete(code);
  return Array.from(out.values());
}

const RECORD_KEYS = ["courseTestSettings", "aiQuestionsByCourse", "courseTopicAnalysis"] as const;

function unionAttempts(a: MockAttempt[], b: MockAttempt[]): MockAttempt[] {
  const byId = new Map<string, MockAttempt>();
  for (const item of a) byId.set(item.id, item);
  for (const item of b) byId.set(item.id, item);
  return chronological(Array.from(byId.values()));
}

/**
 * Lay a cloud snapshot over the profile on this device.
 *
 * `start` is the profile as it was when the read began and `latest` is the
 * profile now. Anything the student changed while the read was in flight is
 * kept; everything else takes the cloud's value. Finished tests are only ever
 * added, never dropped.
 */
export function mergeCloudSnapshot(start: Profile, latest: Profile, snapshot: Partial<Profile>): Profile {
  const merged: Record<string, unknown> = { ...latest };
  for (const key of Object.keys(snapshot) as (keyof Profile)[]) {
    if (latest[key] !== start[key]) continue;
    if (key === "identity" && latest.identity) continue;
    if (key === "courses" && !snapshot.courses?.length) continue;
    if (snapshot[key] === undefined) continue;
    merged[key] = snapshot[key];
  }
  const result = merged as Profile;
  if (snapshot.courses?.length && latest.courses !== start.courses) {
    result.courses = mergeCourses(start.courses, latest.courses, snapshot.courses);
  }
  for (const key of RECORD_KEYS) {
    const cloud = snapshot[key] as Record<string, unknown> | undefined;
    if (cloud && latest[key] !== start[key]) {
      (result as unknown as Record<string, unknown>)[key] = mergeRecord<unknown>(start[key], latest[key], cloud);
    }
  }
  if (snapshot.attempts) {
    result.attempts = unionAttempts(latest.attempts, snapshot.attempts);
    result.topicScores = latestTopicScores(result.attempts);
  }
  return result;
}
