---
id: CB3-01
version: "1.0.0"
title: The Salty Pancake Batch
casebook: CB3
order: 1
rank: R1
setting: kitchen
units: [C2, I1]
assesses: [C2.R1.a, I1.R1.a]
minutes: 9
cast: [watson, hasty, chef_hana, leo, nina]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which kitchen claim lacked a checkable fact and what the swap test showed."

world:
  people:
    leo: { bowl: green, spoon: wooden }
    nina: { bowl: white, spoon: metal }
  shown: [people.spoon]
  unknown:
    mixer: { one_of: people }
  truth:
    mixer: leo

clues:
  K1:
    text: "The salty white crystals came only from the Green bowl batch."
    source: saw
    by: chef_hana
    logic: "mixer.bowl = 'green'"
  K2:
    text: "Kitchen apron tags: Leo mixed Green bowl; Nina mixed White bowl."
    source: document
    reveals: [people.bowl]
---

## Breakfast Surprise {beat: hook}
@scene home-kitchen
@give clueBoard
@give notebook
@enter CHEF_HANA right pose:surprised
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
CHEF_HANA: Whoa! Batch Two tasted salty instead of sweet!
HASTY: Both bowls used vanilla, so vanilla turned them salty!
WATSON: Let's tie every claim to facts and run one fair test.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo claims-map item 1
WATSON: Pair each claim with the exact fact backing it. I locked the first arrow.

## Map claims and run fair check {beat: try}
::: interact link claims-map
pattern: C2-P1
assesses: [C2.R1.a]
prompt: "Connect each kitchen claim to its verified supporting fact."
nodes:
  - { id: c_jar, label: "Jar labels looked identical", group: left }
  - { id: c_taste, label: "Sweet batch used labelled sugar", group: left }
  - { id: f_salt, label: "White salt sat beside flour", group: right }
  - { id: f_sugar, label: "Cube jar tasted sweet", group: right }
  - { id: c_magic, label: "Luck ruined the batter", group: left }
solution:
  - { from: c_jar, to: f_salt }
  - { from: c_taste, to: f_sugar }
traps:
  "c_magic->f_salt": C2-T1
  "c_magic->f_sugar": C2-T2
wrongEdgeTrap: C2-T1
hints:
  - "Skip 'Luck ruined the batter' — it has no supporting fact."
  - "Link 'Sweet batch' to 'Cube jar tasted sweet'."
:::
@on trap C2-T1
WATSON: 'Luck' has no checkable clue behind it! Pick a real kitchen fact.
@on trap C2-T2
WATSON: Connect verifiable cooking claims rather than guesswork!
@on correct
WATSON: Clean claim-to-reason arrows! Now test the swapped jar.
@end

::: interact probe pancake-swap-test
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Test the white jar and flour mixes to pinpoint what made the batch salty."
targetFactor: jar
factors:
  - id: jar
    label: White Jar
    options:
      - { id: labeled_sugar, label: Sugar Label }
      - { id: unlabelled_salt, label: Unlabelled Jar }
  - id: flour
    label: Flour Type
    options:
      - { id: plain, label: Plain Flour }
      - { id: oat, label: Oat Flour }
baseline: { jar: labeled_sugar, flour: plain }
baselineResult: "Pancake tasted sweet"
outcomes:
  - when: { jar: unlabelled_salt, flour: plain }
    result: "Pancake tasted salty"
defaultResult: "Mixed test — hard to tell which ingredient caused saltiness"
conclusions:
  - { id: conc_jar, text: "The unlabelled jar held salt." }
  - { id: conc_flour, text: "Plain flour caused the salty taste." }
answer: conc_jar
requireFairTest: true
unfairTestTrap: I1-T1
traps: { conc_flour: I1-T2 }
hints:
  - "Keep Flour Type on Plain Flour just like the baseline."
  - "Switch White Jar to Unlabelled Jar, run trial, and pick Unlabelled Jar."
:::
@on trap I1-T1
WATSON: Two changes at once spoil the experiment! Change White Jar only.
@on trap I1-T2
WATSON: Remember Plain Flour was also in the sweet baseline!
@on correct
@clue K1
@clue K2
WATSON: Proven cleanly! Clues K1 and K2 show which bowl got the salt.
@end

## Whose bowl held the salt batch? {beat: prove}
::: accuse mixer
question: "Who mixed the salty Green bowl batch?"
confidence: true
:::
@on wrong
WATSON: Check Clues K1 and K2 for who mixed the Green bowl.
@on correct
@enter LEO right pose:embarrassed
LEO: Oops! Next time I'll label the salt jar in big red letters!
@end

## Casebook {beat: name}
@give casebook
@card C2

## Try it at home {beat: carry}
@carry "When someone makes a claim at dinner, ask: which clue backs that claim?"
