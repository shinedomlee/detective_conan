---
id: CB1-05
version: "1.0.0"
title: The Late Snack Trolley
casebook: CB1
order: 5
rank: R1
setting: airport
units: [D3]
assesses: [D3.R1.a]
minutes: 8
cast: [watson, hasty, leo, nina, ali, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which events happened right before and right after Slot 2."

world:
  people:
    ali:  { badge: red,  location: lounge }
    mei:  { badge: blue, location: terminal }
    nina: { badge: teal, location: gate7 }
  shown: [people.badge]
  unknown:
    mover: { one_of: people }
  truth:
    mover: nina

clues:
  K1:
    text: "The trolley vanished between Slot 2 and Slot 3."
    source: object
    logic: "mover.location = 'gate7'"
  K2:
    text: "Only Nina stood near Gate 7 during Slot 2 and Slot 3."
    source: document
    reveals: [people.location]
---

## Vanished Trolley {beat: hook}
@scene gate7-morning
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter LEO right pose:confused
LEO: My blueberry muffin trolley vanished from Gate 7!
HASTY: Ali left the airport early — Ali took it!
@enter ALI centre pose:confused
ALI: What? I was already inside the lounge before the trolley even arrived!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Don't guess before sorting the order! Let's build one timeline first.

## Anchor the start {beat: model}
@pose WATSON pointing
@demo snack-timeline item 1
WATSON: Place Leo's arrival first at Slot 1, then line up what happened next.

## Order the timeline {beat: try}
@clue K1
::: interact timeline snack-timeline
pattern: D3-P1
assesses: [D3.R1.a]
prompt: "Put all four events in order from earliest to latest."
slots: ["9:00", "9:10", "9:20", "9:30"]
window:
  startIndex: 1
  endIndex: 2
  label: "Trolley Missing Window"
events:
  - id: e1
    text: "Leo rolls the snack trolley up to Gate 7."
    position: 0
  - id: e2
    text: "Ali goes inside Crew Lounge before 9:15."
    position: 1
    traps: { "0": D3-T1, "2": D3-T1, "3": D3-T2 }
  - id: e3
    text: "Nina wheels the trolley near the side lift."
    position: 2
    traps: { "0": D3-T1, "1": D3-T2, "3": D3-T1 }
  - id: e4
    text: "Leo comes back and sees an empty space."
    position: 3
    traps: { "0": D3-T1, "1": D3-T1, "2": D3-T1 }
hints:
  - "Leo returns LAST after the trolley vanishes."
  - "Ali left for the lounge right before Nina pushed the trolley."
:::
@on trap D3-T1
WATSON: Read the clues again — which event had to finish first?
@on trap D3-T2
WATSON: Look at the highlighted Missing Window slots!
@on wrong
WATSON: Check the morning clues carefully before finalizing the timeline!
@on correct
WATSON: Every time slot fits! Nobody can be in two places at once.
@end

## Check the alibi window {beat: prove}
@clue K2
@enter NINA right pose:surprised
::: accuse mover
question: "Who moved the snack trolley during the window?"
confidence: true
:::
@on wrong
WATSON: Check who was actually at Gate 7 during the Missing Window!
@on correct
@pose NINA relieved
NINA: Sorry! I rolled it into the shade to keep the berries cool!
@end

## Casebook {beat: name}
@give casebook
@card D3

## Try it at home {beat: carry}
@carry "When friends tell a mixed-up story, draw a quick 1-2-3 line to check who was where."
