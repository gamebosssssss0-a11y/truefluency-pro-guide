import { describe, expect, it } from "vitest";
import { chatWindowStart, nextChatReset } from "./entitlements";
import { clockOffsetMs, formatResetClock, formatResetIn, msUntilReset, nextResetSentence, resetSentence } from "./reset-time";

const H = 3_600_000;
const M = 60_000;

describe("how long is left", () => {
  it("is rounded UP so a student is never told it is sooner than it is", () => {
    expect(formatResetIn(3 * H + 24 * M)).toBe("3h 24m");
    expect(formatResetIn(3 * H + 24 * M - 1)).toBe("3h 24m");
    expect(formatResetIn(3 * H + 23 * M + 1)).toBe("3h 24m");
    expect(formatResetIn(H)).toBe("1h");
    expect(formatResetIn(4 * H)).toBe("4h");
    expect(formatResetIn(45 * M)).toBe("45m");
    expect(formatResetIn(1)).toBe("1m");
    expect(formatResetIn(0)).toBe("less than a minute");
    expect(formatResetIn(-5000)).toBe("less than a minute");
    expect(formatResetIn(72 * M)).toBe("1h 12m");
    expect(formatResetIn(H + 5 * M)).toBe("1h 05m");
  });
});

describe("the reset clock is shown in Lagos time whatever the phone's time zone is", () => {
  it.each([
    ["2026-12-02T15:00:00Z", "4:00 PM"],     // 16:00 Lagos
    ["2026-12-02T19:00:00Z", "8:00 PM"],     // 20:00 Lagos
    ["2026-12-02T23:00:00Z", "12:00 AM"],    // 00:00 Lagos the next day
    ["2026-12-02T03:00:00Z", "4:00 AM"],
    ["2026-12-02T07:00:00Z", "8:00 AM"],
    ["2026-12-02T11:00:00Z", "12:00 PM"],
  ])("%s is %s", (iso, label) => {
    expect(formatResetClock(new Date(iso))).toBe(label);
  });
});

describe("the sentences a student reads", () => {
  const info = { resets_at: "2026-12-02T15:00:00Z", server_time: "2026-12-02T11:36:00Z", received_at_ms: Date.parse("2026-12-02T11:36:00Z") };
  const now = Date.parse("2026-12-02T11:36:00Z");

  it("says when AI usage resets", () => {
    expect(resetSentence(info, now)).toBe("AI usage resets in 3h 24m.");
    expect(nextResetSentence(info)).toBe("Your next reset is at 4:00 PM.");
  });
  it("says it plainly when the allowance is used up", () => {
    const stopped = { ...info, limit: "window" as const, server_time: "2026-12-02T13:48:00Z", received_at_ms: Date.parse("2026-12-02T13:48:00Z") };
    expect(resetSentence(stopped, Date.parse("2026-12-02T13:48:00Z"))).toBe("You've reached your AI limit. Your allowance resets in 1h 12m.");
  });
  it("names midnight when the whole day's allowance is used", () => {
    const day = { resets_at: "2026-12-02T23:00:00Z", server_time: "2026-12-02T20:00:00Z", received_at_ms: Date.parse("2026-12-02T20:00:00Z"), limit: "day" as const };
    expect(resetSentence(day, Date.parse("2026-12-02T20:00:00Z"))).toBe("You've used all of today's AI allowance. It resets in 3h (12:00 AM).");
  });
  it("never uses a weekday or the old 'Monday 12' wording", () => {
    for (const text of [resetSentence(info, now), nextResetSentence(info), resetSentence({ ...info, limit: "window" }, now), resetSentence({ ...info, limit: "day" }, now)]) {
      expect(text).not.toMatch(/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/);
    }
  });
});

describe("the countdown follows the server's clock, not the phone's", () => {
  it("is right on a phone whose clock is three hours fast", () => {
    const serverNow = Date.parse("2026-12-02T11:36:00Z");
    const received = serverNow + 3 * H;                              // the phone thinks it is 14:36 UTC
    const info = { resets_at: "2026-12-02T15:00:00Z", server_time: new Date(serverNow).toISOString(), received_at_ms: received };
    expect(clockOffsetMs(info)).toBe(3 * H);
    expect(msUntilReset(info, received)).toBe(3 * H + 24 * M);        // still 3h 24m, not 24m
    expect(msUntilReset(info, received + 10 * M)).toBe(3 * H + 14 * M);
  });
  it("is right on a phone whose clock is a day behind", () => {
    const serverNow = Date.parse("2026-12-02T11:36:00Z");
    const received = serverNow - 24 * H;
    const info = { resets_at: "2026-12-02T15:00:00Z", server_time: new Date(serverNow).toISOString(), received_at_ms: received };
    expect(msUntilReset(info, received)).toBe(3 * H + 24 * M);
  });
  it("never goes below zero and falls back gracefully when the server sent no clock", () => {
    expect(msUntilReset({ resets_at: "2026-12-02T15:00:00Z", server_time: "2026-12-02T16:00:00Z", received_at_ms: 1 }, 1)).toBe(0);
    expect(msUntilReset({ resets_at: "nonsense" }, 1)).toBe(0);
    expect(msUntilReset({ resets_at: "2026-12-02T15:00:00Z" }, Date.parse("2026-12-02T14:00:00Z"))).toBe(H);
  });
});

describe("the four-hour boundaries (the same blocks the database uses)", () => {
  it.each([
    ["2026-12-02T22:59:59Z", "2026-12-02T19:00:00.000Z", "2026-12-02T23:00:00.000Z"],     // 23:59:59 Lagos
    ["2026-12-02T23:00:00Z", "2026-12-02T23:00:00.000Z", "2026-12-03T03:00:00.000Z"],     // 00:00:00 Lagos: the new day's first window
    ["2026-12-03T02:59:59Z", "2026-12-02T23:00:00.000Z", "2026-12-03T03:00:00.000Z"],     // 03:59:59 Lagos
    ["2026-12-03T03:00:00Z", "2026-12-03T03:00:00.000Z", "2026-12-03T07:00:00.000Z"],     // 04:00:00 Lagos
    ["2026-12-03T06:59:59Z", "2026-12-03T03:00:00.000Z", "2026-12-03T07:00:00.000Z"],     // 07:59:59 Lagos
    ["2026-12-03T07:00:00Z", "2026-12-03T07:00:00.000Z", "2026-12-03T11:00:00.000Z"],     // 08:00:00 Lagos
  ])("%s", (now, start, end) => {
    expect(chatWindowStart(new Date(now)).toISOString()).toBe(start);
    expect(nextChatReset(new Date(now)).toISOString()).toBe(end);
  });
});
