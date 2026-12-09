# TrueFluency Pro — Item-by-Item Build Plan (82 items)

I checked the prompt against the app. Some file names in the prompt don't exist in the app, and some items are already built. Each item below is marked:
**Build** (new work) · **Verify** (probably already built; check it and fix any gaps) · **Correct** (the prompt is wrong; the right version is noted).

Work runs in 6 phases. Each phase ends with tests, a 360px check and a commit before the next one starts.

---

## Phase 1 — Data safety and honesty (the most important fixes)
| # | Item | Status | Plan |
|---|---|---|---|
| 30 | Course pruning guard | Verify | If a course read fails or comes back incomplete, never delete courses. Test three cases: a failed read, a removal during a slow read, and removing the last course |
| 37 | One mock-save serializer | Build | One shared attempt mapper for the immediate save and the background save |
| 38 | Regrade updates Home | Build | Submit and Review share one grading function, and the local topic summary is rebuilt after a regrade |
| 41 | Double-tap lock on generation | Verify/Build | Lock the button synchronously; keep the "find a running job" check before the daily-limit check |
| 42, 34 | Peer files memory-only; teardown keeps saved files | Verify | Full-file viewer uses the server's `cacheable` flag; offline reads need an explicit owner entry |
| 29, 40 | Sign-out purge | Build | Clear sessionStorage, the calculator and app keys, chat mirrors, the query cache and in-memory PDFs |
| 39 | No blob links saved in chat | Verify/Build | Revoke blob links and never save them to history |
| 36 | Question guard | Build | Drop questions with fewer than 4 options or no explanation, and show a gentle notice |
| 35 | Review resets per attempt | Build | Key the review screen by attempt id |
| 32, 9 | Tutor policy | Build | Free gets no Tutor (matches your saved rule). Update `canUseTutorMode`, its test, the picker and plan copy. **Render must also refuse Free Tutor requests; I can't change Render from here** |
| 10 | No "1 Jan 2100" | Build | Synthetic far-future dates show "Active plan"; real dates show "Renews in N days" |
| 33 | Section error boundaries | Build | Localized boundaries with Retry around the PDF viewer, math rendering, chat and CGPA |

## Phase 2 — Sign-in, sharing and plans
| # | Item | Status | Plan |
|---|---|---|---|
| 1 | Splash vs "Signing you in" | Build | Show the signing-in loader only when a saved session exists; guests go from splash straight to Landing. The in-app splash stays as it is |
| 2 | Shared links for signed-in users | Build | Keep the share link through sign-in and open it inside the app (the share code lives in the chat-sharing server file, not `api/public/share.ts`) |
| 3 | "Verilo" naming | Build | Every assistant title and share preview says Verilo |
| 4 | Free / Prep / Mastery names | Verify | Search all customer-facing text for "Core" and "Exam" and fix any found |
| 5 | Free has no diamond | Verify | Diamonds only on Prep and Mastery. **Correct:** the existing Free compass indicator gets removed |
| 6 | Non-scrolling plan preview | Build | Full-screen sheet with swipe cards and dots; each card fits in a 640px-tall screen |
| 7 | Pre-signup CTAs | Build | Guests see "Get started free" or "Start Prep", which lead to sign-up |
| 8 | Upgrade prompts on Home only | Build | Remove them from Practice (inside the mock tests tab) and My Files; limit pop-ups stay |
| 26 | Simpler payment consent | Build | Three points (amount, 30 days, instant access) and one "Pay securely with Paystack" button |

## Phase 3 — Study screens and layout
| # | Item | Status | Plan |
|---|---|---|---|
| 11 | Separate policy sheets | Build | Privacy, Refund and Terms each get their own bottom sheet and link (I'll find where they live today) |
| 12 | CGPA calculator in 3 steps | Build | Level and semesters → courses and grades → result with class of degree |
| 13 | Goal setter in 3 steps | Build | Current CGPA → target → this semester's courses and daily quotas |
| 14 | App walkthrough | Build | A 4-step spotlight tour that replaces the redirect that goes nowhere |
| 15 | Tap-origin theme change | Verify | 400ms circle from the tap point; instant under reduced motion |
| 16, 17 | File cards | Build | Account files use the same 16:10 preview card. Course Shelf adds a unit pill and a progress ring. **Correct:** the faculty tag shows only where the course data has one |
| 18, 19 | PDF scrolling; "Ask Verilo" button | Build | Allow vertical touch scrolling; rename the button and add the Verilo icon |
| 20, 21 | Mock loading screen | Build | Center the mascot exactly; the header scrolls away with the page |
| 23 | Retake vs new mock | Build | "Practice missed questions" reuses the questions you got wrong; "Generate fresh mock" uses the daily allowance |
| 24 | Chat limit banner | Build | Banner with the countdown read from Render's live response, never reset in the browser |
| 25 | Exam countdown card | Build | Ivory card with tabular numbers and a progress bar |
| 27, 46 | Dropdowns | Verify | AppSelect everywhere, 44px targets, 16px text, extra edge padding |
| 43 | Keyboard | Verify | Already resizes the content; check chat and CGPA sheets |
| 44 | Flashcard swipe lock | Build | Add the swipe-lock marker to the card surface |
| 49 | Badge contrast | Build | Amber, green and coral badge text at 4.5:1 or better in light mode |
| 51 | Clear extraction errors | Build | Specific messages for scanned or text-less PDFs |
| 52 | Status bar colour | **Decision** | You earlier asked for a black launch screen. This item asks for navy. I'll keep black unless you say otherwise |

## Phase 4 — Adaptive CGPA guidance (rules 1–17)
- **Rules 1–4:** a pure, tested module for daily quotas, `round(minutes / velocity) × credit multiplier`, using the four velocities and the unit multipliers. Each value gets one test.
- **Rules 5–16:** 12 presets chosen by fixed rules from the target, level, days to exam and weak topics (sub-50%), with tests for each trigger. **Correct:** the Clinical preset only applies to health-science courses; Tutor-dependent presets fall back to review for Free users.
- **Rule 17:** a rest advisory that pops up after more than 3 mocks in 4 hours or 180 minutes of study. It can be dismissed, and "Continue to new mock" starts generation right away. **It never blocks.** Tests prove it never blocks. **Correct:** the "2.4× retention" research claim is removed because it can't be checked; neutral wording replaces it.

## Phase 5 — The 8 reward insignia
- 8 detailed vector medals using brand tokens, as designed in the prompt (star with laurel, shield, winged stopwatch, staircase with torch, magnifier seal, anchor, protected flame, passport seal). Each has a locked state, an earned state and a gentle reveal animation that stays still under reduced motion.
- "Real professional images" = hand-crafted, high-detail vector medals, which stay sharp, work offline and stay light. Each award is triggered by a tested rule tied to real study data, and earned awards are saved with the profile.
- **Correct:** "UI 5.0" and "UI Faculty Seal" wording stays generic so it doesn't imply an official University of Ibadan endorsement.

## Phase 6 — Batch 2 tools and finishing touches
| Item | Plan |
|---|---|
| 5.1 Calculator | Model badge, solar strip, DEG/S/M/Math indicators, bevelled keys with colour zones, stacked fractions and an S⇔D toggle; the existing maths engine stays |
| 5.2 Tutor handover | Replace the flip with a PDF glide-down (220ms), chat rising (320ms) and the attachment chip settling into place |
| 5.3 Flashcards | 3D flip. **Correct:** interval labels come from the real FSRS schedule for each card, not the fixed values in the prompt |
| 5.4 Mock review | Tutor retry hint, 3-layer review (concept, steps, why your answer was wrong) and a question mini-map. Builds on the existing review and jump panel |
| 22 | Install button calls the native prompt already captured in `pwa-provider.tsx`; manual steps show only when it isn't available |
| 28, 47 | Memoize heavy summaries; load the calculator, CGPA screens and policies only when opened |
| 45 | **Correct:** there is no FSRS server clock today. Use the server's saved timestamp when available, otherwise the device clock with a check for clock jumps |
| 48 | Remove the three duplicate screen files outside `src/` (after you say yes) |
| 50 | **Correct:** there's no analytics module; the existing event calls get a small offline queue |
| Design rules | Over 3 type sizes, 2 weights, left alignment, tabular numbers, no card-in-card and one main button. Applied screen by screen as each phase touches it, not as one big rewrite |

---

## Checks after every phase
- Run all tests, plus new tests for each rule: quotas, presets, rest advisory, Tutor policy, the 2100 date and awards.
- Check each phase at 360×640 in light, dark and reduced motion, with no sideways scrolling.
- Phases 1–3 need a signed-in session to test them.

## Can't be confirmed from here
- Render must enforce Free = no Tutor and keep the chat window rules.
- A real Android phone is needed for the install prompt, status bar and keyboard.
- Real Paystack payments and the return to the app afterwards.
