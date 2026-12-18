---
id: CB3-05
version: "1.0.0"
title: The Grand Tasting Finale
casebook: CB3
order: 5
rank: R1
setting: kitchen
units: [E5, I5, C5]
assesses: [E5.R1.a, I5.R1.a, C5.R1.a]
minutes: 10
cast: [watson, hasty, chef_hana, prof_lim, sam, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why Lucky Ladle fails and why K1 plus K2 settle Sam cleanly."

world:
  people:
    sam: { apron: striped, broth: lemon_herb }
    mei: { apron: dotted, broth: sweet_corn }
  shown: [people.apron]
  unknown:
    chef: { one_of: people }
  truth:
    chef: sam

clues:
  K1:
    text: "Winning broth bowl carried fresh lemon zest and thyme leaves."
    source: saw
    by: chef_hana
    logic: "chef.broth = 'lemon_herb'"
  K2:
    text: "Final tasting cards: Sam cooked Lemon Herb; Mei cooked Sweet Corn."
    source: document
    reveals: [people.broth]
---

## Golden Ladle Finale {beat: hook}
@scene dining-table
@give clueBoard
@give notebook
@enter CHEF_HANA right pose:happy
@enter PROF_LIM right pose:thinking
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
CHEF_HANA: Time to crown Rank 1's Grand Kitchen Sleuth!
HASTY: Mei flipped her lucky ladle, so Mei obviously won by magic!
WATSON: Let's update our map, separate luck from ingredients, and prove the winner cleanly.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo finale-links item 1
@demo finale-meter item 1
WATSON: Update arrows when fresh facts arrive and keep confidence honest until every clue is clear.

## Grand Finale Challenge {beat: try}
::: interact link finale-links
pattern: E5-P1
assesses: [E5.R1.a, I5.R1.a]
prompt: "Connect true kitchen causes and skip the lucky-ladle superstition."
nodes:
  - { id: zest, label: "Fresh lemon zest simmered", group: left }
  - { id: ladle, label: "Lucky ladle twirled once", group: left }
  - { id: bright, label: "Bright citrus aroma rose", group: right }
  - { id: simmer, label: "Gentle thyme infusion", group: left }
  - { id: savory, label: "Balanced herb flavor", group: right }
solution:
  - { from: zest, to: bright }
  - { from: simmer, to: savory }
traps:
  "ladle->bright": I5-T1
  "ladle->savory": E5-T1
wrongEdgeTrap: E5-T1
hints:
  - "Twirling a ladle does not create lemon scent!"
  - "Pair Gentle thyme infusion with Balanced herb flavor."
:::
@on trap I5-T1
WATSON: Pure coincidence! A ladle twirl never creates citrus aroma.
@on trap E5-T1
WATSON: Drop the superstition arrow and link the real ingredients!
@on correct
WATSON: Super clean causal map! Now rate your confidence accurately.
@end

::: interact meter finale-meter
pattern: C5-P1
assesses: [C5.R1.a]
prompt: "Place each detective situation at its honest certainty level."
stops:
  - { id: guess, label: Guess, value: 15 }
  - { id: think, label: Think, value: 60 }
  - { id: sure, label: Sure, value: 100 }
items:
  - text: "Demo: guessing a mystery dish blindfolded."
    answer: guess
  - text: "Hasty picked Mei purely from a lucky spoon before tasting."
    answer: guess
    traps: { think: C5-T1, sure: C5-T1 }
  - text: "Chef Hana verified both K1 lemon-herb clues and Sam's recipe card."
    answer: sure
    traps: { guess: C5-T2, think: C5-T2 }
hints:
  - "No facts checked yet means only Guess!"
  - "With zero rivals left, claim Sure!"
:::
@on trap C5-T1
WATSON: Never say Sure before tasting or checking clues!
@on trap C5-T2
WATSON: Once unique evidence eliminates all rivals, Sure is well-earned!
@on correct
@clue K1
@clue K2
WATSON: Look at Clues K1 and K2 — you are ready for the final Rank 1 accusation!
@end

## Who cooked the winning broth? {beat: prove}
::: accuse chef
question: "Who brewed the winning Lemon Herb broth?"
confidence: true
:::
@on wrong
WATSON: Attach BOTH Clue K1 and Clue K2 on your Clue Board!
@on correct
@enter SAM left pose:relieved
SAM: Yay! Thank you for checking real ingredients instead of magic tricks, Detective!
@end

## Casebook {beat: name}
@give casebook
@card I5

## Try it at home {beat: carry}
@carry "Across school, airport, or kitchen, great detectives test clues fairly and show their proof."
