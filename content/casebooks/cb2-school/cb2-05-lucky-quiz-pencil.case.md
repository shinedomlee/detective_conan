---
id: CB2-05
version: "1.0.0"
title: The Lucky Quiz Pencil
casebook: CB2
order: 5
rank: R1
setting: school
units: [I3, I4]
assesses: [I3.R1.a, I4.R1.a]
minutes: 10
cast: [watson, hasty, prof_lim, ali, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why a rare Gold Owl stamp outweighs a common blue pen."

world:
  people:
    ali: { ink: blue, stamp: gold_owl }
    mei: { ink: blue, stamp: plain_dot }
  shown: [people.ink]
  unknown:
    writer: { one_of: people }
  truth:
    writer: ali

clues:
  K1:
    text: "The mystery thank-you card shows a rare Gold Owl corner stamp."
    source: saw
    by: prof_lim
    logic: "writer.stamp = 'gold_owl'"
  K2:
    text: "Stamp desk list: Ali owns the Gold Owl stamp; Mei owns Plain Dot."
    source: document
    reveals: [people.stamp]
---

## Green Pencil Debate {beat: hook}
@scene classroom
@give clueBoard
@give notebook
@enter PROF_LIM right pose:thinking
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
HASTY: My green pencil always picks winners! And look — blue ink proves it!
WATSON: Let's measure how likely outcomes are, and weigh common vs. rare clues.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo likelihood-meter item 1
@demo weight-meter item 1
WATSON: Likely (9 out of 10) still leaves room for doubt! Keep rare clues separate from common ones.

## Measure odds and clue weight {beat: try}
::: interact meter likelihood-meter
pattern: I3-P1
assesses: [I3.R1.a]
prompt: "Place each classroom event onto the likelihood meter."
stops:
  - { id: impossible, label: Impossible, value: 0 }
  - { id: possible, label: Possible, value: 40 }
  - { id: likely, label: Likely, value: 80 }
  - { id: certain, label: Certain, value: 100 }
items:
  - text: "Demo: picking a blue card from 2 blue and 2 yellow cards."
    answer: possible
  - text: "Picking a green pencil from a box with 9 green and 1 red."
    answer: likely
    acceptedStops: [possible]
    traps: { impossible: I3-T2, certain: I3-T1 }
  - text: "Drawing a yellow pen from a box with only black pens."
    answer: impossible
    traps: { possible: I3-T2, likely: I3-T1, certain: I3-T1 }
hints:
  - "If 1 red pencil is still inside, is green Certain?"
  - "Zero yellow pens inside means Impossible."
:::
@on trap I3-T1
WATSON: Wait — one red pencil is still in the box, so green cannot be Certain!
@on trap I3-T2
WATSON: There are zero yellow pens in that box, so it is Impossible!
@on correct
WATSON: Spot on! Rare exceptions stop 'Likely' from being Certain.
@end

::: interact meter weight-meter
pattern: I4-P1
assesses: [I4.R1.a]
prompt: "Rate how strongly each clue narrows down the thank-you note writer."
stops:
  - { id: weak, label: Weak, value: 20 }
  - { id: medium, label: Medium, value: 60 }
  - { id: strong, label: Strong, value: 100 }
items:
  - text: "Demo: writer breathes air in Room 3B."
    answer: weak
  - text: "Note uses blue pen ink (shared by all students)."
    answer: weak
    traps: { medium: I4-T1, strong: I4-T1 }
  - text: "Note carries a unique Gold Owl stamp."
    answer: strong
    traps: { weak: I4-T2, medium: I4-T2 }
hints:
  - "Both Ali and Mei use blue ink — can blue ink split them?"
  - "Only one student owns the Gold Owl stamp."
:::
@on trap I4-T1
WATSON: Everyone uses blue ink! Common traits carry weak proof weight.
@on trap I4-T2
WATSON: Only one student owns the Gold Owl stamp — that clue is Strong!
@on correct
@clue K1
@clue K2
WATSON: Rare clues cut down suspects cleanly! Clue K1 and K2 just unlocked.
@end

## Who wrote the kind note? {beat: prove}
::: accuse writer
question: "Who stamped the Gold Owl thank-you card?"
confidence: true
:::
@on wrong
WATSON: Check which clue is rare (Gold Owl stamp in K1) and match K2!
@on correct
@enter ALI left pose:relieved
ALI: I left the card for Prof. Lim after our science fair!
@end

## Casebook {beat: name}
@give casebook
@card I3
@card I4

## Try it at home {beat: carry}
@carry "Before blaming a common clue like white shoes, ask how many people own them."
