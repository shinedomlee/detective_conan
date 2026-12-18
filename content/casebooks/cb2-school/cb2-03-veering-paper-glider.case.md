---
id: CB2-03
version: "1.0.0"
title: The Veering Paper Glider
casebook: CB2
order: 3
rank: R1
setting: school
units: [E4, E5]
assesses: [E4.R1.a, E5.R1.a]
minutes: 9
cast: [watson, hasty, sam, raj, nina]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which new clue overturned Hasty's red-paint idea."

world:
  people:
    raj: { wing: even, lane: door }
    nina: { wing: bent, lane: center }
  shown: [people.wing]
  unknown:
    glider: { one_of: people }
  truth:
    glider: raj

clues:
  K1:
    text: "A strong draft from the Door lane blows gliders left."
    source: saw
    by: watson
    logic: "glider.lane = 'door'"
  K2:
    text: "Launch roster: Raj threw from Door lane; Nina threw from Center."
    source: document
    reveals: [people.lane]
---

## Glider Curve {beat: hook}
@scene science-fair
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
HASTY: Raj's glider matches Ali's red plane, so red paint weighs it down!
WATSON: Same paint does not prove same cause. Let's test and update!

## Watson shows how {beat: model}
@pose WATSON pointing
@demo update-map item 1
WATSON: When fresh evidence arrives, replace the busted link and keep true ones.

## Test and revise {beat: try}
::: interact probe analogy-wing-check
pattern: E4-P1
assesses: [E4.R1.a]
prompt: "Run a controlled glider test to see why the flight curved, then pick your finding."
targetFactor: wing
factors:
  - id: wing
    label: Wing Fold
    options:
      - { id: straight, label: Straight }
      - { id: curved, label: Curved }
  - id: paint
    label: Paint Stripe
    options:
      - { id: blue, label: Blue }
      - { id: red, label: Red }
baseline: { wing: straight, paint: blue }
baselineResult: "Flew straight down hall"
outcomes:
  - when: { wing: curved, paint: blue }
    result: "Veered sharply left"
defaultResult: "Mixed settings — hard to tell which change bent flight"
conclusions:
  - { id: conc_fold, text: "Curved wings, not red paint, bent flight path." }
  - { id: conc_paint, text: "Red paint stripes force every glider left." }
answer: conc_fold
requireFairTest: true
unfairTestTrap: E4-T1
traps: { conc_paint: E4-T2 }
hints:
  - "Leave Paint Stripe on Blue to isolate Wing Fold."
  - "Flip Wing Fold to Curved and check what changed."
:::
@on trap E4-T1
WATSON: Don't guess by paint colour! Change only one factor.
@on trap E4-T2
WATSON: Wait — your test kept Blue paint! Wing Fold caused the veer.
@on correct
@clue K1
WATSON: Now check Clue K1! Fresh wind evidence just arrived by the door.
@end

::: interact link update-map
pattern: E5-P1
assesses: [E5.R1.a]
prompt: "Update the map: link real hall causes and skip the stale paint rumor."
nodes:
  - { id: door_wind, label: "Open door draft", group: left }
  - { id: fold, label: "Curved wing tip", group: left }
  - { id: red_paint, label: "Red paint sticker", group: left }
  - { id: drift, label: "Hall lane drift", group: right }
  - { id: loop, label: "Sharp turn inside", group: right }
solution:
  - { from: door_wind, to: drift }
  - { from: fold, to: loop }
traps:
  "red_paint->drift": E5-T1
  "red_paint->loop": E5-T2
wrongEdgeTrap: E5-T2
hints:
  - "Our probe ruled out red paint stickers."
  - "Connect Curved wing tip to Sharp turn inside."
:::
@on trap E5-T1
WATSON: Drop the busted red-paint arrow — Clue K1 points to the door draft!
@on trap E5-T2
WATSON: Red paint never caused the loop either — follow wing fold!
@on correct
@clue K2
WATSON: You updated your map cleanly when evidence arrived!
@end

## Which launch drifted? {beat: prove}
::: accuse glider
question: "Whose glider entered the Door lane draft?"
confidence: true
:::
@on wrong
WATSON: Check who launched from the Door lane in Clue K2.
@on correct
@enter RAJ right pose:confused
RAJ: Mystery solved! Shutting the door stopped every glider from drifting!
@end

## Casebook {beat: name}
@give casebook
@card E4
@card E5

## Try it at home {beat: carry}
@carry "If two toys share the same colour, test what actually makes one move differently."
