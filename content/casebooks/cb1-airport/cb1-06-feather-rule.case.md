---
id: CB1-06
version: "1.0.0"
title: The Feather Rule
casebook: CB1
order: 6
rank: R1
setting: airport
units: [D4]
assesses: [D4.R1.a]
minutes: 10
cast: [watson, hasty, tomas, ali, mei, raj]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which move safely follows from the feather rule without reversing it."

world:
  people:
    ali: { belt: green, bird: no }
    mei: { belt: blue,  bird: yes }
    raj: { belt: green, bird: no }
  shown: [people.belt]
  unknown:
    keeper: { one_of: people }
  truth:
    keeper: mei

clues:
  K1:
    text: "Rule: If the parrot sat on a tray, green feathers fall on that tray."
    source: saw
    by: tomas
    logic: "keeper.bird = 'yes'"
  K2:
    text: "No green feathers sat on Ali's tray, and Raj's tray stayed bare too."
    source: document
    reveals: [people.bird]
---

## Mascot Perch {beat: hook}
@scene crew-lounge
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter TOMAS right pose:thinking
TOMAS: Rule: if our mascot parrot sits on a tray, green feathers fall there!
HASTY: Look! Green confetti is on Ali's desk! So the parrot visited Ali!
@enter ALI centre pose:confused
ALI: Those are green paper stars from art club, not feathers!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Hasty ran "if P then Q" backwards! Let's sort the safe moves from traps.

## Two safe moves {beat: model}
@pose WATSON pointing
@demo feather-rule item 1
WATSON: Notice P proves Q, and not-Q rules out P. Running Q backwards to P is a trap!

## Spot the safe move {beat: try}
@clue K1
::: interact classify feather-rule
pattern: D4-P1
assesses: [D4.R1.a]
items:
  - text: "Parrot sat on the blue tray -> green feathers are there."
    answer: safe
  - text: "No green feathers on Ali's tray -> parrot did NOT sit there."
    answer: safe
    traps: { trap: D4-T2 }
  - text: "Green fluff spotted -> parrot MUST have sat there."
    answer: trap
    traps: { safe: D4-T1 }
  - text: "Parrot skipped Gate 5 -> zero green bits can exist there."
    answer: trap
    traps: { safe: D4-T2 }
hints:
  - "With 'If P then Q': P -> Q and not-Q -> not-P are both safe."
  - "Never run Q -> P backwards, and never assume not-P stops Q."
:::
@on trap D4-T1
WATSON: Green fluff could come from green paper stars — never run Q -> P backwards!
@on trap D4-T2
WATSON: Remember our two safe moves: P proves Q, and not-Q rules out P!
@on correct
WATSON: Spot on! Now use the safe not-Q rule to eliminate!
@end

## Rule out safely {beat: prove}
@clue K2
@enter MEI right pose:neutral
@enter RAJ right pose:confused
::: interact eliminate nonkeepers
assesses: [D4.R1.a]
cards: people
prompt: "No feathers on Ali or Raj rules out the parrot sitting there. Cross them out!"
expectedSurvivors: [mei]
hints:
  - "Remember Clue K2: no feathers sat on Ali's or Raj's tray."
  - "Cross out Ali and Raj because their trays stayed bare."
:::
@on wrong
WATSON: No feathers means the parrot did not visit — cross out Ali and Raj!
@on correct
WATSON: Only Mei remains! Show your clues on the accusation board.
@end
::: accuse keeper
question: "Who is looking after the mascot parrot?"
confidence: true
:::
@on wrong
WATSON: Check both clues on the Clue Board!
@on correct
@pose MEI happy
MEI: Peek-a-boo! Little Skybird is safe right here in my pet carrier!
@end

## Casebook {beat: name}
@give casebook
@card D4

## Try it at home {beat: carry}
@carry "When someone says 'If it rained, grass is wet', ask: could sprinklers do it too?"
