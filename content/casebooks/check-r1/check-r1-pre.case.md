---
id: CHECK-R1-PRE
version: "1.2.0"
title: Baseline Check (Form A)
casebook: CHECK-R1
order: 1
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
::: interact classify chk-pre-f1-a
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "The notebook sits beside the chalk tray."
    answer: saw
  - text: "Coach told us the gym lights flickered."
    answer: heard
  - text: "Someone dropped that cap during recess."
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
  - text: "A gust tipped the flowerpot over."
    answer: thinks
:::

## Task 3 — Rule Check A {beat: try}
::: interact choose chk-pre-e1-a
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Which rule holds for every test locker, and which clue proves it?"
evidence:
  - { id: ev1, text: "Door sheet: Tokens failed on locker #1 unless silver-stamped; gold opened none." }
  - { id: ev2, text: "Morning bell rang five minutes early today." }
options:
  - { id: r_silver, text: "Every numbered test locker needs a silver-stamped token." }
  - { id: r_time, text: "Odd-numbered lockers unlock automatically at ten o'clock." }
answer: r_silver
validSupportClues: [ev1]
traps: { r_time: E1-T1 }
wrongClueTrap: E1-T2
:::

## Task 4 — Rule Check B {beat: try}
::: interact choose chk-pre-e1-b
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Which rule fits every hallway chime test, and which clue proves it?"
evidence:
  - { id: ev1, text: "Chimes A and B stayed silent until pressed with a brass turn-key." }
  - { id: ev2, text: "Three pupils wore green jumpers during art class." }
options:
  - { id: r_brass, text: "A brass turn-key is required to sound the hall chimes." }
  - { id: r_green, text: "Green coats trigger chimes whenever someone walks past." }
answer: r_brass
validSupportClues: [ev1]
traps: { r_green: E1-T1 }
wrongClueTrap: E1-T2
:::

## Task 5 — Fair Trial A {beat: try}
::: interact probe chk-pre-i1-a
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Run a test to find whether Water Level makes this seed sprout, then pick your conclusion."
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
defaultResult: "Mixed conditions — hard to tell what helped"
conclusions:
  - { id: c_water, text: "Damp soil helped the seed sprout." }
  - { id: c_sun, text: "Direct sunlight was what made it sprout." }
answer: c_water
requireFairTest: true
unfairTestTrap: I1-T1
traps: { c_sun: I1-T2 }
:::

## Task 6 — Fair Trial B {beat: try}
::: interact probe chk-pre-i1-b
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Test what happens when you adjust Ramp Height, then select the proven conclusion."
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
defaultResult: "Mixed test — hard to tell which change mattered"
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
prompt: "Which account is stronger evidence, and which card backs it?"
evidence:
  - { id: w1, text: "Nina stood by the open doorway and saw the tray slip at 10:15." }
  - { id: w2, text: "Ali heard from two classmates that the tray had fallen." }
options:
  - { id: opt_nina, text: "Nina had a direct view of the doorway at 10:15." }
  - { id: opt_ali, text: "Two classmates said the same thing, so Ali knows best." }
answer: opt_nina
validSupportClues: [w1]
traps: { opt_ali: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 8 — Witness Check B {beat: try}
::: interact choose chk-pre-c1-b
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Which pantry report is more trustworthy, and which card supports it?"
evidence:
  - { id: w1, text: "Clock camera #2 filmed the latch click shut at 11:05." }
  - { id: w2, text: "Three friends agreed on one guess during lunch." }
options:
  - { id: opt_cam, text: "Camera #2 recorded the exact time independently." }
  - { id: opt_echo, text: "Three people sharing one idea makes it dependable." }
answer: opt_cam
validSupportClues: [w1]
traps: { opt_echo: C1-T1 }
wrongClueTrap: C1-T2
:::

## Task 9 — Chained Rule A (R2 Preview) {beat: try}
::: interact choose chk-pre-d7-a
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "What follows from the gate notice, and which card proves it?"
evidence:
  - { id: d1, text: "Notice: Alarm ring -> Hall gate locks -> Need blue key." }
  - { id: d2, text: "Log: Yesterday the gym exit stayed unlocked." }
options:
  - { id: r_fwd, text: "If the alarm rings, you need the blue key." }
  - { id: r_rev, text: "Carrying a blue key proves the alarm rang." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 10 — Chained Rule B (R2 Preview) {beat: try}
::: interact choose chk-pre-d7-b
pattern: D7-P1
assesses: [D7.R2.a]
prompt: "What does the courtyard notice guarantee, and which card backs it?"
evidence:
  - { id: d1, text: "Notice: Heavy rain -> Roof closes -> Lanterns switch on." }
  - { id: d2, text: "Supply note: Art class packed orange paper." }
options:
  - { id: r_fwd, text: "Heavy rain leads to lanterns switching on inside." }
  - { id: r_rev, text: "When lanterns glow inside, heavy rain is falling." }
answer: r_fwd
validSupportClues: [d1]
traps: { r_rev: D7-T1 }
wrongClueTrap: D7-T2
:::

## Task 11 — Base-Rate Check A (R2 Preview) {beat: try}
::: interact meter chk-pre-i6-a
pattern: I6-P1
assesses: [I6.R2.a]
prompt: "Ninety lockers are blue and ten are red. Most blue scuffs come from crowd hours."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 45 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "A random locker with a blue scuff was brushed during crowd hours."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "A red locker shows one blue scuff from a carrying backpack."
    answer: possible
    traps: { impossible: I6-T2, likely: I6-T1, certain: I6-T1 }
:::

## Task 12 — Base-Rate Check B (R2 Preview) {beat: try}
::: interact meter chk-pre-i6-b
pattern: I6-P1
assesses: [I6.R2.a]
prompt: "Out of 100 coat hooks, 95 hold navy coats and 5 hold teal coats."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 45 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "A lost navy thread came from one of the 95 navy coats."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I6-T1, certain: I6-T2 }
  - text: "An empty locker holding zero teal coats dropped a teal button."
    answer: impossible
    traps: { possible: I6-T2, likely: I6-T1, certain: I6-T2 }
:::

## Task 13 — If-Then Rule A (Deduction) {beat: try}
WATSON: Greenhouse rule: If the door stays unlatched, warm air escapes. Safe move or backwards trap?
::: interact classify chk-pre-d4-a
pattern: D4-P1
assesses: [D4.R1.a]
items:
  - text: "Warm air never escaped, so the door stayed latched."
    answer: safe
  - text: "Warm air escaped, so someone must have unlatched the door."
    answer: trap
:::

## Task 14 — If-Then Rule B (Deduction) {beat: try}
WATSON: Lab rule: If you enter after six, you sign the log. Safe move or backwards trap?
::: interact classify chk-pre-d4-b
pattern: D4-P1
assesses: [D4.R1.a]
items:
  - text: "Sam signed the log, so Sam must have entered after six."
    answer: trap
  - text: "Mei never signed the log, so Mei did not enter after six."
    answer: safe
:::
