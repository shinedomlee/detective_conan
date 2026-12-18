# Detective Conan — M3 Acceptance Review

- **Date:** 18 December 2026
- **Build reviewed:** local preview at `http://127.0.0.1:4173` (engine v0.1.0, case format 0.1, all cases v1.0.0)
- **Specs:** *PRD: Case Scripts and H5 Engine* and *Logic & Reasoning Curriculum* (both dated 13 December 2026)
- **Point of view:** product manager, checking the build against the specs for M3 sign-off

---

## 1. Scope and method

M3, per the PRD release plan: Cases 9–19; four new components (Choose, Link, Probe, Meter); Reasoning Autopsy (EN-07, PC-06, TA-11); Watson mode (PV-07); before/after check (TA-13); plus calibration (TA-12), CSV export (PV-08) and playtest notes (AU-07). Exit gate: *"Rank 1 story done; before/after check"*.

What I did:

- Played **CB1-01** end to end, deliberately triggering a trap, a hint, an unproved accusation and a wrong accusation.
- Played **CB2-01** end to end (with a Link trap), and **CB2-02** up to its Probe step (with a confounded-test trap), then reloaded the page to test resume.
- Took the **Baseline Check (Form A)** end to end.
- Inspected `packs/index.json`, every pack manifest and all 21 case programs, `registries/registries.json`, the IndexedDB store, the service-worker precache list, bundle sizes, and parts of the shipped code (mastery criteria, PIN handling, pack hash check).

## 2. Verdict

The engine and the M3 features are in and mostly work. **The M3 gate is not met in substance:**

- With the current content and mastery rule, only 2 of 25 units can ever be mastered.
- The before/after check can't detect growth.
- The unit registry no longer matches the curriculum.

**Severity scale**

- **High:** blocks the M3 gate or the learning goal.
- **Medium:** hurts teaching or data quality.
- **Low:** polish.

---

## 3. Issues and inconsistencies

### 3.1 Learning model

**L1 · High · Mastery is unreachable for 23 of 25 units**

- **Shipped criteria:** 3 clean solves, 2 settings, a proved accusation, 0 hints, at most 1 retry, and at least 7 days between the first and last solve.
- **Counting:** solves are counted once per case version. A case's hint count is the highest across all its attempts, so one hint rules that case version out for good. Replays never add a solve.
- **No side cases exist.** A pack can only be `story` or `check`, and there are no templates. The parent view's "Recommended Side Practice & Spaced Review" shows text (unit, reason) with nothing to launch.
- **Coverage:** only D3 (CB1-05, CB1-08, CB3-04) and I1 (CB2-02, CB3-01, CB3-04) appear in 3 or more story cases across 2 settings. Every F unit is airport-only: F1 has 2 cases, F2 1, F3 1, F4 2.
- **Conflicts with:**
  - the success measure *"18 of the 21 units … by the end of M3"*;
  - the M2 gate *"F units mastered"*;
  - the PRD overview's *"side cases needed for practice"*;
  - CC-16, AU-06 and TA-10 (all M2).

**L2 · High · The before/after check can't measure growth**

- The pack description says *"covering all 5 reasoning pillars"*, but the units are F1, E1, I1, I3 and C1: four pillars, with no Deduction.
- There is one item per unit, five items in all.
- **Items give away the strategy or the answer**, so expect near-ceiling scores on both forms:
  - *"Change ONLY Soil Moisture while keeping Sunlight steady."*
  - The evidence card *"Lockers #1, #2, #3 opened only with silver tokens"* restates the correct option.
  - *"Ali's hallway rumor settles the question"* is the only alternative to a clear eyewitness.
- **Form B is open from the start**, and the end screen offers "Play Case Again". The check also runs inside full case chrome: beat stepper, stars and Clue Board.
- **Conflicts with** TA-13 and the success measure *"bigger gains on taught units than on units not yet taught"*. By the post-check every tested unit has been taught, so nothing is left as a control.

### 3.2 Curriculum fidelity

**C1 · High · Registry unit IDs no longer mean what the curriculum says**

The F and D units match. The E, I and C units have been reshuffled:

| ID | Curriculum doc | Build registry |
|---|---|---|
| E1 | Best explanation | Find the rule |
| E2 | Cause or coincidence | Counterexamples (falsification & causal links) |
| E3 | Decisive questions (opens R2) | Hypotheses (rival stories & best overall fit) |
| E4 | Fair tests | Test by analogy |
| E5 | — | Update your story |
| I1 | Find the rule | Fair tests |
| I2 | Samples | Pattern & sample |
| I3 | Likely or sure? | Likely or sure? |
| I4 | Weigh evidence (opens R2; R1 by counting) | Weigh evidence (R1) |
| I5 | Witnesses and sources | Cause or luck? |
| I6 | Analogy (opens R2) | — |
| C1 | Arguments (opens R2; R1 "because…") | Testimony check |
| C2 | Hidden premises | Claims & reasons |
| C3 | Fallacies | Spot weak tricks |
| C4 | Mind traps | Mind traps |
| C5 | How sure am I? | How sure am I? |

- **Rank changes:** all 25 registry units open at Rank 1. Analogy (build E4, used in CB2-03) and Arguments (roughly build C2) were Rank 2 concepts in the curriculum.
- **Missing and new units:** Hidden premises (a Rank 1 unit) and Decisive questions are gone. "Update your story" is new.
- **Effect:** the parent view, mastery, check results and every unit-keyed metric now disagree with the curriculum doc. The PRD says Casefiles refer only to registry IDs and that CI keeps guides and registry in agreement.

**C2 · High · 21 of 25 units are stubs**

- **Foundation:** F1–F4 carry 10–11 objectives, 4–7 traps and 3–5 patterns each.
- **Everything else:** every D, E, I and C unit carries exactly 1 objective, 2 traps and 1 pattern.
- The unit guides the PRD scheduled don't appear to have reached the registry: Deduction.md in M1, and the Explanation, Critical thinking and Induction guides in M2.

**C3 · Medium · The Rank 1 path differs from "Chris's path through Rank 1"**

- **Grouping:** casebooks are grouped by setting (CB1 airport 8, CB2 school 6, CB3 kitchen 5), not by reasoning (Certainty 8, Explanation 5, Uncertainty 6).
- **Order:** probability units (I2–I4) sit in CB2, before critical thinking. The curriculum puts probability last on purpose.
- **Settings:** the hawker-centre setting is gone. Registry settings are airport, school and kitchen.
- **CB1 changes:**
  - Case 4 adds D6 (curriculum: F4 only).
  - Case 7 is "Three Witnesses" (curriculum: "Two Honest, One Fibbing").
  - The Case 8 finale teaches F1, F4, D1, D3 and D4 with no grid (curriculum: D6, D1 and D3 on a 3×3 grid).
- **CB2 and CB3:** all 11 cases differ from curriculum cases 9–19. The curriculum finale "The Control Tower Mix-up" (D4, E1, I5, C4, C5) is replaced by "The Grand Tasting Finale" (E5, I5, C5).

### 3.3 Teaching quality inside cases

**T1 · Medium · Answers leak to the player**

- **Hidden facts shown:** accusation options print hidden attributes. CB2-01 offers *"Sam (table: east, tray: fizzing)"*, though the PRD keeps attributes hidden until a clue or a `shown:` line reveals them.
- **Prompt states the step:** CB1-01's cross-out prompt states the inference: *"Cross out the passengers who are not flying to Tokyo."*
- **Demo gives away the puzzle:** CB2-02's Model line (*"To test if the heater dried it, change ONLY heater air"*) comes before the Try that asks which hypothesis is right.
- **Result names the insight:** the Probe log reports *"Result unclear (two things changed)"*, which is what the player should work out.
- **Feedback names the button:** CB1-08 says *"Tap 'Can't tell yet'!"*

**T2 · Medium · Fair-play gaps outside accusations**

- CB2-01 asks for *"the rule matching all tables"* but never shows which tables foamed. The only clues are *"Blue ribbon labels sit neatly beside every poster"* and *"Only the East bench held both vinegar and baking soda"*. The answer rests on knowing that vinegar and baking soda fizz.
- The compiler's solver and fair-play checks (CC-06, CC-08) cover accusations. Whether a supporting clue really supports the chosen answer in Choose and Link is not checked.

**T3 · Medium · Some statements teach the wrong rule**

- *"Only the Saw and Heard lines are facts"* (CB1-01, and the PRD's example script) contradicts the later units on hearsay and source checking.
- *"Keep only causes that physically touch the result"* (CB2-01 Model) is false as a general rule.
- **The Rank 1 likelihood scale uses percentages:** *"0% Impossible · 50% Possible · 80% Likely · 100% Certain"*.
  - The curriculum uses words and counts, with no percentages until Rank 4.
  - "Possible" does not mean 50%.
  - The natural answer for a 9-green-1-white jar ("Likely") is labelled 80%.

**T4 · Medium · Deviations from the teaching policy and component contract**

- **Hints:**
  - The hint button works before the first wrong try. The Rank 1 policy offers hints only after one wrong try.
  - The Eliminate hint ladder has one step ("0/1"), and several other interactions have fewer than three (TA-02).
  - Hint 1 didn't highlight any card (PC-04).
- **Demos:** four cases have no Model-beat demo: CB1-07, CB2-02, CB2-04 and CB3-03. The two demos I saw (CB1-01, CB2-01) were static cards, with no animated hand (PC-05).
- **Case size:**
  - CB1-08 binds 5 units and CB3-04 and CB3-05 bind 3 each. The PRD rule is *"one main unit and at most one supporting unit"*.
  - CB1-01's Try has 5 cards to sort; the Rank 1 limit is 3–4 items.
- **Link component:** it is a two-column matcher with a text list ("A -> B"). There are no arrows and no mechanism, unlike the curriculum's cause-arrow builder.
- **Wrong arrests (arguable):** a wrong accusation backed by a complete proof set for another suspect (Ali with K1+K2) goes straight through as a wrong arrest. Watson doesn't point at the gap first.

**T5 · Medium · Cases are much shorter than their labels**

Case programs hold 235–490 words and 1–5 interactions. CB1-01's Autopsy logged 125 s of puzzle time, deliberate mistakes included, against a "~12 min" label.

**T6 · Medium · M3 data will be biased**

- Confidence is pre-selected as "Think", which biases calibration (TA-12).
- **The co-play card has three problems (PV-07):**
  - It (*"Ask your child to explain why…"*) appears when the child plays alone.
  - The child can mark himself "Clear" or "Needs work".
  - It shows the same generic sentence at every accusation, not Watson's questions for that case.

### 3.4 Product and UX

**U1 · Medium · Internal identifiers on kid-facing screens**

- **Case and trap codes:** "Case CB1-01 | Skyport Airport"; "Watson noticed trap F1-T3".
- **Clue codes:** K1/K2, K0/K1, ev1/ev2 and w1/w2, plus "Clue K2" in dialogue.
- **Actor IDs:** "(bumble)", "(prof_lim)".
- **Autopsy heading:** "classify@1 (bumble-statement) (classify@1)".
- **Parent peek:** "Traps logged in IndexedDB (6 events)" and "Objectives logged F1.R1.a".
- **Other labels:** "(Carry Prompt)", "Rank R1", and the "v0.1.0" chip.
- **Parent UI:** requirement IDs such as "Session Break Reminder (EN-14)".

**U2 · Medium · The Reasoning Autopsy isn't kid-readable**

- It is an optional tab on the end screen, so the child may never open it.
- It reads as a debug replay, with component IDs and trap codes.
- Its read-only replay still says *"All cards sorted! Tap Check answers below."*

**U3 · Medium · Parent and author controls in kid mode without a PIN**

- The "Parent peek" tab.
- "Export Save JSON" and "Import Save JSON" on the end screen and the map.
- "Backup JSON" in the tools dock.
- The author debug overlay. It opens after a few quick taps on "v0.1.0" and offers label jumps, Reset Case and Import JSON.

**U4 · Medium · No locks**

All 19 story cases and Form B are open before anything is solved. EN-13 lists *"cases, locks and earned cards"*, and the curriculum ends each casebook on mastery.

**U5 · Low · Polish**

- "Check source!" tags stay on a card after it is moved to the right bin.
- Instructions repeat two or three times on Eliminate and Link.
- "1 Casebook cards"; CB2's header shows the global card total (3) beside the per-casebook solved count (1).
- The airport hero picture appears on CB2, CB3 and the check.
- Case numbers restart at 1 in each casebook; the curriculum numbers them 1–19.
- The end screen's main button is "Play Case Again", next to two break prompts shown at once.
- Suspect cards show raw text such as "cap: red | flight: Osaka"; the PRD's risk mitigation calls for picture-first clues.
- When a case awards two cards, the first card's "Continue to Carry Prompt" button leads to the second card.
- The PIN dialog has both Close and Cancel.
- File names drift from titles: `cb2-03-noisy-hallway-rumor.case.json` holds "The Veering Paper Glider", and `cb2-01-science-fair-volcano` holds "The Foaming Volcano Tray".
- The web manifest forces `"orientation": "landscape"`; NF-01 wants phones in portrait.

### 3.5 The docs themselves

- **D1:** the curriculum still says *"a design requirement for Detective Konan"* and *"Eight decisions need settling before game design starts"*.
- **D2:** the PRD's open decisions are still open at M3: main device (needed for M1); language, art, read-aloud and hosting (M2); Watson mode (M3).
- **D3:** the PRD's *"one main unit and at most one supporting unit"* contradicts the curriculum's own Case 8 (3 units) and Case 19 (5 units).
- **D4:** the measurement design checks only before Casebook 1 and after Rank 1. By the second check no Rank 1 unit is untaught, so the control needs Rank 2-only units in the check or an extra check in between.
- **D5:** the PRD assumes side cases but never says whether replays count toward mastery. The build excludes replays, and excludes hinted case versions for good.
- **D6:** the PRD lint allows *"15 minutes or less"*; the curriculum targets 10–15 minutes.

---

## 4. What works (verified)

**Teaching flow**

- All 19 story cases follow Hook › Model › Try › Prove › Name › Carry (CC-04).
- Tap-to-pick and tap-to-place work (PC-03).
- Each trap routes to the case's own feedback line. Wrong items are marked, and earlier answers are kept on retry (TA-03).
- Watson's "How do you know?" check fires when the proof is incomplete, and a wrong accusation costs a star (TA-04, TA-08).
- The Name beat awards a card, the case ends with a carry prompt, and a break is suggested at the end (TA-06, TA-07, EN-14).
- CB1-08 includes a "can't tell yet" accusation (from case data).
- Watson co-play is on by default, as the PRD recommends.

**Records and saving**

- Proof status is recorded as proved, right-but-unproved or wrong (TA-05).
- Every logged result carries the fields the PRD lists: case and version, setting, step, objectives, traps, status, proof status, hints, attempts, confidence, duration and timestamp (EN-06).
- A reload resumes at the same step with the Clue Board intact (EN-04).
- Save export and import exist (EN-17), as does the author debug overlay (EN-19).

**Technical**

- All 12 components ship as separate code chunks.
- Each case file is hash-checked against its pack manifest before it loads (NF-09).
- The PIN is stored as a salted SHA-256 hash, and Cancel doesn't unlock (PV-01).
- The service worker caches every pack, the registry and all components in advance (NF-04; offline play not tested).
- JS and CSS total about 194 KB gzipped across all chunks, with the main bundle at 150 KB (NF-03 limit: 300 KB).
- The app asks the browser for persistent storage (NF-05, partly).

---

## 5. Suggestions, in priority order

1. **One source of truth for units** (C1, C2, D1).
   - Decide whether the registry or the curriculum wins, and regenerate the other.
   - Add a CI check that curriculum, unit guides and registry agree on IDs, names and opening ranks.
2. **Close the mastery loop before signing off M3** (L1, D5).
   - Add a `side` pack kind with templates (CC-16, AU-06).
   - Give every unit at least two settings, which means bringing back the hawker centre.
   - Make each parent recommendation launch a side case (TA-10).
   - If that is too much for M3, change the rule in the PRD instead (for example, count a later hint-free replay after 7 days). Either way, re-baseline the 18-of-21 target.
3. **Stop answer leaks in the engine** (T1, T2).
   - Show only revealed attributes on accuse and eliminate cards.
   - Write prompts as goals, not rules.
   - Extend the compiler so a Choose or Link answer's supporting clue must actually support it.
   - Lint feedback lines that name UI controls.
4. **Rebuild the before/after check as a real test** (L2, D4).
   - Use two or three discriminating items per pillar, Deduction included, with no strategy in the wording.
   - Lock Form B until the Rank 1 story is done, and allow one attempt per form.
   - Give the check its own screens, with no stars or beat stepper.
   - Add a check after CB1, or Rank 2 control items.
   - Show a per-pillar before/after table in the parent view.
5. **Separate kid, parent and author modes** (U3, T6).
   - Put Parent peek, save import/export and backup behind the PIN.
   - Keep the debug overlay out of production builds.
   - Show co-play prompts only after a "Playing with a grown-up?" choice, and let only the parent rate.
6. **Rewrite kid-facing text in plain language** (U1, U2, T6).
   - Remove internal IDs, and use picture-first suspect cards.
   - Give the child a three-sentence Autopsy ("You used… You skipped… Next time…") and move the full replay to the parent view.
   - Don't pre-select a confidence answer.
7. **Content pass** (T3, T4, D3).
   - "Saw and Heard are reports you can check; Thinks are guesses."
   - Use words and counts, not percentages, at Rank 1.
   - "A cause needs a way to make it happen."
   - Add demos to the four cases that lack one.
   - Either trim the multi-unit cases or write a finale exception into the PRD.
8. **Progression and polish** (U4, U5, T5).
   - Add casebook locks and number cases 1–19 across casebooks.
   - Give each setting its own art.
   - Set minute labels from median logged play times.
   - Make the U5 fixes.
9. **Docs** (D1–D6).
   - Fix the stale lines and record the decisions taken.
   - Add the finale exception.
   - Write down the measurement design and the replay rule.

---

## 6. Not verified

- **Parent dashboard:** I saw only its Mastery tab; the rest is behind the PIN. Not seen: calibration, CSV export, history, carry prompts and playtest notes.
- **Devices and offline:** offline play, iPad Safari, the add-to-home-screen prompt and persistent storage on iPad.
- **Audio:** read-aloud playback and voice quality.
- **Error handling:** what happens when a case changes version (EN-05), and recovery from a failing step (EN-20).
- **Layout:** phones in portrait.
- **Content:** CB3 cases and both finales end to end (inspected as data only). The Autopsy's "ignored" and "overweighted" labels never came up in my run.

## 7. Test data left in Chris's profile

- **What's saved:** my runs are in the `chris` profile.
  - 17 events: CB1-01 ×6, CB2-01 ×4, CB2-02 ×2, CHECK-R1-PRE ×5.
  - Cards F1, E1 and E2.
  - Saved progress for four cases.
  - Two carry prompts.
- **What it affects:**
  - The Baseline Check (Form A) now shows as completed.
  - CB1-01 v1.0.0 can no longer count as a clean solve, because I used a hint.
- **Before and after:** the profile had no events before this review. I switched text size to L during testing and set it back to S.

---

## Sources

1. *Detective Conan — PRD: Case Scripts and H5 Engine*. https://claude.ai/artifact/LYhoN8gvS4tzESeDazVqVj
2. *Detective Conan — Logic & Reasoning Curriculum*. https://claude.ai/artifact/HCQyXSKxQ5QT4ewDF22oux
