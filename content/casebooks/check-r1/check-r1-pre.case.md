---
id: CHECK-R1-PRE
version: "1.0.0"
title: Baseline Check (Form A)
casebook: CHECK-R1
order: 1
rank: R1
setting: school
kind: check
units: [F1, E1, I1, I3, C1]
assesses: [F1.R1.a, E1.R1.a, I1.R1.a, I3.R1.a, C1.R1.a]
minutes: 6
cast: [watson]
---

## Task 1 — Saw, Heard, or Guessed {beat: try}
@scene classroom
::: interact classify chk-pre-f1
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "The notebook sits beside the chalk tray."
    answer: saw
  - text: "Coach told us the gym lights flickered."
    answer: heard
  - text: "Someone probably dropped that cap during recess."
    answer: thinks
:::

## Task 2 — Pick the Matching Rule {beat: try}
::: interact choose chk-pre-e1
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Pick the rule proven by every locker check, plus its backing evidence."
evidence:
  - { id: ev1, text: "Check log: Lockers #1, #2, #3 opened only with silver tokens." }
  - { id: ev2, text: "Recess ended at ten o'clock today." }
options:
  - { id: r_silver, text: "Silver tokens open these numbered lockers." }
  - { id: r_time, text: "Recess bells unlock locker doors." }
answer: r_silver
validSupportClues: [ev1]
traps: { r_time: E1-T1 }
:::

## Task 3 — Fair Science Trial {beat: try}
::: interact probe chk-pre-i1
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Change ONLY Soil Moisture while keeping Sunlight steady."
targetFactor: water
factors:
  - id: water
    label: Water Level
    options:
      - { id: low, label: Dry }
      - { id: high, label: Damp }
  - id: sun
    label: Sunlight
    options:
      - { id: shade, label: Shade }
      - { id: sunny, label: Sunny }
baseline: { water: low, sun: shade }
baselineResult: "Seed stayed closed"
outcomes:
  - when: { water: high, sun: shade }
    result: "Seed sprouted"
defaultResult: "Unclear (changed two factors)"
conclusions:
  - { id: c_water, text: "Adding water helped the seed sprout." }
  - { id: c_sun, text: "Sunlight made the sprout grow." }
answer: c_water
requireFairTest: true
unfairTestTrap: I1-T1
:::

## Task 4 — Likelihood Meter {beat: try}
::: interact meter chk-pre-i3
pattern: I3-P1
assesses: [I3.R1.a]
prompt: "Rate how likely each jar pull is."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 50 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "Pulling a green bead from 9 green and 1 white."
    answer: likely
    acceptedStops: [possible]
    traps: { certain: I3-T1 }
  - text: "Pulling a red bead from a jar with zero red beads."
    answer: impossible
    traps: { possible: I3-T2 }
:::

## Task 5 — Reliable Witness {beat: try}
::: interact choose chk-pre-c1
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Pick the stronger eyewitness report and its clue."
evidence:
  - { id: w1, text: "Nina stood in the lit doorway and saw the tray slip." }
  - { id: w2, text: "Ali heard a rumor from the hall." }
options:
  - { id: opt_nina, text: "Nina had a clear view and saw it happen directly." }
  - { id: opt_ali, text: "Ali's hallway rumor settles the question." }
answer: opt_nina
validSupportClues: [w1]
traps: { opt_ali: C1-T1 }
:::
