import { describe, expect, it } from "vitest";
import { forgetStoredSession, hasStoredSession, isAuthUnreachable, mergeCloudSnapshot, withTimeout } from "./session-restore";
import type { MockAttempt, Profile, UserCourse } from "./profile-store";

const course = (code: string): UserCourse => ({ code, name: code, status: "Compulsory", source: "manual" }) as UserCourse;
const attempt = (id: string, submittedAt: number) =>
  ({ id, courseCode: "PHY 101", courseTitle: "Physics", score: 50, correct: 1, total: 2, submittedAt, topics: [{ topic: "Motion", score: 50 }] }) as unknown as MockAttempt;
const base = (over: Partial<Profile> = {}) =>
  ({ identity: null, courses: [], attempts: [], topicScores: [], courseTestSettings: {}, aiQuestionsByCourse: {}, courseTopicAnalysis: {}, faculty: null, inProgressTest: null, ...over }) as unknown as Profile;

function memoryStorage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k); },
    keys: () => Array.from(map.keys()),
  };
}

describe("an unreachable auth server is not a sign-out", () => {
  it("recognises network and server failures", () => {
    expect(isAuthUnreachable({ name: "AuthRetryableFetchError", status: 0 })).toBe(true);
    expect(isAuthUnreachable({ name: "AuthApiError", status: 503 })).toBe(true);
  });
  it("treats a rejected session as rejected", () => {
    expect(isAuthUnreachable({ name: "AuthApiError", status: 400 })).toBe(false);
    expect(isAuthUnreachable(null)).toBe(false);
  });
});

describe("signing in again removes only the token", () => {
  const entries = { "sb-abcdef-auth-token": "t", "sb-abcdef-auth-token-code-verifier": "v", "truefluency-profile-v2:user:1": "study data" };
  it("notices a saved session", () => {
    expect(hasStoredSession(memoryStorage(entries))).toBe(true);
    expect(hasStoredSession(memoryStorage({ "truefluency-profile-v2:user:1": "x" }))).toBe(false);
  });
  it("keeps the study data", () => {
    const storage = memoryStorage(entries);
    forgetStoredSession(storage);
    expect(storage.keys()).toEqual(["truefluency-profile-v2:user:1"]);
  });
});

describe("laying the cloud copy over this device", () => {
  it("takes the cloud's values for anything untouched", () => {
    const start = base({ faculty: "Old" });
    expect(mergeCloudSnapshot(start, start, { faculty: "Science" }).faculty).toBe("Science");
  });
  it("keeps what the student changed while the read was in flight", () => {
    const start = base({ faculty: "Old" });
    const latest = { ...start, faculty: "Arts", inProgressTest: { currentIndex: 4 } } as unknown as Profile;
    const merged = mergeCloudSnapshot(start, latest, { faculty: "Science" });
    expect(merged.faculty).toBe("Arts");
    expect(merged.inProgressTest).toEqual({ currentIndex: 4 });
  });
  it("never drops a finished test from either side", () => {
    const start = base({ attempts: [attempt("a", 1)] });
    const latest = { ...start, attempts: [attempt("b", 2), attempt("a", 1)] };
    const merged = mergeCloudSnapshot(start, latest, { attempts: [attempt("c", 3)] });
    expect(merged.attempts.map((a) => a.id)).toEqual(["a", "b", "c"]);
    expect(merged.topicScores).toHaveLength(1);
  });
  it("does not blank courses because the cloud list came back empty", () => {
    const start = base({ courses: [course("PHY 101")] });
    expect(mergeCloudSnapshot(start, start, { courses: [] }).courses).toHaveLength(1);
  });
  it("keeps cloud courses when one is added here during the read", () => {
    const start = base({ courses: [course("PHY 101")] });
    const latest = { ...start, courses: [...start.courses, course("GES 101")] };
    const merged = mergeCloudSnapshot(start, latest, { courses: [course("PHY 101"), course("MTH 101")] });
    expect(merged.courses.map((c) => c.code).sort()).toEqual(["GES 101", "MTH 101", "PHY 101"]);
  });
  it("respects a course removed here during the read", () => {
    const start = base({ courses: [course("PHY 101"), course("MTH 101")] });
    const latest = { ...start, courses: [start.courses[0]] };
    const merged = mergeCloudSnapshot(start, latest, { courses: [course("PHY 101"), course("MTH 101")] });
    expect(merged.courses.map((c) => c.code)).toEqual(["PHY 101"]);
  });
});

describe("a read that never answers", () => {
  it("fails after the limit", async () => {
    await expect(withTimeout(new Promise(() => {}), 5, "cloud read")).rejects.toThrow("cloud read timed out");
  });
});
