---
id: CB1-01
version: "1.0.0"
title: The Lost Boarding Pass
casebook: CB1
order: 1
rank: R1
setting: airport
units: [F1, D1]
assesses: [F1.R1.a, D1.R1.a]
minutes: 12
cast: [watson, hasty, bumble, ali, mei, raj]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why Clues K1 and K2 point only to Mei."

world:
  people:
    ali: { cap: red,  flight: Osaka }
    mei: { cap: none, flight: Tokyo }
    raj: { cap: blue, flight: Bangkok }
  shown: [people.cap]
  unknown:
    owner: { one_of: people }
  truth:
    owner: mei

clues:
  K1:
    text: "The pass is for the Tokyo flight."
    source: saw
    by: bumble
    logic: "owner.flight = 'Tokyo'"
  K2:
    text: "Flight cards for Ali (Osaka), Mei (Tokyo), and Raj (Bangkok)"
    source: document
    reveals: [people.flight]
---

## Gate 7 {beat: hook}
@scene gate7-morning
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter BUMBLE right pose:confused
BUMBLE: I saw a boy in a red cap at Gate 7. He must have dropped his boarding pass!
HASTY: Case closed! Hand that pass to the boy in the red cap!
@enter ALI centre pose:confused
ALI: Er... that's not my name on it. I'm flying to Osaka!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Classic Hasty! Let's sort what Captain Bumble actually saw from what she only thinks.

## Watson shows how {beat: model}
@pose WATSON pointing
@demo bumble-statement item 2
WATSON: "Must have" means nobody saw him drop it. That's a Thinks. I'll lock item 2 for you.

## Your turn {beat: try}
::: interact classify bumble-statement
pattern: F1-P1
assesses: [F1.R1.a]
items:
  - text: "I saw a boy in a red cap at Gate 7."
    answer: saw
  - text: "He must have dropped his boarding pass."
    answer: thinks
  - text: "The cleaner told me she found a pass under seat 12."
    answer: heard
    traps: { saw: F1-T3 }
  - text: "I saw that the pass is for the Tokyo flight."
    answer: saw
  - text: "The gate agent said the Tokyo flight boards at 10:30."
    answer: heard
    traps: { saw: F1-T3 }
  - text: "So it belongs to the boy in the red cap."
    answer: thinks
    traps: { saw: F1-T1, heard: F1-T1 }
hints:
  - "Did Captain Bumble see it with her own eyes, or hear it from someone else?"
  - "Look for clue words like 'told me', 'said', and 'so it belongs'."
:::
@on trap F1-T1
WATSON: Did she see him drop it, or is that her own idea?
@on trap F1-T3
WATSON: Who saw or found it directly: Captain Bumble, or someone who told her?
@on trap F1-T2
WATSON: Hold on! Directly seeing or hearing it counts as a fact, not a guess.
@on correct
@clue K1
WATSON: Only the Saw and Heard lines are facts. "The pass is for the Tokyo flight" is a big clue!
@end

## Whose pass? {beat: prove}
@clue K2
@enter MEI right pose:neutral
@enter RAJ right pose:confused
::: interact eliminate passengers
assesses: [D1.R1.a]
cards: people
prompt: "Cross out the passengers who are not flying to Tokyo."
expectedSurvivors: [mei]
hints:
  - "Look at Clue K1 on your Clue Board first."
  - "Ali flies to Osaka and Raj flies to Bangkok — cross both out."
:::
@on wrong
WATSON: Check each passenger's flight card against Clue K1!
@on correct
WATSON: Only one passenger is flying to Tokyo. Now show the proof!
@end
::: accuse owner
question: "Whose boarding pass is it?"
confidence: true
:::
@on wrong
WATSON: Look closely at your Clue Board — which flight does the pass belong to?
@on correct
@pose MEI happy
MEI: Thank you! That's my boarding pass for Tokyo!
@end

## Casebook {beat: name}
@give casebook
@card F1

## Try it at home {beat: carry}
@carry "When someone tells you something surprising, ask: did you see it, or did someone tell you?"
