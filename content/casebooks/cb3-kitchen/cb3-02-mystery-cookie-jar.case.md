---
id: CB3-02
version: "1.0.0"
title: The Mystery Cookie Jar
casebook: CB3
order: 2
rank: R1
setting: kitchen
units: [C3, C5]
assesses: [C3.R1.a, C5.R1.a]
minutes: 10
cast: [watson, hasty, chef_hana, ali, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why blaming sand alone was a weak trick before checking cocoa crumbs."

world:
  people:
    ali: { hands: clean, shoe: sand }
    mei: { hands: cocoa, shoe: indoor }
  shown: [people.shoe]
  unknown:
    snacker: { one_of: people }
  truth:
    snacker: mei

clues:
  K1:
    text: "Dark cocoa crumbs sit only on Mei's kitchen mitt and hands."
    source: saw
    by: chef_hana
    logic: "snacker.hands = 'cocoa'"
  K2:
    text: "Hand check log: Ali has Clean hands; Mei has Cocoa crumbs."
    source: document
    reveals: [people.hands]
---

## Missing Ginger Snaps {beat: hook}
@scene dining-table
@give clueBoard
@give notebook
@enter CHEF_HANA right pose:surprised
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
HASTY: Everyone says Ali loves cookies, so Ali definitely took them! Case closed!
WATSON: "Everyone says" is a weak trick. Let's sort strong clues from noise!

## Watson shows how {beat: model}
@pose WATSON pointing
@demo argument-sort item 1
@demo certainty-meter item 1
WATSON: Keep verifiable evidence as Strong clues. Save 'Certain' for zero remaining doubt.

## Sort tricks and rate certainty {beat: try}
::: interact classify argument-sort
pattern: C3-P1
assesses: [C3.R1.a]
items:
  - text: "Checkable crumbs matched the cocoa tray."
    answer: strong
  - text: "Everyone knows boys always eat snacks fast."
    answer: weak
    traps: { strong: C3-T1 }
  - text: "Kitchen tally shows four cookies left the cooling rack."
    answer: strong
    traps: { weak: C3-T2 }
  - text: "Ali once dropped toast, so don't trust him!"
    answer: weak
    traps: { strong: C3-T1 }
hints:
  - "Name-calling or 'everyone knows' lacks any measurable fact."
  - "A kitchen tally count IS checkable evidence."
:::
@on trap C3-T1
WATSON: Careless teasing or 'everyone knows' sounds loud, yet proves zero facts!
@on trap C3-T2
WATSON: Wait — a real tally count from the rack is solid verifiable evidence!
@on correct
WATSON: Weak tricks cleared away! Now calibrate certainty as clues arrive.
@end

::: interact meter certainty-meter
pattern: C5-P1
assesses: [C5.R1.a]
prompt: "Match how sure you should be at each moment."
stops:
  - { id: guess, label: Guess, value: 15 }
  - { id: think, label: Think, value: 60 }
  - { id: sure, label: Sure, value: 100 }
items:
  - text: "Demo: only two clues exist and three suspects remain."
    answer: guess
  - text: "Two suspects still match the empty cookie lid."
    answer: think
    acceptedStops: [guess]
    traps: { sure: C5-T1 }
  - text: "Only one kitchen mitt fits the unique cocoa crumb test."
    answer: sure
    traps: { guess: C5-T2, think: C5-T2 }
hints:
  - "If two suspects still fit, can you claim Certain?"
  - "When zero rivals remain, you earn Sure!"
:::
@on trap C5-T1
WATSON: Hold on — while two suspects fit, stay at Think or Guess!
@on trap C5-T2
WATSON: Wait — zero rivals remain once unique cocoa crumbs match one mitt!
@on correct
@clue K1
@clue K2
WATSON: Well calibrated! The apron and crumb clues point straight to the snacker.
@end

## Who tasted the cocoa cookies? {beat: prove}
::: accuse snacker
question: "Who left cocoa crumbs from the cookie jar?"
confidence: true
:::
@on wrong
WATSON: Compare the apron and crumb clues on your Clue Board.
@on correct
@enter MEI right pose:happy
MEI: Guessed right — Chef Hana asked me to wrap four for Grandpa!
@end

## Casebook {beat: name}
@give casebook
@card C3
@card C5

## Try it at home {beat: carry}
@carry "When an ad or friend says 'everyone agrees', ask: what checkable fact backs it?"
