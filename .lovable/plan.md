# TrueFluency Pro — Corrected Master Implementation Prompt

You are implementing fixes and features in TrueFluency Pro (TanStack Start v1, React 19, Tailwind v4, Lovable Cloud). Before you edit any file, read it, and read every file it imports that you will change. Never invent files, symbols, fields or APIs: if a referenced thing does not exist, search for the real one; if there is none, report it instead of creating a fake.

## Global rules
- Use brand tokens only: cream, card, navy, gold, bright gold, dark canvas and dark card. Use no new colours and no hardcoded colour utilities.
- Customer-facing plan names are Free, Prep and Mastery. The internal keys stay free/core/exam.
- Take every price from `src/lib/pricing-copy.ts`. Never write a price inline.
- The in-app splash ("Tap to skip") and the app's opening sequence stay unchanged.
- Work at a 360px width with no sideways scroll. Touch targets are at least 44px. Every animation is gated by reduced motion and pauses when the element is offscreen.
- Apply the design rules only to screens you touch: at most 3 type sizes and 2 weights, left-aligned reading text, `tabular-nums` on every number, no card inside a card, and one solid primary button per screen.
- Make no claims that can't be checked: no research statistics, no official University of Ibadan endorsement, no invented testimonials.
- Work in 6 phases. At the end of each phase, run `bunx vitest run` and check 360×640 in light mode, dark mode and reduced motion. Add one test for each business rule. Then commit before starting the next phase.

## Phase 1 — Data safety and honesty
1. Course pruning (`src/lib/cloud-sync.ts`): keep "ready to write" separate from "allowed to prune". Never delete cloud courses after a failed or incomplete read. Test three cases: a failed read, a removal during a slow read, and removing the last course.
2. Mock saves: `pushMockAttempt` and `pushCloudProfile` use one shared attempt-to-row mapper. The loader mapping stays consistent with it, and saves keep their current timing.
3. Regrade (`src/components/mock-test-flow.tsx`): Submit and Review share one grading function. After a regrade, rebuild `profile.topicScores` with `latestTopicScores` so Home updates. Blanks count against the overall score but not against topic scores; invalid questions are excluded from both.
4. Generation lock: add a synchronous ref lock against double taps. Keep job discovery and `existing_job_id` ahead of the daily-limit dry run.
5. Peer files: the full-file viewer persists a file only when the signing response says `cacheable`. Offline reads require an explicit non-peer locker entry. Peer files stay in memory only. Provider teardown never deletes saved files.
6. Sign-out: clear sessionStorage, the app's `tf.*` and `truefluency-*` keys, chat mirrors, the query cache and in-memory PDF bytes.
7. Chat: revoke blob URLs and never save them to history.
8. Question guard: drop questions with fewer than 4 options or an empty explanation, and show a gentle notice.
9. Review: key the review screen by attempt id.
10. Tutor policy: `canUseTutorMode` returns false for Free. Update `tutor-entitlement.test.ts`, the mode picker, plan copy and the illustrations. Report that Render must also refuse Free Tutor requests.
11. Dates: synthetic far-future expiry dates (for example year 2100) show "Active plan". Real dates show "Renews in N days".
12. Error boundaries: add a section boundary with a Retry button around the PDF viewer, math rendering, chat and the CGPA screens.

## Phase 2 — Sign-in, sharing and plans
13. Show the signing-in loader only when a stored session exists. Guests go from the splash to Landing.
14. Shared chat and mock links: keep the share parameter through sign-in, then open the shared item inside the signed-in app (trace the real share code in `src/lib/chat-sharing.server.ts` and its route).
15. Every assistant name and share preview says "Verilo".
16. Search all customer-facing text for "Core" and "Exam" and replace them with Prep and Mastery.
17. Free shows no insignia; remove the Free compass. Prep and Mastery keep their diamonds.
18. The plan preview (`src/components/landing/plan-sheet.tsx`) becomes a full-screen swipe sheet with dots. Each card fits in a 640px-tall screen without scrolling inside it.
19. Guest buttons read "Get started free" and "Start Prep" and lead to sign-up.
20. Upgrade banners appear on Home only. Remove them from Practice and My Files, and keep the pop-ups shown when a limit is reached.
21. Payment consent (`src/components/upgrade.tsx`): show three points (amount, 30 days of access, instant activation) and one "Pay securely with Paystack" button.

## Phase 3 — Study screens
22. Split the policies into separate Privacy, Refund and Terms sheets, each with its own link.
23. Turn the CGPA calculator into 3 steps: level and semesters, then courses and grades, then the result with the class of degree.
24. Turn the goal setter into 3 steps: current CGPA, then target, then this semester's courses and daily quotas.
25. Replace the walkthrough's redirect, which goes nowhere, with a 4-step spotlight tour: Home, Mocks, Verilo and My Files.
26. Theme change: a 400ms circle that spreads from the tap point, instant under reduced motion. Check the existing version and fix any gaps.
27. Account files use the same 16:10 preview cards as the shelf. Shelf cards add a unit pill and a progress ring, plus a faculty tag only where the course data has one.
28. PDF viewer: allow vertical touch scrolling and rename the button to "Ask Verilo".
29. Mock loading screen: center the mascot inside the rings, and let the header scroll away with the page.
30. Result screen: "Practice missed questions" re-drills the wrong answers with no new generation. "Generate fresh mock" uses the daily allowance.
31. Chat limit: show a banner card with the countdown taken from Render's live usage response. Never reset usage in the browser.
32. Exam countdown: an ivory card with tabular numbers and a progress bar.
33. Dropdowns: AppSelect everywhere, 44px rows, 16px text and collision padding of 16.
34. Keyboard: check that chat and CGPA inputs stay visible when the keyboard opens (the viewport already resizes the content).
35. Add `data-swipe-lock` to the flashcard surface.
36. Light-mode badge text has a contrast ratio of at least 4.5:1.
37. Extraction errors: say specifically when a PDF is scanned or has no selectable text.
38. The status bar and launch colour stay black, as the owner asked earlier. Do not change them to navy.

## Phase 4 — Adaptive CGPA guidance (pure and fully tested)
39. Daily quota: `round(targetMinutes / velocity) × creditMultiplier`.
    - Velocities, in minutes per question: Calculative 3.0, Practical 2.0, Conceptual 1.5, GES 0.75.
    - Multipliers: 1 unit 0.7, 2 units 0.9, 3 units 1.15, 4 or more units 1.35.
40. Twelve presets chosen by fixed rules:
    - Freshman Ramp: 100 Level, days 1–3.
    - First Class Defense: target ≥ 4.50.
    - Second Class Elevation: target 3.50–4.49.
    - Probation Rescue.
    - Calculation Mastery.
    - GES Speed Sprint: 45s per question.
    - Exam Eve: 72 hours or less to the exam.
    - Weak Topic Isolation: topics under 50%.
    - Steady Pacer: 18–24 units.
    - Clinical Diagnostic: health-science courses only.
    - Flashcard Retention.
    - Comprehensive Benchmark.
    Presets that rely on Tutor fall back to review for Free users. Add a test for each trigger.
41. Rest advisory: after more than 3 mocks in 4 hours or 180 minutes of study, show a dismissible bottom sheet. "Review today's mistakes" opens Review. "Continue to new mock" starts generation right away. It never blocks; prove that with a test. Use neutral wording with no statistics.

## Phase 5 — 8 reward insignia
42. Build 8 detailed vector medals using brand tokens only: First Class Pace, Calculation Shield, GES Sprinter, Week One Striker, Mistake Autopsy, High Unit Anchor, Streak Preserver and Exam Ready Passport.
    - Each has a locked state, an earned state and a reveal animation that stays still under reduced motion.
    - Each award comes from a tested rule based on real study data, and earned awards are saved with the profile.
    - The wording stays generic, with no official university seal.

## Phase 6 — Study tools and finishing touches
43. Calculator: model badge, solar strip, DEG, S, M and Math indicators, bevelled keys with colour zones, stacked fractions and an S⇔D toggle. Keep the existing maths engine.
44. Tutor handover: replace `.shelf-flip-exit`. The PDF glides down in 220ms, the chat rises in 320ms, and the attachment chip settles into the composer. Reduced motion makes it instant.
45. Flashcards: a 3D flip. Rating labels show the real FSRS interval for each card. Reduced motion uses a cross-fade.
46. Mock review: a Tutor retry hint, a 3-layer explanation (concept, steps, why the chosen answer was wrong) and a mini-map. Build on the existing review and jump panel.
47. Install: call the `beforeinstallprompt` event already captured in `pwa-provider.tsx`. Show manual steps only when that event isn't available.
48. Performance: memoize heavy summaries, and lazy-load the calculator, the CGPA screens and the policies.
49. FSRS timing: use the server's saved timestamp when available. Otherwise use the device clock, with a guard against clock jumps.
50. Analytics: add a small offline queue around the existing event calls. There is no analytics module today.
51. Ask the owner before deleting the duplicate top-level `chatbot.tsx`, `mock-test-flow.tsx` and `upgrade.tsx`.

## Final report
List each item with its status: done, verified already present, or blocked, with the reason. Name everything still unverified:
- Render enforcing the Tutor and chat rules.
- Physical Android behaviour: install, status bar and keyboard.
- Real Paystack payments.
- Signed-in flows not exercised.
