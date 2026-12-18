---
id: CB1-02
version: "1.0.0"
title: The Wrong Suitcase
casebook: CB1
order: 2
rank: R1
setting: airport
units: [F2, D1]
assesses: [F2.R1.a, D1.R1.a]
minutes: 10
cast: [watson, hasty, nina, ali, mei, raj]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask which ribbon AND tag together belong only to the owner."

world:
  bags:
    ali: { ribbon: blue, tag: green }
    mei: { ribbon: blue, tag: yellow }
    raj: { ribbon: red, tag: green }
  shown: [bags.ribbon]
  unknown:
    owner: { one_of: bags }
  truth:
    owner: ali

clues:
  K1:
    text: "The missing bag has a blue ribbon."
    source: saw
    by: nina
    logic: "owner.ribbon = 'blue'"
  K2:
    text: "It also carries a green airline tag."
    source: saw
    by: ali
    logic: "owner.tag = 'green'"
  K3:
    text: "Tag list: Ali has green, Mei has yellow, Raj has green."
    source: document
    reveals: [bags.tag]
---

## Baggage Carousel 3 {beat: hook}
@scene baggage-claim
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter NINA right pose:surprised
NINA: A passenger's bag has a blue ribbon AND a green tag!
HASTY: Blue ribbon! That's clearly Mei's bag! Hand it over!
@enter MEI centre pose:surprised
MEI: Wait — my tag is yellow, not green!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Hasty checked only one trait. Let's sort both traits together!

## Two circles help {beat: model}
@pose WATSON pointing
@demo bag-venn item 1
WATSON: A thing can sit in BOTH circles at once. Item 1 goes in the overlap!

## Sort the bags {beat: try}
@clue K1
@clue K2
::: interact venn bag-venn
pattern: F2-P1
assesses: [F2.R1.a]
prompt: "Place each bag into Blue ribbon, Green tag, Both, or Neither."
circles:
  - { id: ribbon, label: Blue ribbon }
  - { id: tag, label: Green tag }
items:
  - text: "Staff bag: blue ribbon and green tag"
    answer: ribbon+tag
  - text: "Mei's bag: blue ribbon and yellow tag"
    answer: ribbon
    traps: { ribbon+tag: F2-T1, tag: F2-T1, neither: F2-T2 }
  - text: "Raj's bag: red ribbon and green tag"
    answer: tag
    traps: { ribbon+tag: F2-T1, ribbon: F2-T1, neither: F2-T2 }
  - text: "Lost suitcase: blue ribbon AND green tag"
    answer: ribbon+tag
    traps: { ribbon: F2-T1, tag: F2-T1, neither: F2-T2 }
hints:
  - "Check BOTH clues for each bag before choosing a circle."
  - "Both blue ribbon AND green tag belong inside the overlap."
:::
@on trap F2-T1
WATSON: You checked only one trait. Look at BOTH the ribbon and the tag!
@on trap F2-T2
WATSON: Even if it misses one trait, does it belong in one circle?
@on wrong
WATSON: Check both the ribbon and the tag before placing each bag!
@on correct
WATSON: Nice sorting! Now let's check the airline tag list.
@end

## Match the tag {beat: prove}
@clue K3
@enter ALI right pose:neutral
::: interact eliminate claimers
assesses: [D1.R1.a]
cards: bags
prompt: "Rule out anyone whose bag lacks a blue ribbon OR a green tag."
expectedSurvivors: [ali]
hints:
  - "Check both clues: blue ribbon AND green tag."
  - "Mei has a yellow tag and Raj has a red ribbon — cross both out."
:::
@on wrong
WATSON: The missing bag needs BOTH blue ribbon AND green tag.
@on correct
WATSON: Only one passenger matches both traits! Show your proof.
@end
::: accuse owner
question: "Whose suitcase is missing?"
confidence: true
:::
@on wrong
WATSON: Check both clues together before accusing!
@on correct
@pose ALI relieved
ALI: That's my suitcase! Blue ribbon and green tag!
@end

## Casebook {beat: name}
@give casebook
@card F2

## Try it at home {beat: carry}
@carry "When sorting toys or clothes, find two items that belong in TWO groups at once."
