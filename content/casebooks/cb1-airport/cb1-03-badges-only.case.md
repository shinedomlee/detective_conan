---
id: CB1-03
version: "1.0.0"
title: Badges Only
casebook: CB1
order: 3
rank: R1
setting: airport
units: [F3, D2]
assesses: [F3.R1.a, D2.R1.a]
minutes: 10
cast: [watson, hasty, tomas, ali, mei, leo]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why wearing a badge does not prove someone is airline crew."

world:
  staff:
    ali: { badge: yes, crew: no }
    mei: { badge: yes, crew: no }
    leo: { badge: yes, crew: yes }
  shown: [staff.badge]
  unknown:
    helper: { one_of: staff }
  truth:
    helper: leo

clues:
  K1:
    text: "All crew members wear badges."
    source: saw
    by: tomas
    logic: "helper.badge = 'yes'"
  K2:
    text: "The lounge log needs a verified crew member."
    source: object
    logic: "helper.crew = 'yes'"
  K3:
    text: "Roster: Ali (visitor), Mei (visitor), Leo (flight crew)."
    source: document
    reveals: [staff.crew]
---

## Crew Lounge {beat: hook}
@scene crew-lounge
@give clueBoard
@give notebook
@enter HASTY left pose:pointing
@enter TOMAS right pose:thinking
TOMAS: Every single crew member wears a shiny Skyport badge.
HASTY: Look! Ali is wearing a badge! So Ali must be flight crew!
@enter ALI centre pose:confused
ALI: Hey! Visitors get visitor badges too! I'm not crew!
@exit HASTY
@enter WATSON left pose:thinking
WATSON: Hasty flipped "All crew wear badges" backwards! Let's read the clues carefully.

## Watch the word direction {beat: model}
@pose WATSON pointing
@demo phrase-split item 1
WATSON: First spot the limit word ("all", "some", or "none") cleanly.

## Split and place groups {beat: try}
@clue K1
@clue K2
::: interact segment phrase-split
assesses: [F3.R1.a]
prompt: "Split where the group word ends and the rule begins."
items:
  - tokens: ["All crew", "wear badges."]
    splitAfter: 0
    leftLabel: Group
    rightLabel: Rule
  - tokens: ["Only", "crew", "may enter here."]
    splitAfter: 1
    leftLabel: Group
    rightLabel: Rule
    traps: { "0": F3-T4 }
  - tokens: ["Some", "visitors", "also wear badges."]
    splitAfter: 1
    leftLabel: Group
    rightLabel: Rule
    traps: { "0": F3-T1 }
hints:
  - "Find where the group phrase stops before the rule starts."
  - "Keep 'Only crew' and 'Some visitors' intact on the left."
:::
@on trap F3-T4
WATSON: Keep "Only crew" together so you don't slip the limit word!
@on trap F3-T1
WATSON: Keep "Some visitors" together — at least one visitor wears a badge.
@on correct
WATSON: Now put each person inside the right group circles!
@end

::: interact venn badge-circles
pattern: D2-P1
assesses: [D2.R1.a]
prompt: "All crew wear badges. Visitors can also wear badges. Sort Ali and Leo."
circles:
  - { id: badges, label: Wears badge }
  - { id: crew, label: Flight crew }
items:
  - text: "Tomas (Flight crew with badge)"
    answer: badges+crew
    traps: { badges: D2-T2, crew: D2-T2, neither: D2-T2 }
  - text: "Ali (Visitor with guest badge)"
    answer: badges
    traps: { badges+crew: D2-T1, crew: D2-T1, neither: D2-T2 }
  - text: "Leo (Cabin steward with crew badge)"
    answer: badges+crew
    traps: { badges: D2-T2, crew: D2-T2, neither: D2-T2 }
hints:
  - "Remember: all crew wear badges, but visitors can wear badges too."
  - "Place Ali in Wears badge only, and Leo in Both circles."
:::
@on trap D2-T1
WATSON: Careful! Wearing a badge does NOT automatically put someone inside Crew!
@on trap D2-T2
WATSON: Check both traits — Leo is crew, and all crew wear badges.
@on wrong
WATSON: Check every badge and crew rule on the board!
@on correct
WATSON: Crystal clear! Crew sits completely inside Badge-Wearers.
@end

## Prove the helper {beat: prove}
@clue K3
@enter LEO right pose:neutral
::: accuse helper
question: "Who is a verified flight crew member?"
confidence: true
:::
@on wrong
WATSON: Check the lounge log (Clue K2) and crew roster (Clue K3)!
@on correct
@pose LEO happy
LEO: Thanks! I'm glad you didn't mix up visitor badges and crew badges!
@end

## Casebook {beat: name}
@give casebook
@card D2

## Try it at home {beat: carry}
@carry "Ask at home: if all dogs have paws, do all pawed animals bark?"
