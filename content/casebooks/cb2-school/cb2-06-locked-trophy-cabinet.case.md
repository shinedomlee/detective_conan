---
id: CB2-06
version: "1.0.0"
title: The Locked Trophy Cabinet
casebook: CB2
order: 6
rank: R1
setting: school
units: [I5, E1]
assesses: [I5.R1.a, E1.R1.a]
minutes: 9
cast: [watson, hasty, prof_lim, sam, mei]
tools: [notebook, clueBoard, casebook]
watsonPrompt: "Ask why a whistle before a click is coincidence, not a physical cause."

world:
  people:
    sam: { pocket: whistle, foot: muddy }
    mei: { pocket: brass_key, foot: clean }
  shown: [people.foot]
  unknown:
    opener: { one_of: people }
  truth:
    opener: mei

clues:
  K0:
    text: "Sam blew a plastic whistle seconds before the door clicked."
    source: saw
    by: hasty
  K1:
    text: "Every brass padlock in Room 2 opens ONLY with a matching Brass Key."
    source: saw
    by: prof_lim
    logic: "opener.pocket = 'brass_key'"
  K2:
    text: "Pocket check at the trophy desk: Sam had a whistle; Mei carried a brass key."
    source: document
    reveals: [people.pocket]
---

## Clicking Cabinet {beat: hook}
@scene science-fair
@give clueBoard
@give notebook
@enter PROF_LIM right pose:surprised
@enter HASTY left pose:pointing
@enter WATSON centre pose:thinking
HASTY: Sam blew his whistle and the cabinet popped open! Magic!
WATSON: Happening right before a click can be pure coincidence. Trace the real mechanism!

## Watson shows how {beat: model}
@pose WATSON pointing
@demo cause-or-luck item 1
WATSON: Follow the physical mechanism, not lucky whistles. I locked the first link.

## Rule out coincidence {beat: try}
@clue K0
@clue K1
::: interact link cause-or-luck
pattern: I5-P1
assesses: [I5.R1.a]
prompt: "Connect each effect to its real physical cause (ignore the whistle)."
nodes:
  - { id: brass_turn, label: "Brass key turned latch", group: left }
  - { id: whistle, label: "Plastic whistle blew", group: left }
  - { id: lock_open, label: "Cabinet lock clicked open", group: right }
  - { id: wind_gust, label: "Window breeze blew banner", group: left }
  - { id: banner_flap, label: "Banner fluttered", group: right }
solution:
  - { from: brass_turn, to: lock_open }
  - { from: wind_gust, to: banner_flap }
traps:
  "whistle->lock_open": I5-T1
  "whistle->banner_flap": I5-T2
wrongEdgeTrap: I5-T1
hints:
  - "Sound from a whistle does not turn a brass lock."
  - "Pair Wind breeze with Banner fluttered."
:::
@on trap I5-T1
WATSON: Pure timing trick! A whistle did not turn the lock.
@on trap I5-T2
WATSON: Trace what physically pushed the banner!
@on correct
WATSON: You split coincidence apart from physical causes!
@end

::: interact choose cabinet-rule
pattern: E1-P1
assesses: [E1.R1.a]
prompt: "Pick the rule proven by the cabinet locks, plus its supporting clue."
options:
  - { id: r_key, text: "Brass locks open only with the matching brass key." }
  - { id: r_whistle, text: "Whistles pop padlocks open every afternoon." }
answer: r_key
validSupportClues: [K1]
traps: { r_whistle: E1-T1 }
wrongClueTrap: E1-T2
hints:
  - "Have other padlocks opened when someone whistled?"
  - "Attach Clue K1 which states the lock rule."
:::
@on trap E1-T1
WATSON: Other locks stayed shut during gym whistles — rule broken!
@on trap E1-T2
WATSON: Clue K0 describes Hasty's whistle coincidence. Pick Clue K1!
@on correct
@clue K2
WATSON: Now prove who opened the trophy cabinet with the key!
@end

## Who opened the cabinet? {beat: prove}
::: accuse opener
question: "Who had the Brass Key to unlock the trophy case?"
confidence: true
:::
@on wrong
WATSON: Check who holds the Brass Key and attach Clue K1!
@on correct
@enter MEI right pose:happy
MEI: Prof. Lim asked me to dust our science trophy inside!
@end

## Casebook {beat: name}
@give casebook
@card I5

## Try it at home {beat: carry}
@carry "When A happens right before B, ask: could A physically cause B, or is it luck?"
