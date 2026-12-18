# Detective Conan — Pillar 2: Deductive Elimination & Logic

**Unit guides D1–D6 · version 1 · 17 Dec 2026**
Companion to the *Detective Conan — Logic & Reasoning Curriculum* doc and `content/registries/curriculum.yaml`. Language: English.

---

## Pillar overview

| Unit | Kid name | Formal name | Opens | Casebook 1 case |
|---|---|---|---|---|
| D1 | Rule out | Process of elimination | R1 | 1 & 2 |
| D2 | All, some, none | Categorical groups & syllogisms | R1 | 3 Badges Only |
| D3 | Order and time | Temporal ordering & alibi windows | R1 | 5 The Late Snack Trolley |
| D4 | If–then rules | Conditional reasoning & valid moves | R1 | 6 The Feather Rule |
| D5 | Truth and lies | Contradiction & supposing a claim true | R1 | 7 Three Witnesses |
| D6 | Grids and cases | Multi-clue logic grids & case splitting | R1 | 4 The Cockpit Key |
| D7 | Chained rules | Hypothetical syllogism | R2 | Rank 2 preview |

---

## D1 Rule out

### Objectives & Patterns
| ID | Rank | The player can… |
|---|---|---|
| D1.R1.a | R1 | Cross out impossible suspects using verified clues until one remains |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D1-T1 | Kept ruled-out suspect | Leaves a passenger on the board even though a clue rules out their destination |
| D1-T2 | Crossed out valid suspect | Eliminates a suspect when no clue contradicts them |

### Patterns
| ID | Name | Component |
|---|---|---|
| D1-P1 | Suspect elimination | `eliminate@1` |

---

## D2 All, some, none

### Objectives
| ID | Rank | The player can… |
|---|---|---|
| D2.R1.a | R1 | Reason about all, some, and none using group circles and badges |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D2-T1 | Swapped "all A are B" backwards | Assumes everyone wearing a badge is flight crew |
| D2-T2 | Confused "some" with "all" | Treats "some passengers checked bags" as "every passenger checked bags" |

### Patterns
| ID | Name | Component |
|---|---|---|
| D2-P1 | Group circle placement | `venn@1` |

---

## D3 Order and time

### Objectives
| ID | Rank | The player can… |
|---|---|---|
| D3.R1.a | R1 | Order witness events on a timeline and rule out anyone with an alibi |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D3-T1 | Reversed before/after order | Places an arrival after an event that clearly happened later |
| D3-T2 | Ignored alibi time window | Accuses someone who was already somewhere else during the window |

### Patterns
| ID | Name | Component |
|---|---|---|
| D3-P1 | Event timeline & window | `timeline@1` |

---

## D4 If–then rules

### Objectives
| ID | Rank | The player can… |
|---|---|---|
| D4.R1.a | R1 | Use the two safe if-then moves and spot backwards traps |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D4-T1 | Ran if-then rule backwards | Sees Q happened and jumps to P without checking whether another cause works |
| D4-T2 | Denied the antecedent | Assumes not-P automatically forces not-Q when another path can cause Q |

### Patterns
| ID | Name | Component |
|---|---|---|
| D4-P1 | Safe move vs backwards trap | `classify@1` |

---

## D5 Truth and lies

### Objectives
| ID | Rank | The player can… |
|---|---|---|
| D5.R1.a | R1 | Suppose one statement true and check whether all clues stay consistent |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D5-T1 | Missed clashing witness statement | Picks a claim that directly contradicts another accepted statement |
| D5-T2 | Picked story contradicting known clue | Accepts a witness account that violates a verified clue |

### Patterns
| ID | Name | Component |
|---|---|---|
| D5-P1 | Suppose-true clash check | `suppose@1` |

---

## D6 Grids and cases

### Objectives
| ID | Rank | The player can… |
|---|---|---|
| D6.R1.a | R1 | Combine several clues on a suspect-trait grid to solve multi-item matches |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D6-T1 | Left conflicting ticks in same row or column | Ticks two items in the same person's row or column |
| D6-T2 | Missed forced elimination in grid | Leaves impossible trait pairings ticked after a row or column locks in |

### Patterns
| ID | Name | Component |
|---|---|---|
| D6-P1 | Suspect-trait deduction grid | `grid@1` |

---

## D7 Chained rules

### Objectives
| ID | Rank | The player can… |
|---|---|---|
| D7.R2.a | R2 | Chain two if-then rules safely without reversing arrows or skipping links |

### Traps
| Tag | Trap | Example of the wrong answer |
|---|---|---|
| D7-T1 | Reversed rule chain | Jumps backward from an end effect through an if-then chain |
| D7-T2 | Skipped middle link | Connects start to end while ignoring the connecting rule |

### Patterns
| ID | Name | Component |
|---|---|---|
| D7-P1 | Chained rule match | `choose@1` |
