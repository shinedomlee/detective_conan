---
id: CB1-08
version: "1.0.0"
title: The Missing Model A380
casebook: CB1
order: 8
rank: R1
setting: airport
units: [F1, F4, D1, D3, D4]
assesses: [F1.R1.a, F4.R1.a, D1.R1.a, D3.R1.a, D4.R1.a]
minutes: 14
cast: [watson, hasty, bumble, nina, tomas, ali, mei, raj]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why two clues leave two suspects tied until Camera N arrives."

world:
  people:
    ali: { badge: no,  hangar: north }
    mei: { badge: yes, hangar: north }
    raj: { badge: yes, hangar: south }
  shown: [people.badge]
  unknown:
    carrier: { one_of: people }
  truth:
    carrier: mei

clues:
  K1:
    text: "Whoever carried the model A380 wore a terminal badge."
    source: saw
    by: bumble
    logic: "carrier.badge = 'yes'"
  K2:
    text: "Security rule: If it reached North Shelf, it passed Camera N."
    source: object
    logic: "carrier.hangar = 'north'"
  K3:
    text: "Camera N shows Mei's locker is North; Raj stayed South."
    source: document
    reveals: [people.hangar]
---

## Missing Plane Model {beat: hook}
@scene gate7-morning
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter BUMBLE right pose:confused
BUMBLE: My prized wooden model A380 vanished from the display case!
HASTY: Mei wore a shiny badge! Case closed — arrest Mei right away!
@enter RAJ centre pose:confused
RAJ: Hold on — I wear a badge too! Wearing a badge isn't enough!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Great finale test! Check facts, timelines, rules, and know when NOT to guess!

## Step by step {beat: model}
@pose WATSON pointing
@demo mix-check item 1
WATSON: Sort what's observed from what's needed or enough first!

## Multi-step investigation {beat: try}
@clue K1
::: interact classify mix-check
pattern: F4-P1
assesses: [F1.R1.a, F4.R1.a]
items:
  - text: "Captain Bumble saw the empty display stand at 10:00."
    answer: allows
  - text: "Wearing any airport badge at Gate 7."
    answer: allows
    traps: { proves: F4-T1 }
  - text: "Clear video of putting the model into locker N4."
    answer: proves
    traps: { allows: F4-T4 }
  - text: "Locked out of the terminal since yesterday."
    answer: rules_out
    traps: { proves: F4-T1 }
hints:
  - "Wearing a badge allows carrying it, yet two suspects both have badges!"
  - "Only full proof settles who placed it."
:::
@on trap F4-T1
WATSON: Carefully check whether both Mei and Raj wear badges!
@on trap F4-T4
WATSON: Clear locker video settles the question completely!
@on correct
WATSON: Next put the terminal events in time order.
@end

::: interact timeline finale-timeline
pattern: D3-P1
assesses: [D3.R1.a]
prompt: "Put the morning events in exact order."
slots: ["9:30", "9:45", "10:00"]
window:
  startIndex: 1
  endIndex: 1
  label: "Display Move Window"
events:
  - id: m1
    text: "Raj boards the South shuttle at 9:30."
    position: 0
    traps: { "1": D3-T1, "2": D3-T1 }
  - id: m2
    text: "Mei carries the model safely for polishing."
    position: 1
    traps: { "0": D3-T1, "2": D3-T2 }
  - id: m3
    text: "Bumble notices the empty glass stand at 10:00."
    position: 2
    traps: { "0": D3-T1, "1": D3-T1 }
hints:
  - "Raj left BEFORE the polishing window, and Bumble arrived LAST."
  - "Place Raj at 9:30, Mei at 9:45, and Bumble at 10:00."
:::
@on trap D3-T1
WATSON: Check the clock times — 9:30 always comes before 9:45!
@on trap D3-T2
WATSON: Keep polishing inside the 9:45 Display Move Window!
@on correct
WATSON: One last check: test the if-then camera rule!
@end

::: interact classify cam-rule
pattern: D4-P1
assesses: [D4.R1.a]
items:
  - text: "Rule: If carried to North Shelf -> Camera N spots it."
    answer: safe
  - text: "No Camera N clip on South hallway -> model stayed away from North Shelf."
    answer: safe
    traps: { trap: D4-T2 }
  - text: "Camera N flashed once -> the wooden model MUST be inside."
    answer: trap
    traps: { safe: D4-T1 }
hints:
  - "Remember: P -> Q and not-Q -> not-P are safe; Q -> P is backwards!"
  - "Camera N flashing once is only Q, so it cannot prove the model is inside."
:::
@on trap D4-T1
WATSON: Someone else walking past could flash Camera N!
@on trap D4-T2
WATSON: Not-Q cleanly rules out North Shelf travel.
@end

## Pause — can we tell yet? {beat: prove}
@scene cockpit
@checkpoint cant_tell_yet carrier
WATSON: Right now we only have Clue K1 (badge = yes). Two suspects still fit!
::: accuse carrier
question: "With ONLY Clue K1, can you prove who carried the model?"
confidence: true
allowCantTell: true
cantTellExpected: true
:::
@on wrong
WATSON: Wait — both Mei AND Raj wear badges! We don't have enough clues to accuse anyone yet!
@on correct
WATSON: Smart detective! Never guess before Camera N arrives!
@end

@clue K2
@clue K3
@enter MEI right pose:happy
::: interact eliminate suspects-final
assesses: [D1.R1.a]
cards: people
prompt: "Cross out everyone ruled out by Clues K1 and K3."
expectedSurvivors: [mei]
hints:
  - "Check Clue K1 (wore a badge) and Clue K3 (North wing locker)."
  - "Cross out Ali (no badge) and Raj (stayed South)."
:::
@on wrong
WATSON: Check both Badge AND North Wing rules!
@on correct
WATSON: Only Mei fits every clue! Present the full proof.
@end
::: accuse carrier
question: "Now who safely carried the model A380?"
confidence: true
allowCantTell: true
:::
@on wrong
WATSON: Now you DO have Clues K1, K2, and K3 — attach them to prove Mei!
@on correct
MEI: Thank you! I dusted the model A380 safely inside the North Cockpit lounge!
@end

## Casebook {beat: name}
@give casebook
@card F4

## Try it at home {beat: carry}
@carry "Whenever a puzzle feels tempting early, pause and ask: could two answers still fit?"
