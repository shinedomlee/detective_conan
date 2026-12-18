---
id: CB1-07
version: "1.0.0"
title: Three Witnesses
casebook: CB1
order: 7
rank: R1
setting: airport
units: [D5]
assesses: [D5.R1.a]
minutes: 8
cast: [watson, hasty, ali, mei, raj, leo]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which witness story clashes with the locked-room clue."

world:
  people:
    ali: { coat: red,  locker: east }
    mei: { coat: blue, locker: west }
    raj: { coat: teal, locker: south }
  shown: [people.coat]
  unknown:
    finder: { one_of: people }
  truth:
    finder: ali

clues:
  K1:
    text: "The cookie jar is locked inside the East Locker."
    source: saw
    by: leo
    logic: "finder.locker = 'east'"
  K2:
    text: "Notice board: Ali holds East, Mei holds West, Raj holds South."
    source: document
    reveals: [people.locker]
---

## Three Stories {beat: hook}
@scene gate7-morning
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter LEO right pose:confused
LEO: My skyport biscuit box moved! Ali, Mei, and Raj each give a story.
HASTY: Mei sounds super polite — Mei's story must be true!
@enter MEI centre pose:surprised
MEI: Wait! Check whether our stories actually fit each other first!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Don't pick by tone! Suppose each story is true and see which breaks.

## Watch for clashes {beat: model}
@pose WATSON pointing
@demo witness-clash item 1
WATSON: Suppose one witness is telling the truth and watch closely for clashes!

## Test each witness {beat: try}
@clue K1
::: interact suppose witness-clash
pattern: D5-P1
assesses: [D5.R1.a]
prompt: "Supposing one story true exposes any lie. Which statement fits every clue?"
statements:
  - id: w_mei
    speaker: mei
    text: "The cookie box sat inside the West Locker all morning."
    clashesWith: [w_ali]
  - id: w_raj
    speaker: raj
    text: "Nobody has opened the East Locker at all today."
    clashesWith: [w_ali]
  - id: w_ali
    speaker: ali
    text: "I opened the East Locker and found Leo's biscuits safe inside."
    clashesWith: [w_mei, w_raj]
answer: w_ali
traps:
  w_mei: D5-T2
  w_raj: D5-T1
hints:
  - "Leo verified the biscuits are in the East Locker (Clue K1)."
  - "Test Mei's claim as true — does West Locker fit Clue K1?"
:::
@on trap D5-T1
WATSON: Check how Raj's claim clashes with what Leo and Ali both checked!
@on trap D5-T2
WATSON: Clue K1 says East Locker — Mei's story breaks that verified clue!
@on wrong
WATSON: Try each witness claim against Clue K1!
@on correct
WATSON: Ali's story fits Clue K1 cleanly while the other two clash!
@end

## Prove it cleanly {beat: prove}
@clue K2
@enter ALI right pose:neutral
@enter RAJ right pose:confused
::: accuse finder
question: "Who safely placed Leo's biscuits in the East Locker?"
confidence: true
:::
@on wrong
WATSON: Check Clue K1 (East Locker) and Clue K2 together!
@on correct
@pose ALI relieved
ALI: I stored your biscuits in the East Locker before the rain started!
@end

## Casebook {beat: name}
@give casebook
@card D5

## Try it at home {beat: carry}
@carry "When two stories disagree, ask: if story A is true, what else breaks?"
