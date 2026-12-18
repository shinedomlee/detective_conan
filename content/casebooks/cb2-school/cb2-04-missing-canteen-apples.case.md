---
id: CB2-04
version: "1.0.0"
title: The Missing Canteen Apples
casebook: CB2
order: 4
rank: R1
setting: school
units: [I2, C1]
assesses: [I2.R1.a, C1.R1.a]
minutes: 9
cast: [watson, hasty, sam, ali, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why two apples on top cannot speak for the whole canteen."

world:
  people:
    ali: { team: soccer, crate: green }
    mei: { team: chess, crate: blue }
    sam: { team: band, crate: yellow }
  shown: [people.team]
  unknown:
    helper: { one_of: people }
  truth:
    helper: ali

clues:
  K0:
    text: "Hasty checked only two apples in the top basket."
    source: saw
    by: hasty
  K1:
    text: "Canteen ledger: Green crates only held apples delivered to the Soccer field."
    source: document
    by: sam
    logic: "helper.crate = 'green'"
  K2:
    text: "Crate check-out: Ali signed Green, Mei signed Blue, Sam signed Yellow."
    source: document
    reveals: [people.crate]
---

## Snack Time Puzzle {beat: hook}
@scene canteen
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter SAM right pose:confused
@enter WATSON centre pose:thinking
HASTY: I tasted two apples by the door, so EVERY school crate is gone!
WATSON: Two apples by the door is a tiny sample. Let's check full records!

## Watson shows how {beat: model}
@pose WATSON pointing
@clue K0
@clue K1
@demo sample-check item 2
WATSON: Check whether a sample covers the whole room and whether a witness saw clearly.

## Check samples and witnesses {beat: try}
::: interact choose sample-check
pattern: I2-P1
assesses: [I2.R1.a]
prompt: "Pick the fair conclusion about the school's apples, and attach the wider clue."
options:
  - { id: opt_green, text: "Only the Green soccer crate went out to the field." }
  - { id: opt_all, text: "Every crate in Maple School must be empty." }
answer: opt_green
validSupportClues: [K1]
traps: { opt_all: I2-T1 }
wrongClueTrap: I2-T2
hints:
  - "Did Hasty check the whole pantry or just two apples?"
  - "Attach Clue K1 from the full canteen ledger."
:::
@on trap I2-T1
WATSON: Wait — two apples by the door is too small a sample for the whole school!
@on trap I2-T2
WATSON: Clue K0 only covers two apples. Pick the full canteen ledger!
@on correct
WATSON: Always check the full group before generalizing!
@end

::: interact choose witness-check
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Which report is trustworthy, and which clue verifies it?"
options:
  - { id: w_ledger, text: "Sam's signed canteen ledger checked all crates clearly." }
  - { id: w_rumor, text: "Leo's friend said everyone knows all snacks vanished." }
answer: w_ledger
validSupportClues: [K1]
traps: { w_rumor: C1-T1 }
wrongClueTrap: C1-T2
hints:
  - "Did 'everyone knows' give an independent eyewitness observation?"
  - "Back Sam's signed ledger with Clue K1."
:::
@on trap C1-T1
WATSON: Hearsay ("everyone knows") is blocked second-hand rumor!
@on trap C1-T2
WATSON: Match Sam's report with Clue K1, not Hasty's two-apple guess.
@on correct
@clue K2
WATSON: Verified by an independent source! Clue K2 lists crate sign-outs.
@end

## Who took the Green crate? {beat: prove}
::: accuse helper
question: "Who signed out the Green soccer crate?"
confidence: true
:::
@on wrong
WATSON: Match Clue K1 and Clue K2 on your Clue Board.
@on correct
@enter ALI right pose:relieved
ALI: Coach asked me to carry apples to soccer practice!
@end

## Casebook {beat: name}
@give casebook
@card I2
@card C1

## Try it at home {beat: carry}
@carry "When someone says 'everyone says so', ask who actually saw it first-hand."
