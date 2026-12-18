---
id: CHECK-R1-POST
version: "1.2.0"
title: Follow-up Check (Form B)
casebook: CHECK-R1
order: 2
rank: R1
setting: school
kind: check
units: [F1, D4, E1, I1, C1, D7, I6]
assesses: [F1.R1.a, D4.R1.a, E1.R1.a, I1.R1.a, C1.R1.a, D7.R2.a, I6.R2.a]
minutes: 12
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
  - text: "A hurried runner brushed the plaster wall."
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
  - text: "The cat pushed the lid off sideways."
    answer: thinks
:::

## Task 3 — Rule Check A {beat: try}
::: interact choose chk-post-e1-a
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Which rule holds for every Gate 3 card scan, and which card backs it?"
evidence:
  - { id: ev1, text: "Gate 3 rejected striped cards without blue ink; plain cards failed too." }
  - { id: ev2, text: "Sky outside looked bright blue all noon." }
options:
  - { id: r_blue, text: "Gate 3 opens only when scanned with a blue-striped badge." }
  - { id: r_sun, text: "Bright blue noon skies unlock Gate 3 automatically." }
answer: r_blue
validSupportClues: [ev1]
traps: { r_sun: E1-T1 }
wrongClueTrap: E1-T2
:::

## Task 4 — Rule Check B {beat: try}
::: interact choose chk-post-e1-b
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Which oven rule fits every toaster run, plus its supporting evidence?"
evidence:
  - { id: ev1, text: "Trays #1 and #2 stayed cool at two minutes; #4 browned evenly every run." }
  - { id: ev2, text: "The apron on the corner peg was yellow." }
options:
  - { id: r_tray, text: "Among those numbered trays, #4 is the fast-toasting tray." }
  - { id: r_apron, text: "Wearing a yellow apron speeds up the wall toaster." }
answer: r_tray
validSupportClues: [ev1]
traps: { r_apron: E1-T1 }
wrongClueTrap: E1-T2
:::

## Task 5 — Fair Trial A {beat: try}
::: interact probe chk-post-i1-a
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Run a glider trial to test whether Wing Fold increases distance, then pick your finding."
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
defaultResult: "Mixed settings — hard to separate which change helped"
conclusions:
  - { id: c_wing, text: "Narrow folds made the plane glide farther." }
  - { id: c_paper, text: "Paper weight decided the distance." }
answer: c_wing
requireFairTest: true
unfairTestTrap: I1-T1
traps: { c_paper: I1-T2 }
:::

## Task 6 — Fair Trial B {beat: try}
::: interact probe chk-post-i1-b
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Run a drink test to find whether Stir Speed speeds dissolving, then choose your conclusion."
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
defaultResult: "Mixed settings — hard to isolate the real cause"
conclusions:
  - { id: c_stir, text: "Fast stirring dissolved the sugar much quicker." }
  - { id: c_spoon, text: "Spoon size caused the faster dissolve." }
answer: c_stir
requireFairTest: true
unfairTestTrap: I1-T1
traps: { c_spoon: I1-T2 }
:::

## Task 7 — Witness Check A {beat: try}
::: interact choose chk-post-c1-a
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Which kitchen report is stronger evidence, and which card backs it?"
evidence:
  - { id: w1, text: "Sam checked the signed pantry book under bright overhead lights." }
  - { id: w2, text: "Three older pupils repeated the same hallway rumor at lunch." }
options:
  - { id: opt_sam, text: "Sam checked the signed record directly in bright light." }
  - { id: opt_crowd, text: "Three lunch pupils agreed, so the rumor settles it." }
answer: opt_sam
validSupportClues: [w1]
traps: { opt_crowd: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 8 — Witness Check B {beat: try}
::: interact choose chk-post-c1-b
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Which porch observation should we trust more, and why?"
evidence:
  - { id: w1, text: "Mei stood two steps from the mailbox and read the label clearly." }
  - { id: w2, text: "Bumble peered through fog from across the street." }
options:
  - { id: opt_mei, text: "Mei had a close, clear view of the mailbox label." }
  - { id: opt_bumble, text: "Bumble watches this street often, so Bumble's peek counts." }
answer: opt_mei
validSupportClues: [w1]
traps: { opt_bumble: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 9 — Chained Rule A (R2 Preview) {beat: try}
::: interact choose chk-post-d7-a
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "What follows from both library rules together, and which card proves it?"
evidence:
  - { id: d1, text: "Notice: Rare book -> Glass case -> Librarian code." }
  - { id: d2, text: "Note: Paper bookmarks come in green or blue." }
options:
  - { id: r_fwd, text: "If it is a rare book, you need the librarian code." }
  - { id: r_rev, text: "Using the librarian code proves any booklet is rare." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 10 — Chained Rule B (R2 Preview) {beat: try}
::: interact choose chk-post-d7-b
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "Follow both harbor notices forward and attach the proving card."
evidence:
  - { id: d1, text: "Notice: High tide -> Pier A closes -> Ferry moves to Pier B." }
  - { id: d2, text: "Note: Ticket stubs are printed on thick paper." }
options:
  - { id: r_fwd, text: "High tide moves the ferry over to Pier B." }
  - { id: r_rev, text: "Docking at Pier B proves the tide is currently low." }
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
  - text: "A plain green plastic latch came from one of the 92 green boxes."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "A bin holding zero tin boxes dropped a rusty tin corner."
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
  - text: "An art table holding only one purple pencil still dropped a purple smudge."
    answer: possible
    traps: { impossible: I6-T2, likely: I6-T1, certain: I6-T1 }
:::

## Task 13 — If-Then Rule A (Deduction) {beat: try}
WATSON: Art-room rule: If paint spills by a bench, red towels soak it up. Safe move or trap?
::: interact classify chk-post-d4-a
pattern: D4-P1
assesses: [D4.R1.a]
items:
  - text: "Every red towel stayed dry, so no paint spilled by the bench."
    answer: safe
  - text: "A red towel is damp, so paint must have spilled by the bench."
    answer: trap
:::

## Task 14 — If-Then Rule B (Deduction) {beat: try}
WATSON: Library rule: If a cart enters Storage B, the bell dings twice. Safe move or trap?
::: interact classify chk-post-d4-b
pattern: D4-P1
assesses: [D4.R1.a]
items:
  - text: "The bell rang twice, so a cart must have entered Storage B."
    answer: trap
  - text: "The bell stayed silent, so no cart entered Storage B."
    answer: safe
:::
