---
id: CB3-04
version: "1.0.0"
title: The Burnt Pie Timer
casebook: CB3
order: 4
rank: R1
setting: kitchen
units: [D3, C2, I1]
assesses: [D3.R1.a, C2.R1.a, I1.R1.a]
minutes: 12
cast: [watson, hasty, chef_hana, leo, tomas]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask how the 16:10 vs 16:25 timeline and heat test clear Leo."

world:
  people:
    leo: { slot: "16:10", rack: top }
    tomas: { slot: "16:25", rack: bottom }
  shown: [people.rack]
  unknown:
    dial_turner: { one_of: people }
  truth:
    dial_turner: tomas

clues:
  K1:
    text: "Oven log shows heat jumped from 180C to 220C right at 16:25."
    source: saw
    by: chef_hana
    logic: "dial_turner.slot = '16:25'"
  K2:
    text: "Baking roster: Leo checked at 16:10; Tomas checked at 16:25."
    source: document
    reveals: [people.slot]
---

## Crispy Crust Puzzle {beat: hook}
@scene home-kitchen
@give clueBoard
@give notebook
@enter CHEF_HANA right pose:surprised
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
CHEF_HANA: Oh no! The apple pie edges darkened right before 16:30!
HASTY: Leo checked at 16:10, so Leo must have baked it black!
WATSON: Line up the times first, then test one dial setting at a time.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo bake-timeline item 1
WATSON: Build the afternoon timeline from earliest to latest before blaming anyone.

## Timeline, links, and fair test {beat: try}
::: interact timeline bake-timeline
pattern: D3-P1
assesses: [D3.R1.a]
prompt: "Place kitchen events in exact time order from 16:00 to 16:25."
slots: ["16:00", "16:10", "16:25"]
events:
  - { id: e1, text: "16:00 — Pie slid in at gentle 180C.", position: 0 }
  - { id: e2, text: "16:10 — Leo saw golden light crust.", position: 1, traps: { "0": D3-T1, "2": D3-T1 } }
  - { id: e3, text: "16:25 — Dial clicked up to hot 220C.", position: 2, traps: { "0": D3-T1, "1": D3-T1 } }
hints:
  - "Compare 16:00, 16:10, and 16:25 on the clock."
  - "Slide pie in at 16:00, Leo checks at 16:10, dial spikes at 16:25."
:::
@on wrong
WATSON: Match the three timestamps: 16:00, then 16:10, then 16:25.
@on correct
WATSON: Neat timeline! Turning to 220C happened AFTER Leo's check!
@end

::: interact link dial-claims
pattern: C2-P1
assesses: [C2.R1.a]
prompt: "Pair each oven observation with its matching kitchen reason."
nodes:
  - { id: cl_char, label: "Edges browned fast", group: left }
  - { id: cl_gold, label: "Crust looked golden at 16:10", group: left }
  - { id: r_high, label: "220C dial spike at 16:25", group: right }
  - { id: r_low, label: "Gentle 180C bake earlier", group: right }
solution:
  - { from: cl_char, to: r_high }
  - { from: cl_gold, to: r_low }
traps:
  "cl_char->r_low": C2-T1
  "cl_gold->r_high": C2-T2
wrongEdgeTrap: C2-T1
hints:
  - "Gentle 180C does not scorch pie edges."
  - "Match 'Crust golden at 16:10' with 'Gentle 180C earlier'."
:::
@on trap C2-T1
WATSON: Gentle 180C keeps crust golden — it couldn't char the edges!
@on trap C2-T2
WATSON: At 16:10 the heat hadn't spiked yet! Check the 16:10 time.
@on correct
WATSON: Now prove with one fair mini-bake whether heat or shelf burned the crust!
@end

::: interact probe oven-fair-test
pattern: I1-P1
assesses: [I1.R1.a]
prompt: "Run a mini-bake trial to test whether Oven Heat caused the dark crust."
targetFactor: heat
factors:
  - id: heat
    label: Oven Heat
    options:
      - { id: gentle, label: 180C }
      - { id: hot, label: 220C }
  - id: shelf
    label: Shelf Slot
    options:
      - { id: middle, label: Middle }
      - { id: top, label: Top }
baseline: { heat: gentle, shelf: middle }
baselineResult: "Golden flaky crust"
outcomes:
  - when: { heat: hot, shelf: middle }
    result: "Dark burnt edges"
defaultResult: "Mixed settings — hard to tell which oven setting charred it"
conclusions:
  - { id: conc_heat, text: "220C heat burned the crust edges." }
  - { id: conc_shelf, text: "Shelf slot caused the burn." }
answer: conc_heat
requireFairTest: true
unfairTestTrap: I1-T1
traps: { conc_shelf: I1-T2 }
hints:
  - "Leave Shelf Slot on Middle just like the baseline."
  - "Flip Oven Heat to 220C, run trial, then pick 220C heat."
:::
@on trap I1-T1
WATSON: Two dial changes at once make it impossible to tell what burned the pie!
@on trap I1-T2
WATSON: Check your trial — Shelf stayed Middle while 220C charred the pie!
@on correct
@clue K1
@clue K2
WATSON: Solved fairly! Clues K1 and K2 show who visited the oven at 16:25.
@end

## Who turned up the oven dial? {beat: prove}
::: accuse dial_turner
question: "Who checked the oven right at 16:25 when the dial rose?"
confidence: true
:::
@on wrong
WATSON: Check Clues K1 and K2 for the 16:25 slot!
@on correct
@enter TOMAS right pose:happy
TOMAS: Guilty! I bumped 220C thinking it was the pizza timer — sorry, Chef!
@end

## Casebook {beat: name}
@give casebook
@card D3

## Try it at home {beat: carry}
@carry "Before blaming a bake or chore mistake, line up what happened in time order."
