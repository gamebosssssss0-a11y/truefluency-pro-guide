/**
 * Saved test results are kept oldest first, the order a finished test is appended
 * in. The cloud returns newest first, so anything read from it is put back in
 * this order; screens that show "recent tests" and "latest topic score" rely on it.
 */
import type { AIQuestion, MockAttempt, TopicScore } from "@/lib/profile-store";

export function chronological(attempts: MockAttempt[]): MockAttempt[] {
  return [...attempts].sort((a, b) => a.submittedAt - b.submittedAt);
}

/** One score per course and topic: the one from the most recent test that covered it. */
export function latestTopicScores(attempts: MockAttempt[]): TopicScore[] {
  const latest = new Map<string, TopicScore>();
  for (const attempt of chronological(attempts)) {
    for (const topic of attempt.topics ?? []) {
      latest.set(`${attempt.courseCode}\u0000${topic.topic}`, { course: attempt.courseCode, topic: topic.topic, score: topic.score });
    }
  }
  return Array.from(latest.values());
}

/** The questions of a finished test the student got wrong or left blank, without any that were confirmed faulty. */
export function missedQuestions(attempt: Pick<MockAttempt, "questions" | "answers" | "invalidQuestionIndexes">): AIQuestion[] {
  const faulty = new Set(attempt.invalidQuestionIndexes ?? []);
  return (attempt.questions ?? []).filter(
    (question, i) => !faulty.has(i) && !question.confirmedInvalid && attempt.answers?.[i] !== question.correct_index,
  );
}
