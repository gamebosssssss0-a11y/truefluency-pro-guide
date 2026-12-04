/**
 * Practise the questions a student missed in a finished test. It reuses the saved
 * questions: nothing is generated, no daily allowance is used, and nothing is
 * written to scores, history or an unfinished test.
 */
import { useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/ui/back-button";
import { MathText } from "@/components/math-text";
import type { AIQuestion } from "@/lib/profile-store";
import { cn } from "@/lib/utils";

export function MissedPractice({ questions, courseCode, onDone, renderWhy }: {
  questions: AIQuestion[];
  courseCode: string;
  onDone: () => void;
  /** The explanation for a question, or null when this student's plan does not include it. */
  renderWhy: (question: AIQuestion, picked: number) => ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>(() => questions.map(() => null));
  const [finished, setFinished] = useState(false);
  const question = questions[index];
  const picked = picks[index];
  const answered = picked !== null && picked !== undefined;
  const right = questions.filter((q, i) => picks[i] === q.correct_index).length;

  const restart = () => {
    setPicks(questions.map(() => null));
    setIndex(0);
    setFinished(false);
  };

  return (
    <div className="study-utility-page tf-visual-phase2 min-h-screen">
      <div className="mx-auto w-full max-w-[40rem] px-4 pb-16 pt-6 sm:px-6">
        <div className="mb-4 flex items-center gap-2">
          <BackButton onBack={onDone} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">Missed-question practice</p>
            <p className="text-xs text-muted-foreground">{courseCode} · not scored</p>
          </div>
        </div>

        {finished || !question ? (
          <section className="rounded-2xl border border-border bg-card p-6 text-center">
            <h1 className="font-display text-2xl font-semibold text-foreground">{right} of {questions.length} right this time</h1>
            <p className="mt-2 text-sm text-muted-foreground">This was practice only. Your saved score has not changed.</p>
            <Button size="lg" className="mt-5 min-h-11 w-full" onClick={restart}>Practise them again</Button>
            <Button size="lg" variant="outline" className="mt-2 min-h-11 w-full" onClick={onDone}>Back to result</Button>
          </section>
        ) : (
          <section aria-label={`Missed question ${index + 1} of ${questions.length}`} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Question {index + 1} of {questions.length} · {question.topic}
            </p>
            <div className="break-words whitespace-pre-wrap text-lg font-semibold leading-8 text-foreground"><MathText examMath>{question.question}</MathText></div>
            <div className="mt-4 space-y-2">
              {question.options.map((option, i) => {
                const isRight = answered && i === question.correct_index;
                const isWrong = answered && picked === i && i !== question.correct_index;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={picked === i}
                    aria-disabled={answered}
                    onClick={() => { if (!answered) setPicks((current) => current.map((value, at) => (at === index ? i : value))); }}
                    className={cn(
                      "flex min-h-14 w-full items-start gap-3 rounded-xl border bg-card p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      isRight ? "border-success bg-success/10" : isWrong ? "border-destructive bg-destructive/10" : "border-border hover:border-accent/50",
                    )}
                  >
                    <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border text-xs font-semibold text-muted-foreground">
                      {isRight ? <Check className="h-3.5 w-3.5 text-success" /> : isWrong ? <X className="h-3.5 w-3.5 text-destructive" /> : String.fromCharCode(65 + i)}
                    </span>
                    <span className="min-w-0 flex-1 break-words whitespace-pre-wrap text-base leading-7 text-foreground"><MathText examMath>{option}</MathText></span>
                    {isRight ? <span className="sr-only">Correct answer</span> : null}
                    {isWrong ? <span className="sr-only">Your answer, incorrect</span> : null}
                  </button>
                );
              })}
            </div>
            {answered ? (
              <div aria-live="polite">
                <p className="mt-4 text-sm font-semibold text-foreground">{picked === question.correct_index ? "Correct" : "Not quite"}</p>
                {renderWhy(question, picked)}
                <Button size="lg" className="mt-4 min-h-11 w-full" onClick={() => { if (index + 1 < questions.length) setIndex(index + 1); else setFinished(true); }}>
                  {index + 1 < questions.length ? "Next question" : "See how you did"}
                </Button>
              </div>
            ) : null}
          </section>
        )}
      </div>
    </div>
  );
}
