---
id: CB2-01
version: "1.0.0"
title: The Foaming Volcano Tray
casebook: CB2
order: 1
rank: R1
setting: school
units: [E1, E2]
assesses: [E1.R1.a, E2.R1.a]
minutes: 9
cast: [watson, hasty, prof_lim, ali, mei, sam]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why blue ribbons failed on North and South tables before picking Sam."

world:
  people:
    ali: { table: north, tray: quiet }
    mei: { table: south, tray: quiet }
    sam: { table: east, tray: fizzing }
  shown: []
  unknown:
    culprit: { one_of: people }
  truth:
    culprit: sam

clues:
  K0:
    text: "Ali (North) and Mei (South) had blue ribbons and stayed quiet; only East foamed."
    source: saw
    by: watson
  K1:
    text: "Only the East bench held both vinegar and baking soda."
    source: saw
    by: prof_lim
    logic: "culprit.table = 'east'"
  K2:
    text: "Table roster: Ali (North), Mei (South), and Sam (East)."
    source: document
    reveals: [people.table]
---

## Science Fair Mess {beat: hook}
@scene science-fair
@give clueBoard
@give notebook
@enter PROF_LIM right pose:surprised
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
PROF_LIM: Foam spilled onto our poster before judging started!
HASTY: A blue ribbon must have fizzed the volcano!
WATSON: Let's test every table and find the real rule.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo cause-links item 1
WATSON: Keep only causes that have a real way to make the effect happen. I locked the first link.

## Find the rule {beat: try}
@clue K0
@clue K1
::: interact choose volcano-rule
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Pick the rule matching all tables, plus the proving clue."
options:
  - { id: rule_mix, text: "Foam happens only when vinegar meets baking soda." }
  - { id: rule_ribbon, text: "Blue ribbons make every volcano model fizz." }
answer: rule_mix
validSupportClues: [K1]
traps: { rule_ribbon: E1-T1 }
wrongClueTrap: E1-T2
hints:
  - "Did Ali's North tray with a blue ribbon fizz?"
  - "Attach Clue K1 to prove vinegar plus baking soda was only at East."
:::
@on trap E1-T1
WATSON: Check North and South tables — blue ribbons there never foamed!
@on trap E1-T2
WATSON: Pick Clue K1 because it names the exact ingredients!
@on correct
WATSON: Solid rule! Counterexamples broke Hasty's ribbon guess.
@end

::: interact link cause-links
pattern: E2-P1
assesses: [E2.R1.a]
prompt: "Connect each real cause to its effect."
nodes:
  - { id: soda, label: "Vinegar met soda", group: left }
  - { id: bell, label: "Hall bell rang", group: left }
  - { id: foam, label: "Foam overflowed tray", group: right }
  - { id: cart, label: "Cart bumped East bench", group: left }
  - { id: spill, label: "Beaker tipped on table", group: right }
solution:
  - { from: soda, to: foam }
  - { from: cart, to: spill }
traps:
  "bell->foam": E2-T1
  "bell->spill": E2-T2
wrongEdgeTrap: E2-T1
hints:
  - "A bell in the hallway cannot tip a beaker."
  - "Connect Cart bumped East bench to Beaker tipped on table."
:::
@on trap E2-T1
WATSON: The hall bell made sound, not chemical foam!
@on trap E2-T2
WATSON: Bells happen near the fair, yet do not push beakers.
@on correct
@clue K2
WATSON: Clean causal links! Notice Clue K2 reveals everyone's table.
@end

## Whose table foamed? {beat: prove}
::: accuse culprit
question: "Whose table accidentally set off the volcano early?"
confidence: true
:::
@on wrong
WATSON: Match Clue K1 and Clue K2 on your Clue Board.
@on correct
@enter SAM right pose:relieved
SAM: Sorry! My cart nudged the beaker into the baking soda!
@end

## Casebook {beat: name}
@give casebook
@card E1
@card E2

## Try it at home {beat: carry}
@carry "When someone claims a rule, test it with one quick counterexample."
