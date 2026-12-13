# Case Brief: CB1-01 — The Lost Boarding Pass

- **Case ID:** `CB1-01`
- **Title:** The Lost Boarding Pass
- **Casebook & Order:** `CB1`, Order `1`
- **Rank:** `R1`
- **Setting:** `airport`
- **Primary Unit & Objective(s):** `F1` (`F1.R1.a`)
- **Supporting Unit & Objective(s):** `D1` (`D1.R1.a`)
- **Patterns Used:** `F1-P1`, `D1-P1`
- **Estimated Playtime:** `12 minutes`
- **Cast:** `watson`, `hasty`, `bumble`, `ali`, `mei`, `raj`

## Comic Premise & 6-Beat Arc
1. **Hook:** Captain Bumble says she saw a boy in a red cap at Gate 7 and guesses he must have dropped the pass. Inspector Hasty immediately hands it to Ali (red cap), whose name doesn't match.
2. **Model:** Watson demos item 2 ("He must have dropped his boarding pass." -> `thinks`) and locks it.
3. **Try:** Player sorts all 6 sentences from `Pillar1_Foundation.md`. Fresh items test `F1-T1` (item 6: "So it belongs to the boy in the red cap.") and `F1-T3` (items 3 & 5: cleaner / gate agent hearsay).
4. **Prove:** `K1` (`owner.flight = 'Tokyo'`) + `K2` (`reveals: people.flight`) uniquely prove `owner = mei`.
5. **Name:** Award `@card F1` (See vs Think).
6. **Carry:** "When someone tells you something surprising, ask: did you see it, or did someone tell you?"
