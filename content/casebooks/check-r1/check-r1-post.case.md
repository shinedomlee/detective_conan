---
id: CHECK-R1-POST
version: "1.1.0"
title: Follow-up Check (Form B)
casebook: CHECK-R1
order: 2
rank: R1
setting: school
kind: check
units: [F1, E1, I1, C1, D7, I6]
assesses: [F1.R1.a, E1.R1.a, I1.R1.a, C1.R1.a, D7.R2.a, I6.R2.a]
minutes: 10
cast: [watson]
---

## Task 1 — Saw, Heard, or Guessed A {beat: try}
@scene classroom
::: interact classify chk-post-f1-a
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

## Task 2 — Saw, Heard, or Guessed B {beat: try}
::: interact classify chk-post-f1-b
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "Three glass jars stand open beside the sink."
    answer: saw
  - text: "Leo told Mei the back bell buzzed early."
    answer: heard
  - text: "The cat must have pushed the lid sideways."
    answer: thinks
:::

## Task 3 — Rule Check A {beat: try}
::: interact choose chk-post-e1-a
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
wrongClueTrap: E1-T2
:::

## Task 4 — Rule Check B {beat: try}
::: interact choose chk-post-e1-b
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Pick the rule proven by every oven test, plus its supporting clue."
evidence:
  - { id: ev1, text: "Bake sheet: Only trays stamped #4 toasted in two minutes." }
  - { id: ev2, text: "The apron on the peg was yellow." }
options:
  - { id: r_tray, text: "Only tray #4 toasts in two minutes." }
  - { id: r_apron, text: "Yellow aprons toast bread faster." }
answer: r_tray
validSupportClues: [ev1]
traps: { r_apron: E1-T1 }
wrongClueTrap: E1-T2
:::

## Task 5 — Fair Trial A {beat: try}
::: interact probe chk-post-i1-a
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
traps: { c_paper: I1-T2 }
:::

## Task 6 — Fair Trial B {beat: try}
::: interact probe chk-post-i1-b
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Change ONLY Stir Speed while keeping Spoon Size steady."
targetFactor: stir
factors:
  - id: stir
    label: Stir Speed
    options:
      - { id: slow, label: Slow }
      - { id: fast, label: Fast }
  - id: spoon
    label: Spoon Size
    options:
      - { id: small, label: Small }
      - { id: big, label: Big }
baseline: { stir: slow, spoon: small }
baselineResult: "Dissolved in 40s"
outcomes:
  - when: { stir: fast, spoon: small }
    result: "Dissolved in 12s"
defaultResult: "Unclear (changed two factors)"
conclusions:
  - { id: c_stir, text: "Fast stirring dissolved the sugar much quicker." }
  - { id: c_spoon, text: "Spoon size caused the speed-up." }
answer: c_stir
requireFairTest: true
unfairTestTrap: I1-T1
traps: { c_spoon: I1-T2 }
:::

## Task 7 — Witness Check A {beat: try}
::: interact choose chk-post-c1-a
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
wrongClueTrap: C1-T2
:::

## Task 8 — Witness Check B {beat: try}
::: interact choose chk-post-c1-b
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Pick the trustworthy porch witness and supporting clue."
evidence:
  - { id: w1, text: "Mei stood two steps from the mailbox and read the label clearly." }
  - { id: w2, text: "Bumble guessed from across the street behind a bus." }
options:
  - { id: opt_mei, text: "Mei had a close, unblocked view of the mailbox." }
  - { id: opt_bumble, text: "Bumble saw clearly behind the parked bus." }
answer: opt_mei
validSupportClues: [w1]
traps: { opt_bumble: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 9 — Chained Rule A (R2 Preview) {beat: try}
::: interact choose chk-post-d7-a
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "Follow both library rules forward and attach the matching rule card."
evidence:
  - { id: d1, text: "Card A: Rare book -> Glass case -> Librarian code." }
  - { id: d2, text: "Card B: Paper bookmarks come in green or blue." }
options:
  - { id: r_fwd, text: "If it is a rare book, you need the librarian code." }
  - { id: r_rev, text: "Using the librarian code makes any booklet rare." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 10 — Chained Rule B (R2 Preview) {beat: try}
::: interact choose chk-post-d7-b
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "Chain both ferry rules forward and pick the proving card."
evidence:
  - { id: d1, text: "Card A: High tide -> Pier A closes -> Ferry moves to Pier B." }
  - { id: d2, text: "Card B: Ticket stubs are printed on thick paper." }
options:
  - { id: r_fwd, text: "High tide moves the ferry over to Pier B." }
  - { id: r_rev, text: "Pier B means the tide must stay low." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 11 — Base-Rate Check A (R2 Preview) {beat: try}
::: interact meter chk-post-i6-a
pattern: I6-P1
assesses: [I6.R2.a]
prompt: "In 100 lunchboxes, 92 are green plastic and 8 are tin."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 45 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "A plain green plastic latch came from the 92 green boxes."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "A room holding zero tin boxes dropped a rusty tin corner."
    answer: impossible
    traps: { possible: I6-T2, likely: I6-T1, certain: I6-T2 }
:::

## Task 12 — Base-Rate Check B (R2 Preview) {beat: try}
::: interact meter chk-post-i6-b
pattern: I6-P1
assesses: [I6.R2.a]
prompt: "Ninety classroom pencils are yellow and ten are purple."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 45 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "An unmarked yellow shaving belongs to the huge yellow group."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "A jar containing only pink erasers yields a green eraser."
    answer: impossible
    traps: { possible: I6-T2, likely: I6-T1, certain: I6-T2 }
:::
