---
id: CB1-04
version: "1.0.0"
title: The Cockpit Key
casebook: CB1
order: 4
rank: R1
setting: airport
units: [F4, D6]
assesses: [F4.R1.a, D6.R1.a]
minutes: 12
cast: [watson, hasty, bumble, tomas, leo, nina]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which clue was actually needed alongside the key rule."

world:
  suspects:
    tomas: { jacket: orange, key: cockpit }
    leo:   { jacket: blue,   key: galley }
    nina:  { jacket: teal,   key: locker }
  shown: [suspects.jacket]
  unknown:
    opener: { one_of: suspects }
  truth:
    opener: tomas

clues:
  K1:
    text: "Whoever opened the door carried the cockpit key."
    source: object
    logic: "opener.key = 'cockpit'"
  K2:
    text: "Key ledger: Tomas holds cockpit, Leo holds galley, Nina holds locker."
    source: document
    reveals: [suspects.key]
---

## Cockpit Door {beat: hook}
@scene cockpit
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter BUMBLE right pose:confused
BUMBLE: My snack box is missing from the cockpit! And Leo has an airport key!
HASTY: Leo has a key! Case closed — arrest Leo!
@enter LEO centre pose:confused
LEO: Wait! Every staff member has a key — mine only opens the snack galley!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Having ANY key is needed, not enough. Let's check which clues are needed vs enough!

## Needed vs Enough {beat: model}
@pose WATSON pointing
@demo lock-check item 1
WATSON: Ask two questions: could it happen without this clue? Does it settle things alone?

## Test clues and fill the grid {beat: try}
@clue K1
::: interact classify lock-check
pattern: F4-P1
assesses: [F4.R1.a]
items:
  - text: "Staff member walked past Gate 7 today."
    answer: irrelevant
  - text: "Carrying ANY airport key at all."
    answer: allows
    traps: { proves: F4-T1 }
  - text: "Carrying the numbered cockpit door key."
    answer: proves
    traps: { allows: F4-T4 }
  - text: "Hands were locked outside the terminal all day."
    answer: rules_out
    traps: { proves: F4-T1 }
hints:
  - "Ask: if someone has a key, does it settle WHICH room they can open?"
  - "Only the numbered cockpit key actually opens this door."
:::
@on trap F4-T1
WATSON: Careful! Anyone with a galley key still fails to open the cockpit door.
@on trap F4-T4
WATSON: Wait — only one numbered key fits this lock, so it settles it!
@on correct
WATSON: Now match each staff member to their exact key in the grid!
@end

@clue K2
::: interact grid key-grid
pattern: D6-P1
assesses: [D6.R1.a]
prompt: "Match each staff member to their key using the ledger."
rows:
  - { id: tomas, label: Tomas }
  - { id: leo, label: Leo }
  - { id: nina, label: Nina }
cols:
  - { id: cockpit, label: Cockpit key }
  - { id: galley, label: Galley key }
  - { id: locker, label: Locker key }
solution:
  tomas: cockpit
  leo: galley
  nina: locker
givens:
  - { row: leo, col: galley, value: tick }
traps:
  "nina:cockpit": D6-T2
  "nina:galley": D6-T1
  "leo:cockpit": D6-T1
  "leo:locker": D6-T1
  "tomas:galley": D6-T1
  "tomas:locker": D6-T2
hints:
  - "Leo's Galley key is already ticked — cross out the rest of Leo's row and column."
  - "Nina holds the Locker key, leaving Cockpit for Tomas."
:::
@on trap D6-T1
WATSON: Each person holds one key here — keep only one tick per row and column.
@on trap D6-T2
WATSON: Check Clue K2 again — Nina holds the Locker key, not the Cockpit key.
@on wrong
WATSON: Remember only one tick per person and key — check Clue K2 again!
@on correct
WATSON: Your grid locked right in!
@end

## Prove it {beat: prove}
@enter TOMAS right pose:happy
::: accuse opener
question: "Who opened the cockpit door to return Bumble's snack box safely?"
confidence: true
:::
@on wrong
WATSON: Check who holds the Cockpit key on your grid and Clue Board!
@on correct
TOMAS: Haha! I locked your lunch safely in the cockpit cooler, Captain Bumble!
@end

## Casebook {beat: name}
@give casebook
@card D6

## Try it at home {beat: carry}
@carry "When someone blames a friend because they 'could have done it', ask: was that enough proof?"
