---
id: CB3-03
version: "1.0.0"
title: The Shiny Juice Box Ad
casebook: CB3
order: 3
rank: R1
setting: kitchen
units: [C4, C1]
assesses: [C4.R1.a, C1.R1.a]
minutes: 9
cast: [watson, hasty, chef_hana, raj, nina]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why inspecting ingredients could disprove the shiny wrapper claim."

world:
  people:
    raj: { bottle: sparkle, fruit: low }
    nina: { bottle: orchard, fruit: pure }
  shown: [people.bottle]
  unknown:
    choice: { one_of: people }
  truth:
    choice: nina

clues:
  K0:
    text: "Sparkle Box has a shiny gold foil sticker on top."
    source: saw
    by: hasty
  K1:
    text: "Kitchen label check: Orchard Jug lists 100% pressed mango; Sparkle Box is sugar water."
    source: document
    by: chef_hana
    logic: "choice.fruit = 'pure'"
  K2:
    text: "Juice tasting log: Nina poured Orchard Jug (Pure); Raj brought Sparkle Box (Low)."
    source: document
    reveals: [people.fruit]
---

## Gold Sticker Trap {beat: hook}
@scene dining-table
@give clueBoard
@give notebook
@enter CHEF_HANA right pose:pointing
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
HASTY: Sparkle Box wears a gold sticker! That proves it has the purest fruit!
WATSON: Don't hug a shiny first hunch! Test what could prove that hunch wrong.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo bias-check item 2
WATSON: Check whether an idea tries to confirm a shiny wrapper or really test it!

## Break the bias {beat: try}
@clue K0
@clue K1
::: interact choose bias-check
pattern: C4-P1
assesses: [C4.R1.a]
prompt: "Pick the balanced way to test Hasty's shiny-sticker hunch, plus the proving clue."
options:
  - { id: read_label, text: "Check the nutrition ingredient list that could disprove the wrapper claim." }
  - { id: hunt_gold, text: "Only look for more shiny stickers to back the hunch." }
answer: read_label
validSupportClues: [K1]
traps: { hunt_gold: C4-T1 }
wrongClueTrap: C4-T2
hints:
  - "Chasing more stickers never tests whether the wrapper claim is false."
  - "Attach Clue K1 with the kitchen ingredient label check."
:::
@on trap C4-T1
WATSON: Confirmation bias! Looking only for agreeing stickers hides the truth.
@on trap C4-T2
WATSON: Clue K0 just notes the shiny wrapper. Pick Clue K1 to test the contents!
@on correct
WATSON: Great anti-bias move! Now check which tasting report is trustworthy.
@end

::: interact choose source-check
pattern: C1-P1
assesses: [C1.R1.a]
prompt: "Pick the trustworthy source and its backing clue."
options:
  - { id: hana_label, text: "Chef Hana read the printed nutrition label in good light." }
  - { id: ad_poster, text: "Sparkle Box's own poster calls it 'Number One Juice!'." }
answer: hana_label
validSupportClues: [K1]
traps: { ad_poster: C1-T1 }
wrongClueTrap: C1-T2
hints:
  - "Does a company poster have a reason to boast?"
  - "Back Chef Hana's label reading with Clue K1."
:::
@on trap C1-T1
WATSON: Watch motives! A poster trying to sell boxes is not an unbiased witness.
@on trap C1-T2
WATSON: Attach Clue K1 (Chef Hana's label check), not K0's sticker note.
@on correct
@clue K2
WATSON: Verified! Clue K2 matches each bottle to pure fruit vs. sugar water.
@end

## Which drink belongs on the healthy tray? {beat: prove}
::: accuse choice
question: "Whose jug brought 100% pure pressed fruit?"
confidence: true
:::
@on wrong
WATSON: Check Clues K1 and K2 for who holds Pure fruit juice.
@on correct
@enter NINA right pose:relieved
NINA: Always read the tiny ingredient lines behind flashy foil stickers!
@end

## Casebook {beat: name}
@give casebook
@card C4

## Try it at home {beat: carry}
@carry "When an ad makes a huge boast, check the fine print. Test whether it holds."
