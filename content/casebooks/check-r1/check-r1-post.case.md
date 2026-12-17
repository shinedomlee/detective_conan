---
id: CHECK-R1-POST
version: "1.0.0"
title: Follow-up Check (Form B)
casebook: CHECK-R1
order: 2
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
::: interact classify chk-post-f1
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "Fresh muddy footprints cross the front mat."
    answer: saw
  - text: "Chef Hana said the timer rang twice."
    answer: heard
  - text: "A hurried runner probably brushed the wall."
    answer: thinks
:::

## Task 2 — Pick the Matching Rule {beat: try}
::: interact choose chk-post-e1
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Pick the rule matching every badge scan, plus its backing evidence."
evidence:
  - { id: ev1, text: "Scan table: Cards with blue stripes opened Gate 3 every time." }
  - { id: ev2, text: "Sky outside looked sunny today." }
options:
  - { id: r_blue, text: "Blue-striped cards open Gate 3." }
  - { id: r_sun, text: "Sunny weather unlocks Gate 3." }
answer: r_blue
validSupportClues: [ev1]
traps: { r_sun: E1-T1 }
:::

## Task 3 — Fair Science Trial {beat: try}
::: interact probe chk-post-i1
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Change ONLY Wing Fold while holding Paper Weight steady."
targetFactor: wing
factors:
  - id: wing
    label: Wing Fold
    options:
      - { id: wide, label: Wide }
      - { id: narrow, label: Narrow }
  - id: paper
    label: Paper Weight
    options:
      - { id: thin, label: Thin }
      - { id: thick, label: Thick }
baseline: { wing: wide, paper: thin }
baselineResult: "Glided 3 meters"
outcomes:
  - when: { wing: narrow, paper: thin }
    result: "Glided 6 meters"
defaultResult: "Unclear (changed two factors)"
conclusions:
  - { id: c_wing, text: "Narrow folds made the plane glide farther." }
  - { id: c_paper, text: "Paper weight decided the flight." }
answer: c_wing
requireFairTest: true
unfairTestTrap: I1-T1
:::

## Task 4 — Likelihood Meter {beat: try}
::: interact meter chk-post-i3
pattern: I3-P1
assesses: [I3.R1.a]
prompt: "Rate how likely each marble draw is."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 50 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "Picking a star card from 9 stars and 1 circle."
    answer: likely
    acceptedStops: [possible]
    traps: { certain: I3-T1 }
  - text: "Picking a purple card from a deck with zero purple cards."
    answer: impossible
    traps: { possible: I3-T2 }
:::

## Task 5 — Reliable Witness {beat: try}
::: interact choose chk-post-c1
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Pick the reliable report and backing clue."
evidence:
  - { id: w1, text: "Sam checked the signed cabinet book under clear lamp light." }
  - { id: w2, text: "Everyone at lunch shouted a wild guess." }
options:
  - { id: opt_sam, text: "Sam checked the signed logbook directly." }
  - { id: opt_crowd, text: "The loud lunch crowd must be right." }
answer: opt_sam
validSupportClues: [w1]
traps: { opt_crowd: C1-T1 }
:::
