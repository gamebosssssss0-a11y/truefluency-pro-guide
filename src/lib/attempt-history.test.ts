import { describe, expect, it } from "vitest";
import { chronological, latestTopicScores, missedQuestions } from "./attempt-history";
import type { AIQuestion, MockAttempt } from "./profile-store";

const attempt = (id: string, submittedAt: number, score: number) =>
  ({ id, courseCode: "PHY 101", submittedAt, topics: [{ topic: "Motion", score }] }) as unknown as MockAttempt;
const question = (id: string, over: Partial<AIQuestion> = {}) => ({ id, correct_index: 1, ...over }) as unknown as AIQuestion;

describe("saved test results", () => {
  const fromCloud = [attempt("newest", 3, 90), attempt("middle", 2, 50), attempt("oldest", 1, 10)];
  it("are kept oldest first even when the cloud sends newest first", () => {
    expect(chronological(fromCloud).map((a) => a.id)).toEqual(["oldest", "middle", "newest"]);
    expect(chronological(fromCloud).slice(-1)[0].id).toBe("newest");
  });
  it("give each topic the score from the newest test, not the oldest", () => {
    expect(latestTopicScores(fromCloud)).toEqual([{ course: "PHY 101", topic: "Motion", score: 90 }]);
  });
});

describe("missed-question practice", () => {
  it("takes wrong and blank questions only, leaving out faulty ones", () => {
    const missed = missedQuestions({
      questions: [question("right"), question("wrong"), question("blank"), question("faulty"), question("confirmed", { confirmedInvalid: true })],
      answers: [1, 0, null, 0, 0],
      invalidQuestionIndexes: [3],
    });
    expect(missed.map((q) => q.id)).toEqual(["wrong", "blank"]);
  });
});
