---
id: CHECK-R1-PRE
version: "1.1.0"
title: Baseline Check (Form A)
casebook: CHECK-R1
order: 1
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
::: interact classify chk-pre-f1-a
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

## Task 2 — Saw, Heard, or Guessed B {beat: try}
::: interact classify chk-pre-f1-b
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "White chalk dust coats the window ledge."
    answer: saw
  - text: "Nurse Kim said two cups stayed empty."
    answer: heard
  - text: "A stray gust surely tipped the flowerpot."
    answer: thinks
:::

## Task 3 — Rule Check A {beat: try}
::: interact choose chk-pre-e1-a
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
wrongClueTrap: E1-T2
:::

## Task 4 — Rule Check B {beat: try}
::: interact choose chk-pre-e1-b
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Pick the rule fitting every bell test, plus its matching clue."
evidence:
  - { id: ev1, text: "Hall log: Only round brass keys rang Chime A and Chime B." }
  - { id: ev2, text: "Three students wore green sweaters today." }
options:
  - { id: r_brass, text: "Round brass keys ring these hallway chimes." }
  - { id: r_green, text: "Green sweaters trigger the hallway chimes." }
answer: r_brass
validSupportClues: [ev1]
traps: { r_green: E1-T1 }
wrongClueTrap: E1-T2
:::

## Task 5 — Fair Trial A {beat: try}
::: interact probe chk-pre-i1-a
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Change ONLY Water Level while keeping Sunlight steady."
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
traps: { c_sun: I1-T2 }
:::

## Task 6 — Fair Trial B {beat: try}
::: interact probe chk-pre-i1-b
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Change ONLY Ramp Height while keeping Car Weight steady."
targetFactor: ramp
factors:
  - id: ramp
    label: Ramp Height
    options:
      - { id: low, label: Low }
      - { id: tall, label: Tall }
  - id: weight
    label: Car Weight
    options:
      - { id: light, label: Light }
      - { id: heavy, label: Heavy }
baseline: { ramp: low, weight: light }
baselineResult: "Rolled 2 meters"
outcomes:
  - when: { ramp: tall, weight: light }
    result: "Rolled 5 meters"
defaultResult: "Unclear (changed two factors)"
conclusions:
  - { id: c_ramp, text: "Raising the ramp made the car roll farther." }
  - { id: c_weight, text: "Car weight changed the roll distance." }
answer: c_ramp
requireFairTest: true
unfairTestTrap: I1-T1
traps: { c_weight: I1-T2 }
:::

## Task 7 — Witness Check A {beat: try}
::: interact choose chk-pre-c1-a
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Pick the stronger eyewitness report and its clue."
evidence:
  - { id: w1, text: "Nina stood in the lit doorway and saw the tray slip." }
  - { id: w2, text: "Ali heard a rumor from the hall." }
options:
  - { id: opt_nina, text: "Nina had a clear view and saw it directly." }
  - { id: opt_ali, text: "Ali's hallway rumor settles the question." }
answer: opt_nina
validSupportClues: [w1]
traps: { opt_ali: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 8 — Witness Check B {beat: try}
::: interact choose chk-pre-c1-b
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Pick the independent witness check and its clue."
evidence:
  - { id: w1, text: "Clock camera #2 filmed the pantry latch close at 11:05." }
  - { id: w2, text: "Three friends copied the same lunchtime guess." }
options:
  - { id: opt_cam, text: "Camera #2 gives an independent time record." }
  - { id: opt_echo, text: "Three echoed guesses prove it best." }
answer: opt_cam
validSupportClues: [w1]
traps: { opt_echo: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 9 — Chained Rule A (R2 Preview) {beat: try}
::: interact choose chk-pre-d7-a
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "Follow both rules forward and pick what follows plus the proving card."
evidence:
  - { id: d1, text: "Card A: Alarm ring -> Hall gate locks -> Need blue key." }
  - { id: d2, text: "Card B: Yesterday's gym door stayed wide open." }
options:
  - { id: r_fwd, text: "If the alarm rings, you need the blue key." }
  - { id: r_rev, text: "Having a blue key proves the alarm rang." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 10 — Chained Rule B (R2 Preview) {beat: try}
::: interact choose chk-pre-d7-b
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "Follow both school rules forward and attach the matching rule card."
evidence:
  - { id: d1, text: "Card A: Heavy rain -> Roof closes -> Lanterns switch on." }
  - { id: d2, text: "Card B: Tuesday snacks had orange napkins." }
options:
  - { id: r_fwd, text: "Heavy rain makes the roof close and lanterns switch on." }
  - { id: r_rev, text: "If lanterns stay off, maybe the chalk ran out." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 11 — Base-Rate Check A (R2 Preview) {beat: try}
::: interact meter chk-pre-i6-a
pattern: I6-P1
assesses: [I6.R2.a]
prompt: "Ninety lockers are blue and ten are red. Most blue scratches come from crowds."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 45 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "A random locker with a tiny scuff came from a blue crowd day."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "One stray blue thread proves a rare silver locker did it."
    answer: impossible
    traps: { possible: I6-T2, likely: I6-T1, certain: I6-T2 }
:::

## Task 12 — Base-Rate Check B (R2 Preview) {beat: try}
::: interact meter chk-pre-i6-b
pattern: I6-P1
assesses: [I6.R2.a]
prompt: "Out of 100 jackets, 95 are navy and 5 are teal."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 45 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "A lost navy thread belongs to one of the 95 navy jackets."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "Pulling zero teal coats lets you draw a teal thread inside."
    answer: impossible
    traps: { possible: I6-T2, likely: I6-T1, certain: I6-T2 }
:::
