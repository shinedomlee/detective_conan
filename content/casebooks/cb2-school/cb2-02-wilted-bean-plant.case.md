---
id: CB2-02
version: "1.0.0"
title: The Wilted Bean Plant
casebook: CB2
order: 2
rank: R1
setting: school
units: [E3, I1]
assesses: [E3.R1.a, I1.R1.a]
minutes: 9
cast: [watson, hasty, prof_lim, ali, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why only one factor changed in the fair plant test."

world:
  people:
    ali: { pot: window, soil: damp }
    mei: { pot: shelf, soil: dry }
  shown: []
  unknown:
    plant: { one_of: people }
  truth:
    plant: mei

clues:
  K0:
    text: "Both pots received equal morning sunlight."
    source: saw
    by: prof_lim
  K1:
    text: "Warm heater blasts hit the Shelf pot and left its soil dry."
    source: saw
    by: watson
    logic: "plant.pot = 'shelf'"
  K2:
    text: "Plant tags: Ali's pot is Window, Mei's pot is Shelf."
    source: document
    reveals: [people.pot]
---

## Room 3B Check {beat: hook}
@scene classroom
@give clueBoard
@give notebook
@enter PROF_LIM right pose:surprised
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
PROF_LIM: One bean plant drooped flat overnight!
HASTY: Maybe someone whispered sad words to it!
WATSON: Let's compare rival stories and run a fair plant test.

## Watson shows how {beat: model}
@pose WATSON pointing
@clue K0
@clue K1
@demo wilt-theory item 2
WATSON: Compare each explanation against every clue before choosing one!

## Compare and test {beat: try}
::: interact choose wilt-theory
pattern: E3-P1
assesses: [E3.R1.a]
prompt: "Pick the hypothesis explaining every clue without leaving facts out."
options:
  - { id: h_heater, text: "The warm heater vent dried out the shelf pot." }
  - { id: h_sun, text: "Missing morning sunlight wilted the shelf pot." }
answer: h_heater
validSupportClues: [K1]
traps: { h_sun: E3-T1 }
wrongClueTrap: E3-T2
hints:
  - "Clue K0 says both pots got equal morning sunlight."
  - "Pick Clue K1 which mentions warm heater blasts."
:::
@on trap E3-T1
WATSON: Wait — Clue K0 proved both pots got equal sunlight!
@on trap E3-T2
WATSON: Attach Clue K1 because it explains why the shelf pot dried.
@on correct
WATSON: That story fits every single clue! Now test it fairly.
@end

::: interact probe vent-fair-test
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Test Heater Air on the sprout, then pick what the trial shows."
targetFactor: heater
factors:
  - id: heater
    label: Heater Air
    options:
      - { id: off, label: Vent Off }
      - { id: on, label: Vent On }
  - id: water
    label: Water Cup
    options:
      - { id: full, label: Full Cup }
      - { id: empty, label: Empty Cup }
baseline: { heater: off, water: full }
baselineResult: "Leaf crisp and upright"
outcomes:
  - when: { heater: on, water: full }
    result: "Leaves wilted fast"
defaultResult: "Mixed conditions — hard to tell which change caused it"
conclusions:
  - { id: c_heater, text: "Heater air alone made the sprout wilt." }
  - { id: c_water, text: "Only empty water cups caused wilting." }
answer: c_heater
requireFairTest: true
unfairTestTrap: I1-T1
traps: { c_water: I1-T2 }
hints:
  - "Keep Water Cup at Full Cup just like the baseline."
  - "Switch Heater Air to Vent On, run trial, then pick Heater Air."
:::
@on trap I1-T1
WATSON: Hold on! You changed both Heater Air and Water Cup together.
@on trap I1-T2
WATSON: Check your fair trial — Water Cup stayed Full the whole time!
@on correct
@clue K2
WATSON: Textbook single-variable test! Look at Clue K2 now.
@end

## Which pot wilted? {beat: prove}
::: accuse plant
question: "Whose pot stood under the warm shelf vent?"
confidence: true
:::
@on wrong
WATSON: Match the Shelf location in K1 with the tags in K2.
@on correct
@enter MEI right pose:happy
MEI: Let's move my pot off the heater shelf today!
@end

## Casebook {beat: name}
@give casebook
@card E3
@card I1

## Try it at home {beat: carry}
@carry "When testing a recipe change, switch one ingredient at a time."
