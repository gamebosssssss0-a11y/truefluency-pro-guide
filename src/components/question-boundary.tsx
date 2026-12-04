import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Keeps one question that cannot be drawn from taking down the whole test. */
export class QuestionBoundary extends Component<
  { questionIndex: number; onSkip?: () => void; children: ReactNode },
  { failedAt: number | null }
> {
  state: { failedAt: number | null } = { failedAt: null };

  static getDerivedStateFromProps(props: { questionIndex: number }, state: { failedAt: number | null }) {
    // Moving to another question clears the failure.
    return state.failedAt !== null && state.failedAt !== -1 && state.failedAt !== props.questionIndex ? { failedAt: null } : null;
  }

  static getDerivedStateFromError() {
    return { failedAt: -1 };
  }

  componentDidCatch(error: unknown) {
    console.error("[mock] a question could not be shown", error);
    this.setState({ failedAt: this.props.questionIndex });
  }

  render() {
    if (this.state.failedAt === null) return this.props.children;
    return (
      <section role="alert" className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">This question couldn’t be shown</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your test and other answers are safe.</p>
        {this.props.onSkip ? <Button className="mt-4 min-h-11 w-full" onClick={this.props.onSkip}>Skip to the next question</Button> : null}
      </section>
    );
  }
}
