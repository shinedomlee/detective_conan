# Detective Conan — Pillar 1: Foundation

**Unit guides F1–F4 · version 1 · 13 Dec 2026**
Companion to the *Detective Conan — Logic & Reasoning Curriculum* doc. Language: English. The wording rules in F3 apply to English only; a Chinese edition would need its own version of F3.

---

## How to use this guide

**Who reads it.** Three readers, in this order of priority:

1. **Case authors** (human or AI), who turn a unit into case scripts. Sections 6–8 of each unit are written for them.
2. **The parent playing Watson**, who needs the prompts in section 10 and the traps in section 5.
3. **The engine designer**, who needs the pattern list and the script hooks in section 7 to decide what the H5 engine must be able to render.

**Same ten sections for every unit, in every pillar guide,** followed by a short research note:

| # | Section | What it gives the case author |
|---|---|---|
| 1 | Big idea | One sentence for the child, one for the adult |
| 2 | Why it matters | What goes wrong in a case, and in life, without it |
| 3 | Objectives by rank | Can-do statements with IDs, R1–R4 |
| 4 | Words to teach | Kid term ↔ formal term |
| 5 | Traps | Typical mistakes, each with a tag ID that wrong answers carry |
| 6 | Teaching beats | What Watson models, what the casebook card says |
| 7 | Case patterns | Reusable puzzle templates, with the data each one needs from a script |
| 8 | Example cases | One full Rank 1 sketch, one line per higher rank |
| 9 | Real-life bridges | How the move is used outside the game |
| 10 | Mastery and Watson prompts | Evidence of mastery, quick check items, questions a parent asks |

**IDs are permanent.** Unit `F1`; objective `F1.R1.a`; trap `F1-T1`; pattern `F1-P1`. Case scripts reference these IDs, and the engine logs trap tags. New items get new numbers; existing numbers are never reused or renumbered.

**The standard case arc.** Every case, in every pillar, runs the same six beats. The unit guides only fill in what is specific to each unit.

1. **Hook.** Inspector Hasty, a comic rival detective, makes the unit's main mistake out loud and accuses the wrong person. The player is invited to do better.
2. **Model.** Watson does the move once, on one item, thinking aloud.
3. **Try.** The player applies the pattern. A wrong answer triggers feedback written for its trap tag, not a generic "try again".
4. **Prove.** The player attaches the clues that justify the conclusion (principle 2 of the curriculum).
5. **Name.** The casebook card appears: kid name, formal name, a one-line rule and one example.
6. **Carry.** One real-life bridge prompt ("Try this at school…") closes the case.

Inspector Hasty gives every trap a face, which suits a player who likes funny stories. The rule for authors: Hasty's mistake is always shown to fail on screen, so the game never leaves a wrong move standing.

**The clue-language convention (all pillars).** Everyday English uses some logical words loosely. Every case script uses them in one fixed way, and the game teaches that way explicitly as "detective reading" (unit F3).

| Word | Detective reading | Authoring rule |
|---|---|---|
| some | At least one; possibly all | Write "only some" or "some but not all" when *not all* is meant |
| or | At least one; possibly both | Write "either … or …, but not both" when both are excluded |
| all / every | Every single one, no exceptions | Never pair with an ambiguous "not" ("All the passengers didn't board") except as a deliberate F3 puzzle |
| not all | At least one is not | Never as a synonym for "none" |
| only | Nothing else | Place "only" right next to the word it limits |
| at least / at most / exactly | As in maths | Prefer these to vague counts like "a few" |
| near, soon, about | Vague | Never decisive in a clue unless the case is about pinning vagueness down |

---

## Pillar overview

The foundation holds the moves made *before* any inference: separating data from conclusions, sorting data into groups, reading each claim exactly, and knowing what a clue can and cannot prove. When these are weak, every later pillar fails for reasons that look like "bad logic" but are really sloppy inputs.

| Unit | Kid name | Formal name | Opens | Feeds into | Casebook 1 case |
|---|---|---|---|---|---|
| F1 | See vs think | Observation vs inference; source of knowledge | R1 | I5, E1, C2, C4 | 1 The Lost Boarding Pass |
| F2 | Sort and group | Classification; sets; part and whole | R1 | D1, D2, D6 | 2 The Wrong Suitcase |
| F3 | Precise words | Quantifiers, connectives, negation | R1 | D2, D4, C3 | 3 Badges Only |
| F4 | Needed vs enough | Necessary vs sufficient conditions | R1 | D4, E2, I4 | 4 The Cockpit Key |

Teach them in this order. F1 is the habit every case relies on, F2 makes the suspect lists manageable, F3 makes the clues exact, and F4 is the first unit where a clue can feel convincing without proving anything.

---

## F1 See vs think

### 1. Big idea

- **For the child:** "What I saw is a fact. What I think it means is an idea I still have to check."
- **For the adult:** Keep three things apart: what was perceived (observation), what someone reported (testimony), and what was concluded (inference). Track where each claim comes from.

The point is **not** "observation good, inference bad". Detectives live on inference. The point is that an inference must be labelled and checked, never smuggled in as something seen.

### 2. Why it matters

- **In a case.** Most false accusations start when someone reports a conclusion as a sighting: "I saw him steal it" usually means "I saw him near the bag".
- **In life.** Comprehension questions that ask "true, false or not stated"; science write-ups that separate observation from conclusion; rumours in the playground; headlines that state a conclusion the article doesn't support.

### 3. Objectives by rank

| ID | Rank | The player can… |
|---|---|---|
| F1.R1.a | R1 | Tag short, single-clause sentences as *Saw it*, *Heard it* or *Thinks it* |
| F1.R1.b | R1 | Split a sentence that mixes a sighting with a conclusion ("I saw the thief run" → saw someone run; thinks it was the thief) |
| F1.R1.c | R1 | Answer "How do you know?" with "I saw it", "I was told" or "I worked it out from…", and accept a worked-out answer when its steps are shown |
| F1.R2.a | R2 | Rewrite a mixed statement as separate observation and inference |
| F1.R2.b | R2 | Strip loaded words ("sneaky", "obviously", "clearly guilty") and say what was actually observed |
| F1.R2.c | R2 | Trace a short chain of hearsay (A told B, B told the player) |
| F1.R3.a | R3 | Find inferences hidden inside reports ("the window was forced" is inferred from scratches) |
| F1.R3.b | R3 | Rate how far an inference goes beyond its observation: a small step or a big leap |
| F1.R4.a | R4 | Audit expert reports and news articles: what was measured, what is interpretation, what is the writer's framing |
| F1.R4.b | R4 | Explain how expectations shape what people notice in the first place (bridge to C4) |

### 4. Words to teach

| Kid term | Formal term |
|---|---|
| Saw it | Observation |
| Heard it | Testimony; hearsay when it is second-hand |
| Thinks it | Inference; claim |
| A leap | Inferential gap |
| A loaded word | Emotive or loaded language |

### 5. Traps

| Tag | Trap | Example of the wrong answer |
|---|---|---|
| F1-T1 | Inference dressed as sighting | Accepts "I saw him take it" as an observation when the witness only saw him near the bag |
| F1-T2 | Distrusting all inference | Throws out a correctly worked-out conclusion as "just a guess" |
| F1-T3 | Hearsay counted as seen | Treats "my friend saw it" as the speaker's own sighting |
| F1-T4 | Loaded word taken as fact | Records "the sneaky man" as if "sneaky" had been observed |
| F1-T5 | Own notes contaminated | Writes "suspect was in the garden" in the notebook when only mud on shoes was seen |

F1-T2 matters as much as F1-T1. A child who learns that every inference is suspect becomes a worse detective, not a better one.

### 6. Teaching beats

- **Hook.** Inspector Hasty reads a witness statement aloud, treats every sentence as fact (F1-T1) and arrests the wrong passenger.
- **Watson models.** "She says she *saw* a boy in a red cap. That's a Saw. Then she says he *must* have dropped the pass. Nobody saw him drop it. That's a Thinks."
- **Casebook card.** **See vs Think** (formal name: observation vs inference). *Write down what was seen. Mark every "thinks" — then check it.* Example: "Mud on his shoes" is seen; "He was in the garden" is thought.

### 7. Case patterns

| ID | Pattern | What the player does | Data the script supplies |
|---|---|---|---|
| F1-P1 | Statement tagging | Tags each sentence of a statement *Saw / Heard / Thinks* | Sentences; the correct tag for each; the trap tag for each wrong tag |
| F1-P2 | Sentence splitter | Drags a divider to cut a mixed sentence into its seen part and its thought part | The sentence; the correct split point; the tag for each part |
| F1-P3 | Notebook audit | Finds notes in a sidekick's notebook that record a guess as a fact, then fixes them | Notes; which are contaminated; the corrected wording |
| F1-P4 | Scene vs story | Looks at a picture of the scene, then marks each line of a witness story *Shown*, *Contradicted* or *Not shown* | Scene image; claims; the correct mark for each |

F1-P4 is the "true, false, not stated" format from school comprehension in detective clothing. Use it often: *Not shown* is the third option children most often forget.

Illustrative script fragment for F1-P1. This only shows the kind of data the engine needs; the real schema comes later.

```yaml
pattern: F1-P1
units: [F1]
witness: Captain Bumble
sentences:
  - text: "I saw a boy in a red cap at Gate 7."
    answer: saw
  - text: "He must have dropped his boarding pass."
    answer: thinks
    wrong:
      saw: F1-T1
  - text: "The cleaner told me she found a pass under seat 12."
    answer: heard
    wrong:
      saw: F1-T3
```

### 8. Example cases

**R1 full sketch: Case 1, The Lost Boarding Pass (F1, D1).**

- **Setup.** A boarding pass turns up under seat 12 at Gate 7. Three passengers have lost theirs, and the flight boards in ten minutes.
- **Hook.** Inspector Hasty hears Captain Bumble (a forgetful pilot) say "it belongs to the boy in the red cap" and hands it over. The boy's name doesn't match.
- **Try (F1-P1).** The player tags Captain Bumble's six sentences:
    1. "I saw a boy in a red cap at Gate 7." → *Saw*
    2. "He must have dropped his boarding pass." → *Thinks*
    3. "The cleaner told me she found a pass under seat 12." → *Heard*
    4. "I saw that the pass is for the Tokyo flight." → *Saw*
    5. "The gate agent said the Tokyo flight boards at 10:30." → *Heard*
    6. "So it belongs to the boy in the red cap." → *Thinks*
- **Prove (D1).** Using only the *Saw* and *Heard* lines plus the three passengers' flight cards, the player crosses out the two passengers who are not flying to Tokyo.
- **Name.** The See vs Think card.
- **Carry.** "Next time a friend tells you something surprising, ask: did you see it, or did someone tell you?"

**Higher ranks, one line each.**

- **R2.** A shop owner's statement is full of loaded words ("that shifty teenager"); the player rewrites it as plain observations before deciding whom to question.
- **R3.** A security guard's report says the window "was forced"; the player finds the scratch marks the claim rests on and checks whether they could have another cause.
- **R4.** A newspaper story about the case mixes police statements, a neighbour's opinion and the reporter's framing; the player marks each and rates the headline.

### 9. Real-life bridges

- **School.** Comprehension questions with *true / false / not stated*; science practicals that ask for an observation, then a conclusion.
- **News.** Pick a headline, then find the one sentence in the article that reports something actually seen or measured.
- **Home and playground.** "Did you see it, or did someone tell you?" whenever a dramatic story arrives.

### 10. Mastery and Watson prompts

**Mastery evidence.** Beyond the curriculum's general rule (three cases, two settings, a correct clue chain, no hints, one solve a week later), F1 counts as mastered when the player splits a mixed statement **without being asked to**, in a case whose main unit is something else.

**Quick check items, outside the game (answers in brackets).**

1. "Sam says: 'Mei ate the last cookie — there are crumbs on her shirt.' What did Sam see? What did he work out?" (Saw: crumbs on her shirt. Worked out: she ate the cookie.)
2. "Is 'The pavement is wet, so it rained' a *Saw* or a *Thinks*? What else could have made it wet?" (A *Thinks*. A hose, a cleaner, a spilled drink.)

**Watson prompts for a parent.** "What did you actually see?" · "Which part is your *thinks*?" · "Who told them that?" · "Is that a small step or a big leap?"

### Research notes

Children start to understand that inference is a way of knowing at around age 6 (Sodian & Wimmer, 1987), and some understanding appears earlier when the premises are salient (Keenan, Ruffman & Olson, 1994). A 9-year-old therefore has the capacity. What F1 builds is the **habit** of labelling sources, plus the judgement not to throw good inferences away (F1-T2).

---

## F2 Sort and group

### 1. Big idea

- **For the child:** "Everything belongs to lots of groups at once. Sorting by the right feature makes the suspect list shrink."
- **For the adult:** Classification by attributes; sets and their overlaps, unions and complements; part–whole (class inclusion) relations; picking the attribute that matters.

### 2. Why it matters

- **In a case.** Clues usually narrow the field by traits ("tall *and* left-handed", "not crew"). A player who can hold two traits at once can use clues that a one-trait sorter has to ignore.
- **In life.** Venn diagrams and sorting tasks in maths; classifying living things in science; working out which train or bus line serves two places at once.

### 3. Objectives by rank

| ID | Rank | The player can… |
|---|---|---|
| F2.R1.a | R1 | Sort by one trait, then by two traits at once |
| F2.R1.b | R1 | Place items in a two-circle diagram: both, only A, only B, neither |
| F2.R1.c | R1 | Answer part–whole questions correctly ("more passengers in red caps, or more passengers?") |
| F2.R1.d | R1 | Choose which trait splits a group most usefully |
| F2.R2.a | R2 | Use three circles and the region *outside* a circle (NOT: "passengers who are not crew") |
| F2.R2.b | R2 | Read an empty region in a complete list as "nobody" |
| F2.R3.a | R3 | Handle nested groups (all pilots are crew; all crew are staff) and draw them correctly |
| F2.R3.b | R3 | Fill a trait-by-trait table (matrix) and infer a missing cell |
| F2.R3.c | R3 | Tell relevant traits from distracting ones |
| F2.R4.a | R4 | Use set notation (∩, ∪, complement) and answer population queries |
| F2.R4.b | R4 | Spot when the categories in data overlap or leave gaps (survey options, school statistics) |

### 4. Words to teach

| Kid term | Formal term |
|---|---|
| Group | Set; class |
| Feature | Attribute; trait |
| Both circles | Intersection (AND) |
| Either circle | Union (OR) |
| Outside the circle | Complement (NOT) |
| Part and whole | Subset; class inclusion |

### 5. Traps

| Tag | Trap | Example of the wrong answer |
|---|---|---|
| F2-T1 | One trait only | Clue says "tall and left-handed"; player picks the tall suspect who is right-handed |
| F2-T2 | One group per item | Puts a red-capped pilot in the "pilots" circle and refuses to put him in "red caps" too |
| F2-T3 | Part compared with part | Asked "more red caps or more passengers?", compares red caps with blue caps |
| F2-T4 | Empty read as unknown | Treats an empty region of a complete list as "can't tell" instead of "nobody" |
| F2-T5 | Irrelevant trait | Sorts by shirt colour when every clue is about shoes |

### 6. Teaching beats

- **Hook.** Inspector Hasty grabs the first blue suitcase he sees (F2-T1). The owner's suitcase was blue *with a ribbon*.
- **Watson models.** "Let's draw two circles: Blue, and Ribbon. This suitcase is blue but has no ribbon, so it goes in Blue only. We want the middle."
- **Casebook card.** **Sort and Group** (formal name: sets and classification). *A thing can be in many groups. "And" means the overlap.* Example: "blue AND ribbon" lives where the two circles meet.

### 7. Case patterns

| ID | Pattern | What the player does | Data the script supplies |
|---|---|---|---|
| F2-P1 | Trait sorter | Drags cards into a two- or three-circle diagram | Entities with traits; circle definitions; the correct region for each entity |
| F2-P2 | Filter board | Applies clues one by one; ruled-out cards flip face down | Entities with traits; clues written as trait conditions; their order |
| F2-P3 | Best splitter | Picks the trait that splits a group most evenly | Entities with traits; candidate traits; the best one |
| F2-P4 | Matrix gap | Fills the missing cell of a trait-by-trait table | Row and column traits; the cells shown; the missing item |
| F2-P5 | Part or whole | Answers "more X or more Y?" about nested groups | The groups; their sizes; the correct answer |

F2-P2 is the bridge into D1 (elimination). F2-P3 grows into E3 (decisive questions) at higher ranks.

### 8. Example cases

**R1 full sketch: Case 2, The Wrong Suitcase (F2, D1).**

- **Setup.** Six suitcases on the belt. Each has a colour (blue or green), a ribbon or no ribbon, and an airline sticker (Kopi Air or Kaya Jet, both made up).
- **Hook.** Inspector Hasty takes a blue suitcase without a ribbon. Out pour someone else's swimming goggles.
- **Try (F2-P1).** The player drags the six suitcases into two circles, Blue and Ribbon. Two land in the middle.
- **Prove (F2-P2, D1).** A third clue arrives: "It's not a Kaya Jet bag." One of the two middle suitcases is ruled out. The player attaches all three clues to the claim.
- **Name.** The Sort and Group card.
- **Carry.** "At home, sort your socks two ways at once: by colour and by length. Which ones sit in the middle?"

**Higher ranks, one line each.**

- **R2.** Three circles (crew, carrying a bag, seen at Gate 7) plus a "NOT crew" clue; an empty region proves one rumour false.
- **R3.** Nested groups: every pilot is crew, but not every crew member is a pilot. The player catches a witness who reasons backwards.
- **R4.** A table of 200 passengers by route and ticket class; the player answers set queries and notices that two categories overlap.

### 9. Real-life bridges

- **School.** Venn diagrams in maths; classifying living things in science.
- **Getting around.** Which bus or train lines serve both home and school? That's the overlap.
- **Shopping.** "Cheap AND healthy" snacks sit in the overlap; "cheap OR healthy" covers both circles.

### 10. Mastery and Watson prompts

**Mastery evidence.** The player uses a two-trait clue correctly in a case where no circles are drawn, sorting in their head or in the notebook.

**Quick check items (answers in brackets).**

1. "In a class, 10 children have a dog and 6 have a cat; 3 have both. How many have a dog but no cat?" (7.)
2. "Are there more animals or more dogs in a pet shop with 8 dogs and 5 cats?" (More animals: 13.)

**Watson prompts.** "Which two groups is it in?" · "What does 'and' do here — overlap or both circles?" · "Which feature actually helps?"

### Research notes

In Piaget's classic studies, children under about 7–8 failed class-inclusion problems while older children solved them easily (Inhelder & Piaget, 1964). Later work showed that the wording of the question and the materials strongly affect performance, so development is less step-like than Piaget claimed. For the game this means two things. Part–whole questions are fair at Rank 1, but they must be phrased plainly and shown with pictures. When a child fails one, check the wording before concluding the child can't do it.

---

## F3 Precise words

### 1. Big idea

- **For the child:** "Tiny words like *all*, *some*, *not* and *or* change what a sentence says. Read clues like a lawyer."
- **For the adult:** The logical meaning of quantifiers (all, some, none, not all, only, at least, exactly), connectives (and, or, not) and the scope of negation. Also the difference between what a sentence *states* and what it *suggests* in conversation.

### 2. Why it matters

- **In a case.** "Some of the crew had keys" and "not all of the crew had keys" lead to different suspects. A suspect who says "I didn't eat *all* the cookies" has just admitted something.
- **In life.** Maths word problems ("at least", "only"); school rules and signs; adverts ("up to 50% off"); terms and conditions later on.

The clue-language convention in *How to use this guide* is this unit turned into authoring rules: what F3 teaches the player, every script obeys.

### 3. Objectives by rank

| ID | Rank | The player can… |
|---|---|---|
| F3.R1.a | R1 | Judge picture statements with *all*, *some*, *none* and *not all* as true or false |
| F3.R1.b | R1 | Tell *and* from *or* in a clue, reading *or* as "at least one" |
| F3.R1.c | R1 | Notice *not* and *only* and say what they change |
| F3.R2.a | R2 | Tell "not all" from "none", and inclusive "or" from "either … or, not both" |
| F3.R2.b | R2 | Use *at least*, *at most* and *exactly* correctly |
| F3.R2.c | R2 | Rewrite an ambiguous "not" sentence in two clear versions |
| F3.R3.a | R3 | Separate what a sentence states from what it suggests ("some" suggests, but doesn't state, "not all") |
| F3.R3.b | R3 | Pin down vague words (near, soon, many) by asking for numbers or limits |
| F3.R3.c | R3 | Read two-quantifier sentences ("every suspect was seen by someone" vs "someone saw every suspect") |
| F3.R4.a | R4 | Translate clues into logical notation (∀, ∃, ¬, ∧, ∨) and back |
| F3.R4.b | R4 | Find loopholes and ambiguity in real rules, terms and conditions, and official statements |

### 4. Words to teach

| Kid term | Formal term |
|---|---|
| Detective reading | Literal (semantic) meaning |
| What it hints | Implicature |
| At least one | Existential quantifier ("some") |
| Every single one | Universal quantifier ("all") |
| And / or / not | Conjunction / disjunction / negation |
| A loophole | Literally true but misleading statement |

### 5. Traps

| Tag | Trap | Example of the wrong answer |
|---|---|---|
| F3-T1 | "Some" read as "not all" | Concludes from "some crew have keys" that at least one crew member has no key |
| F3-T2 | "Or" read as "and" | Rejects "the thief took the watch or the ring" when only the ring was taken |
| F3-T3 | "Not all" read as "none" | Hears "not all crew have keys" as "no crew have keys" |
| F3-T4 | Scope slip | Misreads which part of the sentence the "not" applies to |
| F3-T5 | Limit word ignored | Skips "only", "exactly" or "at least" |
| F3-T6 | Vague taken as exact | Treats "near the gate" as "at the gate" |
| F3-T7 | "All" read as "most" | Hears "all crew wear badges" as "crew usually wear badges" and lets a badge-less man count as crew |

### 6. Teaching beats

- **Hook.** Inspector Hasty reads "All crew wear badges", sees a man without one and decides he must be crew who forgot his badge (F3-T7).
- **Watson models.** "*All* means every single one, no exceptions. If every crew member wears a badge, someone with no badge can't be crew. The clue tells us who he *isn't*."
- **Casebook card.** **Precise Words** (formal name: quantifiers and connectives). *In detective reading, "some" means at least one, maybe all, and "or" means at least one, maybe both.* Example: "Some planes are late" is still true when every plane is late.

### 7. Case patterns

| ID | Pattern | What the player does | Data the script supplies |
|---|---|---|---|
| F3-P1 | Picture truth judge | Marks statements about a picture *True* or *False* under detective reading | Scene; statements; truth values |
| F3-P2 | Sign twins | Two signs that look alike; the player picks which scenes each one rules out | Two sign texts; scenes; which scenes each excludes |
| F3-P3 | Fix the clue | Chooses the precise rewording of a vague or ambiguous witness sentence | The original; candidate rewordings; the correct one; a trap tag per wrong one |
| F3-P4 | The loophole | Spots what a literally true but sly statement gives away ("I didn't eat *all* the cookies") | Statement; what it states; what it hints; what it gives away |

F3-P4 is the funniest pattern in the pillar and should appear often at Rank 1. It also teaches F3.R3.a early, informally.

### 8. Example cases

**R1 full sketch: Case 3, Badges Only (F3, D2).**

- **Setup.** The crew lounge sign reads "Only crew may enter. All crew wear badges." Someone who isn't crew has sneaked in to raid the snacks. Four people are inside, all wearing caps.
- **Hook.** Hasty decides the man without a badge is crew who forgot it, and questions the badge-wearers instead (section 6).
- **Try (F3-P1).** Six picture statements to judge, including "Some people in the lounge wear caps" (true, even though all of them do; F3-T1) and "Not all of them wear badges" (true, and it doesn't mean none do; F3-T3).
- **Prove (D2).** Every crew member wears a badge; this man has none; so he isn't crew. The player attaches the sign and the picture as proof.
- **Name.** The Precise Words card.
- **Carry.** "Find a sign at school or on the MRT with *all*, *only* or *not*. What exactly does it forbid?"

**Higher ranks, one line each.**

- **R2.** A rule says "Either a pass or an ID, not both, is needed." Another says "A pass or an ID is needed." The player works out which suspect the difference clears.
- **R3.** A witness says "Some of the money is missing." The player asks whether that rules out all of it being missing, then pins down "around nine o'clock" to a time window.
- **R4.** The player translates five clues into notation, finds the two that contradict each other, and spots a loophole in the airport's lost-property policy.

### 9. Real-life bridges

- **School.** Maths word problems with *at least*, *only* and *exactly*; multiple-choice questions with "not" in the stem.
- **Adverts.** "Up to 50% off": what is the *least* discount it promises?
- **Arguments at home.** "You said I could have a sweet *or* ice cream." Did that mean one, or possibly both?

### 10. Mastery and Watson prompts

**Mastery evidence.** The player catches a quantifier or "or" error made by a character in a case where F3 isn't the main unit.

**Quick check items (answers in brackets).**

1. "Every child in the picture wears a hat. Is 'Some children wear hats' true?" (Yes, in detective reading.)
2. "The rule says 'Not all students may leave early.' Can anyone leave early?" (Maybe. The rule only says at least one student can't.)

**Watson prompts.** "Read it again slowly — which little word matters?" · "Is that what it *says*, or what it *hints*?" · "Does 'or' allow both here?"

### Research notes

Children are often "more logical than adults" with *some*. In Noveck's study, 89% of 7- and 8-year-olds accepted "Some giraffes have long necks", which most adults reject as misleading (Noveck, 2001). Later studies show the effect depends heavily on how the task is set up (Guasti et al., 2005). Children sometimes read *or* as *and* (Singh et al., 2016). Two design consequences follow. First, a 9-year-old's natural reading of *some* already matches detective reading, so the game should name and protect it rather than "correct" it. Second, F3-T2 (*or* as *and*) should be expected and caught with explicit feedback.

---

## F4 Needed vs enough

### 1. Big idea

- **For the child:** "*Needed* means it couldn't happen without it. *Enough* means having it settles it. A key is needed to open the locked door, but having a key doesn't prove you opened it."
- **For the adult:** Necessary vs sufficient conditions. If P then Q: P is sufficient for Q, and Q is necessary for P. Several necessary conditions can be jointly sufficient.

### 2. Why it matters

- **In a case.** This is the core error behind false accusations: having the means or the chance is treated as proof ("he had the key, so he did it"). Its mirror image clears suspects. Someone who lacks a needed condition, such as the key, the time or the height, can't be guilty.
- **In life.** "You need to revise to pass, but revising isn't enough on its own"; entry rules ("must be 12 *and* 1.4 m tall"); adverts that say "all you need".

### 3. Objectives by rank

| ID | Rank | The player can… |
|---|---|---|
| F4.R1.a | R1 | For any clue, answer two questions: *Could it have happened without this?* and *Does this alone settle it?* |
| F4.R1.b | R1 | Stamp clues *Allows it* (needed, not enough), *Proves it* (enough) or *Rules out* (a needed thing is missing) in concrete physical scenes |
| F4.R1.c | R1 | Clear a suspect who lacks something that was needed |
| F4.R2.a | R2 | Tell when several needed conditions together (key, code, being there) are enough, and when they still aren't |
| F4.R2.b | R2 | Use means, motive and opportunity as three needed conditions, none of them enough alone |
| F4.R3.a | R3 | Translate between needed/enough and if–then ("If you got in, you had the key" = the key was needed) |
| F4.R3.b | R3 | Handle "if and only if" (both needed and enough) in written rules |
| F4.R3.c | R3 | Spot claims that blur the two ("X is all you need") |
| F4.R4.a | R4 | Use the formal terms precisely, including necessary-and-sufficient definitions |
| F4.R4.b | R4 | Treat a cause as one part of a set of conditions that is enough only together (bridge to E2) |

### 4. Words to teach

| Kid term | Formal term |
|---|---|
| Needed | Necessary condition |
| Enough | Sufficient condition |
| Allows it | Necessary but not sufficient |
| Proves it | Sufficient |
| Needed and enough | Necessary and sufficient; "if and only if" |
| Means, motive, chance | Means, motive, opportunity |

### 5. Traps

| Tag | Trap | Example of the wrong answer |
|---|---|---|
| F4-T1 | Needed taken as enough | "He had the key, so he opened the door" |
| F4-T2 | Enough taken as needed | "The code opens the door, so whoever got in must have known the code" — forgetting the key also works |
| F4-T3 | Missing need ignored | Keeps suspecting someone who was in another terminal at the time |
| F4-T4 | One part taken as the whole set | Treats one of three jointly needed conditions as enough |

### 6. Teaching beats

- **Hook.** Inspector Hasty finds out the co-pilot has a cockpit key and declares the case closed (F4-T1).
- **Watson models.** "Could anyone open the cockpit without a key? No, so the key was *needed*. But three people have keys. Does having one settle it? No. It only *allows* it."
- **Casebook card.** **Needed vs Enough** (formal name: necessary vs sufficient). *Needed: can't happen without it. Enough: having it settles it. Most clues only allow; few prove.* Example: a ticket is needed to board, but holding a ticket doesn't prove you boarded.

### 7. Case patterns

| ID | Pattern | What the player does | Data the script supplies |
|---|---|---|---|
| F4-P1 | Lock-and-Key check | Stamps each clue about a suspect *Allows it*, *Proves it*, *Rules out* or *Doesn't matter* | Clues; suspects; the correct stamp; a trap tag per wrong stamp |
| F4-P2 | Recipe for the crime | Lists everything the crime needed (key, time window, reach the top shelf), then checks each suspect | Requirements; suspects and what each has; the expected list of cleared suspects |
| F4-P3 | "All you need" | Spots claims and adverts that pass off a needed thing as enough (R3+) | Claims; the correct verdict for each |

F4-P2 is the strongest Rank 1 pattern: it turns "needed" into a checklist, and missing items clear people. That gives the backward if–then move (D4 at Rank 2) a concrete first form.

### 8. Example cases

**R1 full sketch: Case 4, The Cockpit Key (F4).**

- **Setup.** Someone left a funny drawing on the captain's seat in a locked cockpit. A key is needed to get in, and three people have one.
- **Hook.** Hasty accuses the co-pilot because she has a key.
- **Try (F4-P1).** The player stamps five clues. "The co-pilot has a key" → *Allows it*. "The engineer was in the hangar from 8:30 to 10:00, on camera" → *Rules out*. "The purser had crayons in her bag" → *Allows it*. "The captain likes drawing" → *Doesn't matter* (no drawing skill was needed).
- **Prove (F4-P2).** The crime's recipe needs three things: a key, being at the cockpit between 9:00 and 9:15, and crayons. Of the three key-holders, only the purser has all three; each of the others is missing something needed. Since one of the key-holders did it, it must be her. The player attaches the clues that rule out the other two. Having all three needed things wasn't enough on its own; the short suspect list made it enough.
- **Name.** The Needed vs Enough card.
- **Carry.** "What do you *need* to get onto a plane? Is any one of those things *enough*?"

**Higher ranks, one line each.**

- **R2.** Means, motive and opportunity for four suspects; two have all three, so the player has to find a further clue rather than stop.
- **R3.** Airport rules written with "if", "only if" and "if and only if"; the player works out which rule makes a suspect's alibi impossible.
- **R4.** A news report says a factor "caused" an outcome; the player shows it was one needed part of a set that was only enough together.

### 9. Real-life bridges

- **School.** "What do you *need* to do to get full marks? Is doing that *enough*?"
- **Rules.** Theme-park ride limits (age *and* height): each is needed, neither is enough alone.
- **Adverts.** "This is all you need": needed, enough, or neither?

### 10. Mastery and Watson prompts

**Mastery evidence.** In a later case, the player refuses to accuse a suspect on means alone and asks for the missing piece — without Watson prompting.

**Quick check items (answers in brackets).**

1. "To bake a cake you need flour. If you have flour, will you definitely bake a cake?" (No. Flour is needed, not enough.)
2. "Only people with tickets can board. Ali boarded. What do you know about Ali? Mei has a ticket. Did Mei board?" (Ali has a ticket. Can't tell about Mei.)

**Watson prompts.** "Could it have happened without that?" · "Does that settle it, or only allow it?" · "What's still missing from the recipe?"

### Research notes

Children's understanding of *if* develops slowly. Third graders mostly read "if p then q" as if it meant "p and q", sixth graders as "p if and only if q", and only ninth graders mostly in the full conditional way (Barrouillet & Lecas, 1999). A 9-year-old in Grade 3–4 will therefore often hear needed-vs-enough sentences as "both happen together" or as two-way rules. The design response is to teach F4 at Rank 1 **without if–then wording**: concrete objects (key, ticket, ladder), the two questions in F4.R1.a, and the *Allows it / Proves it* stamps. If–then is linked to needed/enough only at Rank 3 (F4.R3.a), after D4 has done its groundwork.

---

## References

1. Barrouillet, P., & Lecas, J.-F. (1999). Mental models in conditional reasoning and working memory. *Thinking & Reasoning, 5*(4), 289–302. https://doi.org/10.1080/135467899393940
2. Guasti, M. T., Chierchia, G., Crain, S., Foppolo, F., Gualmini, A., & Meroni, L. (2005). Why children and adults sometimes (but not always) compute implicatures. *Language and Cognitive Processes, 20*(5), 667–696.
3. Inhelder, B., & Piaget, J. (1964). *The early growth of logic in the child: Classification and seriation*. Routledge & Kegan Paul.
4. Keenan, T., Ruffman, T., & Olson, D. R. (1994). When do children begin to understand logical inference as a source of knowledge? *Cognitive Development, 9*(3), 331–353. https://doi.org/10.1016/0885-2014(94)90010-8
5. Noveck, I. A. (2001). When children are more logical than adults: Experimental investigations of scalar implicature. *Cognition, 78*(2), 165–188.
6. Singh, R., Wexler, K., Astle-Rahim, A., Kamawar, D., & Fox, D. (2016). Children interpret disjunction as conjunction: Consequences for theories of implicature and child development. *Natural Language Semantics, 24*(4). https://doi.org/10.1007/s11050-016-9126-3
7. Sodian, B., & Wimmer, H. (1987). Children's understanding of inference as a source of knowledge. *Child Development, 58*(2), 424–433. https://doi.org/10.2307/1130519
