import { describe, expect, it } from "vitest";
import { findGuestProgress, guestMergePatch, rememberGuestAnswer } from "./guest-merge";
import type { MockAttempt, Profile, UserCourse } from "./profile-store";

const course = (code: string): UserCourse => ({ code, name: code, status: "Compulsory", source: "manual" }) as UserCourse;
const attempt = (id: string, submittedAt: number, score = 50) =>
  ({ id, courseCode: "PHY 101", courseTitle: "Physics", score, correct: 1, total: 2, submittedAt, topics: [{ topic: "Motion", score }] }) as unknown as MockAttempt;
const account = (over: Partial<Profile> = {}) =>
  ({ identity: { kind: "email", name: "Ada", email: "ada@example.test" }, courses: [], attempts: [], topicScores: [], hasCompletedFirstMock: false, ...over }) as unknown as Profile;
const saved = (kind: "guest" | "email", over: Record<string, unknown> = {}) =>
  JSON.stringify({ identity: kind === "guest" ? { kind, name: "Guest" } : { kind, name: "Bayo", email: "bayo@example.test" }, attempts: [attempt("g1", 10)], courses: [course("MTH 101")], ...over });

function memory(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}
const key = (id: string) => `truefluency-profile-v2:user:${id}`;

describe("guest records offered to a signed-in account", () => {
  it("finds practice saved as a guest", () => {
    const found = findGuestProgress(memory({ [key("guest-1")]: saved("guest") }), account(), "me");
    expect(found?.attempts.map((a) => a.id)).toEqual(["g1"]);
    expect(found?.courses.map((c) => c.code)).toEqual(["MTH 101"]);
  });

  it("never reads another account's records", () => {
    expect(findGuestProgress(memory({ [key("someone-else")]: saved("email") }), account(), "me")).toBeNull();
  });

  it("offers nothing to a guest, and nothing for a damaged or empty record", () => {
    const guest = account({ identity: { kind: "guest", name: "Guest" } });
    expect(findGuestProgress(memory({ [key("guest-1")]: saved("guest") }), guest, "me")).toBeNull();
    expect(findGuestProgress(memory({ [key("a")]: "{broken", [key("b")]: saved("guest", { attempts: [] }), [key("c")]: saved("guest", { attempts: [{ id: 3 }] }) }), account(), "me")).toBeNull();
  });

  it("adds without duplicating and keeps the account's own course and newest topic score", () => {
    const mine = account({ attempts: [attempt("mine", 20, 90)], courses: [course("C-MTH 101")] });
    const store = memory({ [key("guest-1")]: saved("guest", { attempts: [attempt("g1", 10, 10), attempt("mine", 20, 90)] }) });
    const found = findGuestProgress(store, mine, "me")!;
    const patch = guestMergePatch(mine, found);
    expect(patch.attempts?.map((a) => a.id)).toEqual(["g1", "mine"]);
    expect(patch.courses?.map((c) => c.code)).toEqual(["C-MTH 101"]);
    expect(patch.topicScores).toEqual([{ course: "PHY 101", topic: "Motion", score: 90 }]);
    expect(findGuestProgress(store, account({ ...mine, ...patch }), "me")).toBeNull();
  });

  it("after adding, no account on this device is offered them again; the guest copy stays", () => {
    const store = memory({ [key("guest-1")]: saved("guest") });
    rememberGuestAnswer(store, findGuestProgress(store, account(), "me")!, "me", "added");
    expect(findGuestProgress(store, account(), "me")).toBeNull();
    expect(findGuestProgress(store, account(), "other")).toBeNull();
    expect(store.getItem(key("guest-1"))).toBeTruthy();
  });

  it("'not mine' is remembered only for the account that said it", () => {
    const store = memory({ [key("guest-1")]: saved("guest") });
    rememberGuestAnswer(store, findGuestProgress(store, account(), "me")!, "me", "not-mine");
    expect(findGuestProgress(store, account(), "me")).toBeNull();
    expect(findGuestProgress(store, account(), "other")).not.toBeNull();
  });
});
