# Detective Conan — Technical Plan (Release 1: M0–M4)

**Status:** Ready for review & approval  
**Scope:** Full Release 1 architecture (`M0`–`M4`) with implementation-ready specifications for **M0 (Spec & Dry Run)** and **M1 (Vertical Slice — Case 1 end-to-end)**, plus clean architectural blueprints for **M2–M4**.  
**Source Documents:**
- [Detective Conan — PRD: Case Scripts and H5 Engine](https://docs.google.com/document/d/1QSod439R8z5hmoUeZDuH1kytZnI-tkLn6909of2mSXw/edit)
- [Detective Konan — Logic & Reasoning Curriculum](https://docs.google.com/document/d/1FxbiDUXac2xUwdSfRDsdt799c6qLinOLCjgNK6hbPkY/edit)
- [Pillar1_Foundation.md](file:///Users/shineli/Library/CloudStorage/GoogleDrive-skyline0623@gmail.com/My%20Drive/My%20Repos/DetectiveConan/Pillar1_Foundation.md)

---

## 1. Goal & Locked Design Decisions

The goal is to build an offline-first, data-driven detective reasoning game for Chris (age 9, scaling later to 18) where **authoring a new case is a writing job, never an engineering job** (`G2`), and **no logically broken or unfair case can ever ship** (`G3`).

The system comprises three tightly coupled parts sharing one TypeScript type system:
1. **The Casefile (`.case.md`) & Curriculum Registry (`curriculum.yaml`)**: Human- and LLM-authorable Markdown scripts bound to permanent curriculum IDs.
2. **The Compiler (`casec`)**: Runs in CLI, CI, and the browser (live preview); validates schemas, enforces the 6-beat arc, solves the case's epistemic world model, computes all minimal proof sets, and emits deterministic **Case Programs (`.case.json`)**.
3. **The H5 Engine**: A lightweight React 19 + TypeScript PWA targeting iPad Safari that runs Case Programs through a pure deterministic Step VM, mounts reusable interaction components, enforces rank-level teaching policies, and logs structured mastery telemetry locally in IndexedDB.

### Locked Decisions (from Alignment Interview & PRD)

| Area | Locked Decision | Architectural Impact |
| :--- | :--- | :--- |
| **Curriculum Source of Truth** | **PRD + `Pillar1_Foundation.md` (5 pillars, 25 units incl. `F4`, 3 casebooks / 19 story cases)** | `curriculum.yaml` is data-driven across pillars `F`, `D`, `E`, `I`, `C`; M0 seeds `F1–F4` + `D1` needed for Case 1, and future pillar guides drop in with zero compiler code changes. |
| **Primary Target Device** | **iPad Safari (landscape-first Home-Screen PWA)** | Requires Add-to-Home-Screen onboarding (`NF-05`), `navigator.storage.persist()`, JSON save export (`EN-17`), iOS `speechSynthesis` unlock/queueing, and Pointer + 2-tap touch controls (`PC-03`). |
| **Hosting & Delivery** | **Private static site** (Cloudflare Pages / GitHub Pages) | Static packs (`pack.json` + SHA-256 hashes per `NF-09`) precached via Workbox (`vite-plugin-pwa`); zero runtime backend, zero runtime LLM calls. |
| **Frontend & Monorepo Stack** | **React 19 + Vite + TypeScript**, `pnpm` workspaces, **Zod v4** (`z.toJSONSchema()`), `idb`, Vitest, Playwright | Single TypeScript/Zod source of truth across CLI compiler, in-browser preview, and runtime engine; zero `eval`/`new Function` CSP issues; well within the **300 KB gzipped** budget (`NF-03`). |
| **Trap Coverage (`CC-05`)** | **Pattern-level default trap matrices in `curriculum.yaml`** with per-item overrides | Keeps Casefiles clean for humans & AI while enforcing 100% trap coverage at compile time; errors only when an option has neither an item override nor a pattern default. |
| **`@demo` Semantics** | **2-pass resolution; `@demo` pre-fills & locks the demoed item in `Try`** | Prevents trivial repetition; `CC-11` catches unreachable `@on trap` branches, ensuring `Try` genuinely tests traps on fresh items (Case 1 uses `Pillar1_Foundation.md`'s 6-sentence statement). |
| **M2–M4 PRD Defaults** | English-only (all copy in string tables for future Chinese), flat vector SVG cast after M1 placeholders, browser Web Speech TTS, Watson mode on by default in M3, scripted-only runtime | Keeps Release 1 lean and offline; preserves clean seams for i18n (`NF-10`), themes (`EN-21`), and recorded audio later. |

> [!WARNING]
> **Repository Location — Avoid Google Drive for `.git` & `node_modules`**  
> The current workspace (`.../GoogleDrive-.../My Drive/My Repos/DetectiveConan`) is inside a Google Drive–synced directory on macOS and is not yet a Git repository. Storing `.git/` and `pnpm`'s symlinked `node_modules/` inside Google Drive routinely causes `.git/index.lock` races, sync thrashing, and broken symlinks.  
> **Recommendation:** Initialize the Git/`pnpm` code repository in a local non-synced path (e.g., `~/Repos/detective-conan`) and keep high-level Google Docs / exported planning snapshots synced to Drive.

> [!IMPORTANT]
> **Documentation Consistency (Rule 5)**  
> [Detective Konan — Logic & Reasoning Curriculum](https://docs.google.com/document/d/1FxbiDUXac2xUwdSfRDsdt799c6qLinOLCjgNK6hbPkY/edit) still describes the older 23-unit / 12-case Casebook 1 structure, whereas the PRD and `Pillar1_Foundation.md` use the 5-pillar / 25-unit / 19-case Release 1 model. Plan a short reconciliation pass on the Curriculum doc during M0 so all reference docs agree with `curriculum.yaml`.

---

## 2. System Architecture & Monorepo Layout

### End-to-End Pipeline

```mermaid
flowchart LR
    subgraph Author["Author Time (Human + Claude)"]
        Guides["Unit Guides (*.md)"] --> Reg["Curriculum Registry (curriculum.yaml)"]
        Casefile["Casefile (.case.md)"]
        Templates["Side-Case Templates (M2)"]
    end

    subgraph Build["Build Time — casec (CLI, CI & Browser Preview)"]
        Parse["1. Parser & 2-Pass AST"]
        Validate["2. Registry & Zod Schema Check"]
        Solve["3. Epistemic Backtracking Solver & Proof Sets"]
        Flow["4. CFG Fair-Play, Reachability & Linter"]
        Emit["5. Deterministic JSON Emitter & Pack Hasher"]
        Parse --> Validate --> Solve --> Flow --> Emit
    end

    subgraph Runtime["Play Time — H5 Engine (iPad Safari PWA, Offline)"]
        Loader["L1: Pack Loader & SHA-256 Verifier"]
        VM["L2: Pure Deterministic Step VM"]
        Stage["L3: Stage, Read-Aloud & Persistent Tools"]
        Host["L4: Component Host (Classify / Eliminate / Accuse)"]
        Services["L5: Teaching Policy, Event Log, Mastery & IndexedDB"]
        Loader --> VM
        VM --> Stage
        VM --> Host
        VM --> Services
        Host --> VM
    end

    Reg --> Validate
    Casefile --> Parse
    Templates --> Parse
    Emit -->|"Case Program (.case.json) + pack.json"| Loader
    Services -.->|"Playtest logs & CSV export"| Author
```

### Clean Separation of Pure Logic vs. I/O (Architectural Invariant)

Every package strictly enforces separation between **orchestration**, **pure deterministic data transformations**, and **I/O adapters** (enabling TDD, mock injection, VM replay, and running `casec` directly in the browser without Node polyfills):

- **Pure / Zero-I/O Packages** (no `fs`, no `window`, no `indexedDB`, no `Date.now()` / `Math.random()` inside core transitions — clocks & storage injected via interfaces):
  - `packages/core`: Shared Zod v4 schemas, TypeScript domain types, Clue Logic AST types, Case Program v0.1 types, Teaching Policy configs, and safe expression evaluator.
  - `packages/compiler`: Pure `compileCasefile(source, registries, componentSchemas) -> CompileResult` pipeline (parser, 2-pass linker, epistemic solver, minimal proof-set finder, CFG analyzer, linter, deterministic emitter). A thin CLI wrapper (`packages/compiler/src/cli.ts`) handles Node filesystem I/O, watch mode, and pack SHA-256 hashing.
  - `packages/engine`: Pure Step VM (`reduceVM(state, action, program, policy, registry)`), proof-set verifier, mastery calculator, Reasoning Autopsy projector, and automated Bot Runner.
- **I/O & UI Adapter Packages** (all external effects hidden behind injectable ports):
  - `packages/adapters`: Concrete browser adapters + in-memory test doubles for `StoragePort` (`idb` IndexedDB), `SpeechPort` (iOS-safe Web Speech), `PackFetchPort` (`fetch` + `crypto.subtle` SHA-256), `ClockPort`, and `LoggerPort` (ring-buffered structured logger).
  - `packages/app`: React 19 PWA UI — Stage, Tools Bar (Clue Board, Notebook, Casebook), Component Host, Interaction Components, Debug Overlay, Casebook Map, and Parent View.

### Monorepo Directory Tree

```text
detective-conan/
├── pnpm-workspace.yaml
├── package.json                      # Root scripts: build, test, bench, compile:cases, ci
├── tsconfig.base.json                # Strict TS (noUncheckedIndexedAccess, exactOptionalPropertyTypes)
├── content/
│   ├── guides/
│   │   └── Pillar1_Foundation.md     # Unit guides (synced with registry by CI)
│   ├── registries/
│   │   ├── curriculum.yaml           # Pillars, units, objectives, traps, patterns, cards
│   │   ├── cast.yaml                 # Recurring characters, poses, TTS voice hints
│   │   └── settings.yaml             # Valid settings (airport, school, kitchen, ...)
│   ├── casebooks/
│   │   └── cb1-airport/
│   │       ├── casebook.yaml         # Casebook manifest & case ordering
│   │       └── cb1-01-lost-boarding-pass.case.md
│   ├── templates/                    # M2: Parameterized side-case templates
│   └── briefs/                       # AU-01: Case brief template & completed briefs
├── packages/
│   ├── core/                         # Zero-I/O schemas, types, expression eval, teaching policy
│   │   └── src/
│   │       ├── schemas/              # Zod v4 schemas: registry, caseProgram, componentResult, events
│   │       ├── policy/               # Rank teaching policies (R1 vs R2+)
│   │       ├── expr/                 # Safe if-condition & Clue Logic AST + evaluator
│   │       └── logging/              # Structured LoggerPort + RingBufferLogger
│   ├── compiler/                     # casec: browser-safe core + Node CLI
│   │   └── src/
│   │       ├── parser/               # Frontmatter + screenplay lexer/parser with line/col spans
│   │       ├── passes/               # Pass 1 collect, Pass 2 resolve @demo / refs / traps / beats
│   │       ├── solver/               # Epistemic backtracking solver & minimal proof-set enumerator
│   │       ├── analysis/             # CFG fair-play (CC-08), cant-tell (CC-09), reachability (CC-11)
│   │       ├── lint/                 # Clue-language convention & readability warnings (CC-12)
│   │       ├── emit/                 # Canonical deterministic Case Program & string table emitter
│   │       ├── report/               # Plain-language solver report & screenplay preview (M2)
│   │       ├── pack/                 # Pack bundler & SHA-256 manifest builder
│   │       └── cli.ts                # Node CLI entry (`casec compile`, `casec pack`, `casec watch`)
│   ├── engine/                       # Pure VM, proof checker, mastery engine, bot runner
│   │   └── src/
│   │       ├── vm/                   # VMState, reduceVM(), snapshot serialization, safe-label recovery
│   │       ├── assessment/           # Proof checker, event builder, mastery projector (M2), autopsy (M3)
│   │       └── bot/                  # Deterministic branch-covering playthrough bot
│   ├── adapters/                     # Injectable browser I/O + in-memory test mocks
│   │   └── src/
│   │       ├── storage/              # IndexedDB (idb) + MemoryStorage + JSON export/import
│   │       ├── speech/               # iPad Safari SpeechSynthesis adapter + MockSpeech
│   │       └── loader/               # Pack loader, SemVer check, Web Crypto SHA-256 verifier
│   └── app/                          # React 19 + Vite PWA
│       ├── vite.config.ts            # Vite + vite-plugin-pwa (Workbox) + bundle size check
│       └── src/
│           ├── shell/                # App shell, iPad A2HS gate, profile picker, break prompt
│           ├── stage/                # Background, 4-actor stage, dialogue box, placeholders
│           ├── tools/                # Persistent tools bar: ClueBoard, Notebook, Casebook
│           ├── host/                 # Component registry, ComponentHost, usePickOrDrag hook
│           ├── components/           # M1: classify, eliminate, accuse (M2/M3: venn, grid, ...)
│           ├── debug/                # EN-19 Debug overlay + M2 live browser compiler preview
│           └── parent/               # M2: PIN gate, mastery dashboard, top traps, carry prompts
├── tests/
│   └── e2e/                          # Playwright iPad/phone touch, a11y, offline & bot playthrough tests
└── docs/
    └── changelogs/                   # Per-branch changelog files (User Rule 7)
```

### Compressed Bundle Budget (`NF-03`: < 300 KB gzipped)

| Slice | Target Budget (gzipped) | Notes |
| :--- | :---: | :--- |
| React 19 + ReactDOM | ~52 KB | Standard production build |
| `packages/core` + Zod v4 runtime + `packages/engine` + `idb` | ~38 KB | Shared VM, policy, schemas, storage |
| `packages/app` shell + Stage + Tools + CSS | ~35 KB | CSS Modules + lightweight design tokens (no heavy UI kit) |
| Interaction Components (all 12 by M3, lazy-loaded per case) | ~60 KB total (~5–8 KB each) | Dynamic `import()` by component ID so M1 loads only ~18 KB |
| **Total Initial Load (M1–M3)** | **~145–185 KB** | **> 115 KB margin under 300 KB cap**; `packages/compiler` is excluded from player build and lazy-loaded only in Author Preview mode |

---

## 3. Data Contracts & M0 Specifications (Implementation-Ready)

### 3.1 Curriculum Registry (`curriculum.yaml`)

`curriculum.yaml` is the machine-readable authority validated by Zod v4 (`CurriculumRegistrySchema`). Every ID is permanent and append-only.

```yaml
schemaVersion: 1
pillars:
  - { id: F, name: Foundation, guide: content/guides/Pillar1_Foundation.md }
  - { id: D, name: Deduction, guide: content/guides/Pillar2_Deduction.md }
  - { id: E, name: Explanation, guide: content/guides/Pillar3_Explanation.md }
  - { id: I, name: Induction, guide: content/guides/Pillar4_Induction.md }
  - { id: C, name: Critical Thinking, guide: content/guides/Pillar5_CriticalThinking.md }

units:
  F1:
    pillar: F
    kidName: See vs think
    formalName: Observation vs inference; source of knowledge
    opensAt: R1
    card:
      rule: "Write down what was seen. Mark every 'thinks' — then check it."
      example: "'Mud on his shoes' is seen; 'He was in the garden' is thought."
    objectives:
      F1.R1.a: { rank: R1, text: "Tag short, single-clause sentences as Saw it, Heard it or Thinks it" }
      F1.R1.b: { rank: R1, text: "Split a sentence that mixes a sighting with a conclusion" }
      F1.R1.c: { rank: R1, text: "Answer 'How do you know?' with source and accept valid worked-out inference" }
    traps:
      F1-T1:
        name: Inference dressed as sighting
        defaultFeedback: "Did the witness actually see that happen, or did they work it out in their head?"
      F1-T2:
        name: Distrusting all inference
        defaultFeedback: "Hold on — if the witness directly saw or heard it, that part IS a fact, not a guess!"
      F1-T3:
        name: Hearsay counted as seen
        defaultFeedback: "Did this witness see it with their own eyes, or did someone else tell them?"
      F1-T4:
        name: Loaded word taken as fact
        defaultFeedback: "Is that word something you can see with a camera, or an opinion?"
      F1-T5:
        name: Own notes contaminated
        defaultFeedback: "Check the notebook — did we write down what we saw, or what we guessed?"
    patterns:
      F1-P1:
        name: Statement tagging
        component: classify@1
        defaults:
          variant: bins
          bins:
            - { id: saw, label: Saw it, icon: eye }
            - { id: heard, label: Heard it, icon: ear }
            - { id: thinks, label: Thinks it, icon: thought }
        # Pattern-level default trap matrix: [expectedAnswer][playerPicked] -> TrapId (CC-05)
        defaultTraps:
          saw:    { heard: F1-T3, thinks: F1-T2 }
          heard:  { saw: F1-T3,   thinks: F1-T2 }
          thinks: { saw: F1-T1,   heard: F1-T1 }
```

**Guide-to-Registry CI Sync Check:** A CI test (`curriculum-sync.test.ts`) parses markdown tables in `content/guides/*.md` for ID patterns (`F[1-4]\.R[1-4]\.[a-z]`, `F[1-4]-T\d+`, `F[1-4]-P\d+`) and asserts exact set equality with `curriculum.yaml`.

---

### 3.2 Casefile v0.1 Formal Grammar (`.case.md`)

A `.case.md` file consists of:
1. **YAML Frontmatter** delimited by `---` ... `---` (header metadata, `world`, `clues`).
2. **Screenplay Body** parsed line-by-line with exact `line` and `column` spans attached to every AST node (`CC-01`).

#### Body Grammar Summary

| Construct | Concrete Syntax | Compiler Semantics |
| :--- | :--- | :--- |
| **Scene / Beat** | `## <Title> {beat: hook\|model\|try\|prove\|name\|carry}` | Opens a scene; `CC-04` verifies all 6 beats appear in canonical order (`hook → model → try → prove → name → carry`) and every unit in `header.units` has ≥ 1 `Try` interaction (or Prove-linked assessment for a supporting unit like `D1`). |
| **Label** | `{#label_name}` | Declares jump target for `@goto` / `@if`. |
| **Dialogue** | `ACTOR_ID: text` | Validates `actor_id` (case-insensitive) against `header.cast`; emits `say`. Plain prose paragraphs emit `narrate`. |
| **Stage / Tool Directions** | `@scene <bg> [music:<id>]`, `@enter <ACTOR> <slot> [pose:<p>]`, `@exit <ACTOR>`, `@pose <ACTOR> <p>`, `@wait [<ms>]`, `@give <tool>`, `@clue <clueId>`, `@note <id> "<text>"` | Validates IDs against cast/clues/tools; records clue-reveal edges for CFG fair-play (`CC-08`). |
| **Demo** | `@demo <interactId> item <1-based-index>` | **Pass 2:** Looks up interaction `<interactId>`, validates index, emits `interact` with `mode: "demo"`, `demoItemIndex: n - 1`, and marks item `n - 1` in `<interactId>`'s `Play` config as `locked: true` (pre-filled). |
| **Interaction Block** | `::: interact <component> <id>` ... YAML ... `:::` | Merges pattern defaults from `curriculum.yaml`, validates merged config against the component's Zod v4 schema (`CC-02`), merges `defaultTraps` + item `traps` (`CC-05`), extracts text to string table (`CC-13`). |
| **Accusation Block** | `::: accuse <unknownId>` ... YAML ... `:::` | Validates `unknownId` against `world.unknown`; links precomputed `proofs[unknownId]` from solver (`CC-06`, `CC-07`). |
| **Choice Block** | `::: choice <id>` ... YAML options with `goto` ... `:::` | Emits `choice` instruction; validates all target labels. |
| **Outcome Handlers** | `@on correct` / `@on trap <TAG>` / `@on wrong` ... `@end` | Must immediately follow an `interact` or `accuse` block. Traps and `@on wrong` implicitly append `goto <interact_retry_label>` unless the branch ends in an explicit `@goto` or `@end_case`. |
| **Teaching / Control** | `@card <unitId>`, `@carry "<text>"`, `@checkpoint cant_tell_yet <unknownId>`, `@set <var> = <expr>`, `@if <expr> goto <label>`, `@goto <label>` | Emits `card.award`, `carry`, `checkpoint`, `set`, `if`, `goto`. |

#### 2-Pass Compilation Pipeline (`casec`)

1. **Pass 0 (Lex & Parse):** Parse YAML frontmatter (preserving YAML line offsets via `yaml` package `LineCounter`) + parse screenplay into `CasefileAST` with source spans. Collect **all** syntax errors rather than stopping at the first (`CC-01`).
2. **Pass 1 (Symbol Collection):** Index all scenes/beats, labels, clues, entities, unknowns, and `interact`/`accuse` blocks (enabling forward references like `@demo bumble-statement item 2` in `{beat: model}` referencing `bumble-statement` in `{beat: try}`).
3. **Pass 2 (Semantic Resolution & Validation):**
   - Resolve `units`, `assesses`, `cast`, `setting`, `clues`, `labels`, `traps`, `patterns` (`CC-03`).
   - Expand pattern defaults (`bins`, `defaultTraps`) and validate every interaction block with its component's Zod v4 schema (`CC-02`).
   - Resolve `@demo` forward links and inject `lockedItemIndices` into the target `Try` interaction.
   - Verify 100% trap coverage (`CC-05`): every wrong answer option resolves to a valid `TrapId` with either a case-level `@on trap` line or a registry `defaultFeedback`.
   - Enforce 6-beat ordering and unit coverage (`CC-04`).
4. **Pass 3 (Epistemic Solver & Minimal Proof Sets):** Run Clue Logic solver (`CC-06`, `CC-07`, `CC-10`).
5. **Pass 4 (CFG Dataflow & Lint):** Compute `mustRevealed` / `mayRevealed` clue sets at every instruction; verify fair play (`CC-08`), "can't tell yet" (`CC-09`), reachability & dead-trap checks (`CC-11`), and clue-language/readability warnings (`CC-12`).
6. **Pass 5 (Deterministic Emit):** Extract all player-facing copy into stable string-table keys (`CC-13`), canonicalize JSON key order (`CC-17`), and emit `.case.json` + optional solver report (`CC-14`).

---

### 3.3 Clue Logic v0.1 & Epistemic Backtracking Solver (`CC-06`–`CC-10`)

#### Clue Logic v0.1 Grammar (EBNF)

```ebnf
expr       := implies_e ;
implies_e  := or_e ( "implies" implies_e )? ;
or_e       := and_e ( "or" and_e )* ;
and_e      := not_e ( "and" not_e )* ;
not_e      := "not" not_e | atom ;
atom       := "(" expr ")"
            | term ( "=" | "!=" | "<" | "<=" | ">" | ">=" ) term
            | term "in" "[" list_lit "]"
            | term "in" time_lit ".." time_lit
            | term ( "before" | "after" ) term ;
term       := "count" "(" ident "where" expr ")"
            | ident ( "." ident )?
            | string_lit | number_lit | time_lit | bool_lit ;
```

#### Epistemic Visibility Model (Why `{K1, K2}` Is Required, Not `{K1}` Alone)

A naive logic solver that reads the full entity table directly would falsely conclude `K1` (`owner.flight = 'Tokyo'`) alone proves `owner = mei`, forgetting that the player cannot know who is on the Tokyo flight until `K2` (`reveals: people.flight`) is revealed.

To model **what the player actually knows** under any clue subset $S \subseteq \text{Clues}$:
1. Let $R(S) = \text{world.shown} \cup \bigcup_{k \in S} k.\text{reveals}$ be the set of revealed `(collection, attr)` or `(entity, attr)` pairs.
2. Construct the **attribute domain** $D_{c,a}$ for each collection $c$ and attribute $a$: all values present across entities in $c$, **plus a fresh sentinel value** `__UNREVEALED_OTHER__` (preventing accidental closed-world inference when an attribute is unrevealed).
3. An assignment $\alpha$ maps each unknown $u$ to a candidate in its `one_of` collection.
4. An assignment $\alpha$ is **epistemically consistent** with clue subset $S$ iff **there exists** a completion of all unrevealed attributes $(c, a) \notin R(S)$ from $D_{c,a}$ (while revealed attributes $(c, a) \in R(S)$ stay fixed to their true world values) under which every truthful clue in $S$ evaluates to `true`.
   - For Rank 1–2 cases (≤ 6 entities, ≤ 4 attributes per clue), evaluate each clue via lazy domain backtracking over only the unrevealed attributes actually referenced by clues in $S$ (typically 1–16 states).
   - **Soundness (`CC-06`, `CC-10`):** Under full world truth, every clue with `truthful !== false` must evaluate to `true` for `world.truth`; every clue with `truthful === false` must evaluate to `false`.
   - **Uniqueness (`CC-06`):** Under all clues revealed on the path to an accusation, `consistentAssignments(S)` must equal `[world.truth]` (cardinality = 1).

#### Minimal Proof-Set Enumeration (`CC-07`)

Given truthful clues $T$ (typically $|T| \le 12$ at Ranks 1–2) and target unknown $u$:
1. Run **breadth-first subset search** over $T$ by increasing cardinality $m = 1, 2, \dots, |T|$.
2. Maintain `proofSets: Set<ClueId>[]`.
3. Before testing subset $S$, **prune** if any already-found proof set $P \in \text{proofSets}$ satisfies $P \subseteq S$ (since $S$ is not minimal).
4. If `consistentAssignments(S, target=u)` contains **only** `world.truth[u]`, record $S$ in `proofSets`.
5. Enforce a hard search-node budget (20,000 solver evaluations) emitting a clear diagnostic if exceeded, behind a clean `SolverPort` interface so a WASM SAT/CSP solver can plug in at Rank 3–4 without changing compiler callers.

---

### 3.4 Case Program v0.1 Schema & Determinism (`CC-13`, `CC-17`, `NF-11`)

```typescript
// packages/core/src/schemas/caseProgram.ts (validated via Zod v4)
export interface CaseProgramV1 {
  formatVersion: "0.1";
  header: {
    id: string;                          // e.g., "CB1-01"
    version: string;                     // semver e.g., "1.0.0" (EN-05 save compat)
    titleKey: string;                    // string table key
    casebook: string;
    order: number;
    rank: "R1" | "R2" | "R3" | "R4";
    setting: string;
    units: string[];
    assesses: string[];
    minutes: number;
    language: string;                    // "en"
    languageBound: boolean;              // true for F3 cases
  };
  requires: {
    engine: string;                      // semver range e.g., "^0.1.0"
    components: Record<string, number>;  // e.g., { classify: 1, eliminate: 1, accuse: 1 }
    tools: ("notebook" | "clueBoard" | "casebook")[];
  };
  resources: {
    cast: string[];
    scenes: string[];
    art: string[];
    audio: string[];
  };
  world?: CompiledWorld;
  proofs: Record<string, {
    answer: string;
    sets: string[][];                    // canonically sorted minimal clue-ID arrays
  }>;
  entry: number;                         // 0
  labels: Record<string, number>;
  program: Instruction[];                // flat step array (v0.1 instruction set)
  strings: Record<string, string>;       // deterministic keys: "s.cb1-01.hook.001"
  sourceMap: Record<number, { file: string; line: number; beat: Beat }>;
}
```

**Byte-for-Byte Determinism (`CC-17`):**
- All map keys (`strings`, `labels`, `proofs`, `requires.components`) are recursively sorted lexicographically before `JSON.stringify(program, null, 2) + "\n"`.
- Zero timestamps, zero host paths, zero non-deterministic IDs in `.case.json`.
- Pack builder generates `pack.json` with SHA-256 hex digests for every `.case.json` and static asset (`NF-09`).

---

## 4. H5 Engine Architecture (M1 Implementation-Ready)

### Runtime Loop & Data Flow

```mermaid
sequenceDiagram
    participant Player
    participant UI as Stage and ComponentHost
    participant VM as Pure Step VM
    participant Policy as Teaching Policy R1
    participant Store as StoragePort IndexedDB
    participant TTS as SpeechPort iPad TTS

    VM->>UI: Emit current Instruction (interact classify@1)
    UI->>TTS: Read prompt aloud (if readAloud enabled)
    Player->>UI: Tap-pick or Drag items, tap Submit
    UI->>VM: Dispatch SUBMIT_INTERACTION(InteractionResult)
    VM->>Policy: Evaluate result (correct / traps / hint ladder)
    Policy-->>VM: Decision (route to trap feedback, offer hint, or advance)
    VM->>Store: Atomic tx: append EventLog + save VMSnapshot
    Store-->>VM: Persisted
    VM->>UI: Render next Instruction (Watson trap feedback or clue.add)
```

### Layer 1: Pack Loader & Integrity Verifier (`EN-01`, `EN-02`, `NF-09`)

- Loads `pack.json` from relative static URL (cached offline by Workbox).
- Verifies `formatVersion === "0.1"`, checks `requires.engine`, verifies every required `component@major` exists in the local Component Registry before entering Step 0; otherwise shows a clear refusal card (`EN-01`) rather than running halfway.
- Computes SHA-256 via `crypto.subtle.digest("SHA-256", bytes)` against `pack.json` before parsing any Case Program (`NF-09`).
- Preloads lazy component chunks and scene art (`EN-02` in M2); any missing/failed art renders a clean labelled vector placeholder card (`EN-12`) so Case 1 plays immediately without waiting on art.

### Layer 2: Pure Deterministic Step VM (`EN-03`, `EN-04`, `EN-20`, `NF-11`)

The VM is a **pure state reducer** (`reduceVM(state, action, program, policy, registry) -> { state, effects }`), making unit testing, deterministic replay (`EN-07`), and bot playthroughs fast and repeatable.

```typescript
export interface VMSnapshot {
  schemaVersion: 1;
  profileId: string;
  caseId: string;
  caseVersion: string;
  pc: number;                             // current step index
  callStack: number[];                    // return addresses for call/return
  vars: Record<string, string | number | boolean>;
  lastResult: InteractionResult | null;
  stage: {
    sceneId: string | null;
    actors: Record<string, { slot: StageSlot; pose: string }>;
  };
  tools: {
    unlocked: ("notebook" | "clueBoard" | "casebook")[];
    clues: string[];                      // revealed clue IDs (ordered)
    notes: { id: string; textKey: string; fixed?: boolean }[];
  };
  interactionState: {
    stepId: string;
    attempts: number;
    hintsUsed: number;                    // 0..3
    draft: unknown;                       // preserves player's placed items across retry & tablet sleep
    workedIndices: number[];              // items auto-solved by level-3 hint
  } | null;
  reputationStars: number;                // starts at 3 in R1
  completed: boolean;
  safeReturnPc: number;                   // updated on every scene/beat boundary (EN-20)
}
```

**Key VM Guarantees:**
- **Resume-Exact (`EN-04`):** Every step transition AND every debounced interaction draft change persists `VMSnapshot` to IndexedDB. If iPad Safari suspends or reloads mid-puzzle, the exact step, Clue Board, Notebook, hint level, and partially sorted items restore intact.
- **Retry Preservation (`L_retry`):** When a trap triggers (`@on trap F1-T1` → `feedback` → `goto L_retry`), `interactionState.draft` keeps the player's previous answers (highlighting wrong items at R1 per teaching policy) while incrementing `attempts`.
- **Safe Expression Evaluator:** `if` conditions (`last.status == 'correct'`, `'F1-T1' in last.traps`, comparisons, `and`/`or`/`not`) run on a small recursive-descent AST evaluator — zero `eval` or `Function()`.
- **Error Isolation (`EN-20`):** React ErrorBoundary + VM try/catch logs an `engine_error` event, shows a friendly Watson recovery card, and jumps to `safeReturnPc` or next beat scene.

### Layer 3: Stage, Read-Aloud & Persistent Tools (`EN-08`, `EN-09`, `EN-11`, `NF-01`, `NF-06`)

- **Landscape-First iPad Layout (`NF-01`):**
  - CSS Grid with `100dvh` and `env(safe-area-inset-*)` so Safari bars and the iPad home indicator never clip controls; responsive fallback for desktop and phone portrait.
  - Top bar: Case title, current Beat indicator, Read-Aloud toggle, Text Size toggle (`S/M/L`), Persistent Tools triggers (**Clue Board** with badge count, **Notebook**, **Casebook**), and hidden Author Debug trigger.
  - Main viewport: Stage (scene art or labelled placeholder + up to 4 character portraits with pose transitions) transitions smoothly into split-screen or overlay mode when an Interaction Component activates (Clue Board drawer remains openable at any moment).
  - Bottom dialogue bar: Speaker badge, readable large-type dialogue (2–3 short lines at R1), tap-to-advance / tap-to-skip typewriter animation.
- **iPad Safari Read-Aloud Adapter (`EN-09`):**
  - Unlocks `window.speechSynthesis` via a silent zero-length utterance inside the first user tap handler (required on iOS Safari).
  - Executes `cancel()` + micro-delay (`30 ms`) before `speak()` to avoid iOS Safari's silent-drop bug on rapid advances.
  - Ranks available English voices (`en-SG` / `en-GB` / `en-US`, preferring local enhanced voices); exposes a `SpeakButton` icon on every puzzle card and clue card.

### Layer 4: Component Host & M1 Interaction Components (`PC-01`–`PC-08`)

#### Uniform Component Contract (`PC-01`, `PC-02`)

```typescript
import { z } from "zod";

export interface ComponentDefinition<TSchema extends z.ZodType> {
  id: string;                                // e.g., "classify"
  version: number;                           // e.g., 1 -> "classify@1"
  configSchema: TSchema;                     // single source of truth; z.toJSONSchema() for tooling
  Component: React.FC<ComponentHostProps<z.infer<TSchema>>>;
  /** Pure solver helper used by automated bot playthroughs (CC-11) */
  botSolve: (config: z.infer<TSchema>, strategy: "correct" | { trap: string }) => InteractionResult;
}

export interface ComponentHostProps<TConfig> {
  config: TConfig;
  mode: "play" | "demo" | "review";
  demoItemIndex?: number;
  lockedItems?: { index: number; answer: string }[];
  initialDraft?: unknown;
  hintLevel: 0 | 1 | 2 | 3;                  // 3 = trigger worked item (PC-04)
  hintText?: string;
  reviewPayload?: { playerAnswer: unknown; correctAnswer: unknown }; // M3
  resolveText: (key: string) => string;
  speak: (text: string) => void;
  onDraftChange: (draft: unknown) => void;
  onSubmit: (result: InteractionResult) => void;
}
```

#### Shared Dual-Input Hook: `usePickOrDrag` (`PC-03`, `PC-07`, `NF-06`)

- Every draggable item sets `touch-action: none`, `user-select: none`, and ≥ `48×48px` hit targets.
- **Tap-to-pick, tap-to-place:** Tap an item (selected ring + icon + `aria-pressed`) → tap destination bin/slot. Works seamlessly on touch, mouse, and keyboard (`Enter`/`Space`).
- **Pointer Drag:** Pointer move > 8px activates a floating GPU-accelerated (`transform: translate3d`) drag ghost with drop-zone hit-testing (`document.elementsFromPoint`). Releasing inside a valid bin places the item; releasing outside snaps back cleanly.
- **No color-only encoding (`NF-06`):** Every bin, stamp, source badge, and wrong-item mark pairs color with an SVG icon and text label.

#### The 3 M1 Components

1. **`classify@1`** (*Case 1 `F1-P1`*, plus `F1-P3`, `F1-P4`, `F3-P1`, `F3-P2`, `F4-P1`, `F4-P3`, `D4`, `C3`):
   - **Variants:** `bins` (drag/tap cards into 2–4 labelled bins) and `stamps` (tap stamp buttons per card, e.g., `Allows it` / `Proves it` / `Rules out`).
   - **Demo Mode (`PC-05`):** Animated pointer hand moves from `items[demoItemIndex]` to its target bin, highlights the match, and completes.
   - **Locked Items:** Pre-filled demo items display a subtle "Watson's example" lock badge while the player solves remaining items.
   - **Batch Check (`TA-01`):** Submitting evaluates all unlocked items together, collects triggered `TrapId`s in item order, marks wrong items at R1, and emits `InteractionResult`.
   - **Level-3 Hint (`PC-04`):** Animates and locks the first remaining wrong/unplaced item as a worked example.
2. **`eliminate@1`** (*Case 1 `D1`*, plus `F2-P2`):
   - Displays suspect/entity cards showing **currently revealed attributes** from `world` (`shown` + revealed clues).
   - Player taps cards to cross out / restore until surviving suspect(s) remain, then submits. Level-3 hint crosses out one ruled-out suspect with explanation.
3. **`accuse@1`** (*Every Prove beat + `C5`/`M1`*):
   - Step A: Pick answer for `unknown` (or `"Can't tell yet"` when `allowCantTell: true` in M2+).
   - Step B: Attach supporting clue cards directly from the Clue Board (`Justify, don't guess`).
   - Step C: Pick confidence (`Guess` / `Think` / `Sure`).
   - **Rank 1 Watson Gate (`TA-04`) & Proof Check (`TA-05`):**
     - Compares `attachedClues` against precomputed `program.proofs[unknown].sets`:
       - Answer matches `truth` AND some proof set $P \in \text{sets}$ satisfies $P \subseteq \text{attachedClues}$ → `proofStatus = "proved"`, `status = "correct"`.
       - Answer matches `truth` BUT no proof set is satisfied → `proofStatus = "right_unproved"`. At Rank 1, **Watson intercepts before finalizing** (*"Wait — how do you know it's Mei? Which clues rule out the others?"*) so the player can attach missing clues (`TA-04`).
       - Answer does not match `truth` → `proofStatus = "wrong"`, `status = "wrong"`, costs 1 reputation star (`TA-08`).

### Layer 5: Teaching Policy, Event Log, Storage & Debug Overlay

- **Teaching Policy (`TA-01`):** Pure rank-keyed config table in `packages/core/src/policy/teachingPolicy.ts`:
  - `R1`: `showWrongItems: true`, `hintOfferAfterWrongs: 1`, `watsonProofCheckBeforeAccuse: true`, `wrongAccuseStarCost: 1`, `masteryCriteria: { minSolves: 3, minSettings: 2, requireProved: true, maxHints: 0, maxRetries: 1, minSpacingDays: 7 }`.
  - `R2+`: `showWrongItems: false` (count only), `hintOfferAfterWrongs: null` (on request only), `watsonProofCheckBeforeAccuse: false`, `wrongAccuseStarCost: 2`.
- **IndexedDB Schema (`packages/adapters/src/storage/db.ts`, via `idb`):**
  - DB `detective-conan-db` (version 1):
    - `profiles` (`keyPath: "id"`): `{ id, name, avatar, rank, createdAt, settings }`
    - `snapshots` (`keyPath: ["profileId", "caseId"]`): `VMSnapshot`
    - `events` (`keyPath: "eventId"`, indexes: `byProfile`, `byCase`, `byTimestamp`): append-only `PlayEvent` records (`EN-06`)
    - `cards` (`keyPath: ["profileId", "unitId"]`): `{ profileId, unitId, earnedAt, caseId }`
    - `carryQueue` (`keyPath: "id"`, index: `byProfile`): `{ id, profileId, caseId, textKey, shownAt, discussed }`
    - `meta` (`keyPath: "key"`): `{ key: "parentPinHash" | "schemaVersion" | ... }`
  - **iPad Storage Safety (`NF-05`, `EN-17`):** On first iPad Safari visit when not standalone, show a non-blocking parent setup card explaining *Share → Add to Home Screen* so progress lives in the Home Screen Web App container (immune to 7-day Safari ITP eviction). Call `navigator.storage?.persist?.()` silently on startup. Provide 1-tap JSON Export/Import of all stores with versioned schema validation.
- **Sustainable Logging (`LoggerPort`, User Rule 9):**
  - Domain learning telemetry writes strictly to `events` store (bounded, ~20–40 events per 12-minute case).
  - Diagnostic logs (`fatal`, `error`, `warn`, `info`) write to a capped in-memory ring buffer (last 500 entries) exportable from Debug Overlay / Parent View — zero noisy per-frame logging and zero unbounded IndexedDB growth.
- **Author Debug Overlay (`EN-19`):**
  - Activated via `?debug=1` or 5-tap on the app version badge.
  - Displays current `pc`, `sourceMap[pc]` (`cb1-01.case.md:52`), `vars`, revealed clues, `lastResult`, label jumper dropdown, "Replay last interaction" button, and ring-buffer log viewer.

---

## 5. M2–M4 Architectural Blueprints

Everything in M0/M1 is designed so M2–M4 plug in cleanly with zero breaking refactors:

### M2 — Casebook 1 (Cases 1–8) & Parent Experience
- **+5 Interaction Components** (same `ComponentDefinition` contract, lazy-loaded):
  - `venn@1`: SVG 2- and 3-circle region geometry with point-in-region detection + tap-to-place region buttons (`F2-P1`, `D2`).
  - `segment@1`: Token-boundary tap/drag splitter & span highlighter (`F1-P2`).
  - `timeline@1`: Ordered slot rail + time-window band overlay (`D3`).
  - `grid@1`: Suspect × attribute tick/cross matrix with row/column auto-cross helpers (`F2-P4`, `F4-P2`, `D6`).
  - `suppose@1`: "Assume statement X is true" toggle highlighting clashing witness statements (`D5`, `D6`).
- **Compiler Completion (`CC-08`–`CC-12`, `CC-14`–`CC-16`):**
  - CFG fair-play & reachability pass (`CC-08`, `CC-09`, `CC-11`), untruthful clue verifier (`CC-10`).
  - English clue-language & readability linter (`CC-12`): warns on ambiguous `"all ... not"`, vague words (`near`, `soon`, `about`) in logical clues, sentence length > 16 words at R1, and reading grade.
  - Plain-language solver report (`CC-14`), Vite watch-mode live browser preview (`CC-15`), and YAML side-case template expander (`CC-16`, `AU-06`) that compiles and verifies every generated variant.
- **Mastery Engine & Parent View (`TA-08`–`TA-10`, `PV-01`–`PV-06`, `EN-13`–`EN-18`):**
  - Pure `computeMastery(events, registry)` projector evaluating the 5-part mastery rule (3 solves, ≥ 2 settings, proved chain, 0 hints, ≥ 7 days gap) plus unit-specific transfer signals (`unprompted_use` tags in non-primary cases).
  - Casebook Map (`EN-13`), End-of-case Break Suggestion (`EN-14`), Multi-profile switcher + salted SHA-256 4-digit Parent PIN (`EN-15`, `PV-01`), Parent Dashboard (unit status, top 3 traps over 14 days, weekly carry prompts, case history, settings).
  - Workbox PWA offline precaching (`vite-plugin-pwa`, `registerType: 'autoUpdate'`, `globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}']`) + flat vector SVG character cast.

### M3 — Rank 1 Complete (Cases 9–19), Autopsy & Co-Play
- **+4 Interaction Components:** `choose@1` (option + supporting clue), `link@1` (SVG causal/rule arrows), `probe@1` (controlled-variable test bench for `C2`/`I1`), `meter@1` (likelihood/calibration slider).
- **Event-Log Replay & Reasoning Autopsy (`EN-07`, `PC-06`, `TA-11`):** Reconstructs every step deterministically from `events` + `.case.json`, renders components in `mode: "review"`, and classifies clues as *used in proof*, *ignored*, or *over-relied*.
- **Watson Co-Play Mode (`PV-07`):** Default-on toggle for new profiles; displays parent cue cards + `"Clear"` / `"Needs work"` spoken-explanation buttons logged to `events`.
- **Before/After Reasoning Check & Calibration (`TA-12`, `TA-13`, `PV-08`):** Non-story check pack compiled as a special assessment Case Program (reusing the same components) + CSV event export for taught-vs-untaught unit comparison.

### M4 — Scale-Up & Automated Authoring Loop
- **Authoring CLI (`tools/authoring`, `AU-03`–`AU-05`, `AU-08`):**
  - Bundles `curriculum.yaml` + pillar unit guide + Casefile v0.1 spec + 2 exemplar `.case.md` files into a structured Claude prompt kit.
  - Runs automated **compile-and-repair loop** (up to 3 iterations feeding exact `casec` line diagnostics + solver report back to Claude).
  - Generates HTML/Markdown **Screenplay Preview** (`AU-05`) with inline puzzle visualizations and tracks authoring metrics (draft time, first-try compile rate) against the `< 2 hours` median goal (`G2`).
- **Rank 2–4 Extensibility Seams (preserved cleanly without overbuilding):**
  - `SolverPort` allows swapping in a WASM SAT/CSP solver for larger Rank 3–4 grids.
  - CSS custom property theme tokens (`EN-21`) allow a teen-oriented visual skin without touching Case Programs.
  - Locale string packs (`strings.<lang>.json`, `NF-10`) allow adding Chinese later without altering VM logic.

---

## 6. Proposed Implementation Phases (M0 & M1)

Execution follows the PRD's milestone gates strictly — **M1 starts only after M0 passes its dry-run gate, and M2 starts only after Chris finishes Case 1**.

### Phase M0 — Spec, Registry & `casec` Dry-Run Compiler
> **Exit Gate:** Full Case 1 (`cb1-01-lost-boarding-pass.case.md`, 6-sentence statement) compiles deterministically via `casec` with verified proof set `[["K1", "K2"]]`, 100% trap coverage, and zero errors.

1. **Workspace & CI Bootstrap**
   - Initialize local Git repo (recommended `~/Repos/detective-conan`) + `pnpm` workspace + strict `tsconfig.base.json` + Vitest + ESLint/Prettier + GitHub Actions CI + branch changelog (`docs/changelogs/ChangeLog for <branch>.md` per User Rule 7).
   - Copy/sync `Pillar1_Foundation.md` into `content/guides/Pillar1_Foundation.md` and reconcile the Curriculum Google Doc taxonomy.
2. **`packages/core` (Schemas, Policy & Expressions — TDD)**
   - `[NEW]` `src/schemas/registry.ts` — Zod v4 schemas for `curriculum.yaml`, `cast.yaml`, `settings.yaml`.
   - `[NEW]` `src/schemas/caseProgram.ts` — Case Program v0.1, Instruction union, `InteractionResult`, `VMSnapshot`, `PlayEvent`.
   - `[NEW]` `src/schemas/components.ts` — `classify@1`, `eliminate@1`, `accuse@1` config schemas + `z.toJSONSchema(schema, { target: "draft-2020-12" })` exporter (`PC-01`).
   - `[NEW]` `src/expr/clueLogic.ts` & `src/expr/vmCondition.ts` — Recursive-descent parsers & pure evaluators (zero `eval`).
   - `[NEW]` `src/policy/teachingPolicy.ts` — Rank 1 & Rank 2+ policy configurations (`TA-01`).
   - `[NEW]` `src/logging/logger.ts` — `LoggerPort` & `RingBufferLogger`.
3. **Content Registries & Case 1 Script**
   - `[NEW]` `content/registries/curriculum.yaml` — Full `F1–F4` + `D1` units, objectives, traps, patterns (with `defaultTraps` matrices), and casebook cards.
   - `[NEW]` `content/registries/cast.yaml` & `settings.yaml`.
   - `[NEW]` `content/briefs/case-brief-template.md` (`AU-01`) & `content/casebooks/cb1-airport/cb1-01-lost-boarding-pass.case.md` (complete 6-beat Case 1 with 6 Bumble sentences so item 2 is Watson's `@demo` and item 6 tests `F1-T1` cleanly).
4. **`packages/compiler` (`casec` — TDD)**
   - `[NEW]` `src/parser/` — Frontmatter + screenplay parser with line/col diagnostics (`CC-01`).
   - `[NEW]` `src/passes/` — 2-pass linker, `@demo` lock injection, schema validation (`CC-02`), reference resolution (`CC-03`), 6-beat validator (`CC-04`), trap coverage (`CC-05`).
   - `[NEW]` `src/solver/` — Epistemic visibility backtracking solver (`CC-06`) & minimal proof-set enumerator (`CC-07`).
   - `[NEW]` `src/emit/` — Stable string-table extractor (`CC-13`), canonical deterministic JSON emitter (`CC-17`), and pack hash bundler (`NF-09`).
   - `[NEW]` `src/cli.ts` — `casec compile` & `casec pack` commands + CI integration (`AU-02`).
5. **M0 Third-Party Code Review Gate (User Rule 8):** Independent subagent reviews `packages/core` and `packages/compiler` against specs; resolve findings before closing M0.

### Phase M1 — Vertical Slice (Playable Case 1 on iPad Safari)
> **Exit Gate:** Chris completes Case 1 end-to-end on iPad Safari (landscape) with read-aloud, mid-case sleep/resume intact, casebook card earned, and all trap/proof events logged.

1. **`packages/engine` (Pure VM, Proof Checker & Bot — TDD)**
   - `[NEW]` `src/vm/stepVm.ts` — Pure reducer implementing all v0.1 instructions, retry draft preservation, hint-ladder state transitions (`TA-02`), trap routing (`TA-03`), and safe-label recovery.
   - `[NEW]` `src/assessment/proofCheck.ts` & `eventLog.ts` — Precomputed proof-set matching (`TA-05`), Watson R1 pre-accusation check (`TA-04`), structured event emission (`EN-06`).
   - `[NEW]` `src/bot/botRunner.ts` — Deterministic bot executing happy path, trap paths, and unproved accusation paths directly against compiled `.case.json`.
2. **`packages/adapters` (Browser I/O + In-Memory Test Doubles)**
   - `[NEW]` `src/storage/idbStorage.ts` & `memoryStorage.ts` — Atomic `snapshots` + `events` + `cards` + `carryQueue` transactions (`EN-04`, `EN-16`).
   - `[NEW]` `src/speech/webSpeech.ts` & `mockSpeech.ts` — iOS Safari gesture-unlocked TTS adapter (`EN-09`).
   - `[NEW]` `src/loader/packLoader.ts` — Format/component version check (`EN-01`) + SHA-256 verification (`NF-09`).
3. **`packages/app` (React 19 PWA, Stage, Tools & 3 M1 Components)**
   - `[NEW]` `src/stage/` — Landscape-first iPad Stage, up to 4 actor slots, labelled placeholders (`EN-12`), skippable dialogue box (`EN-08`), adjustable text size (`NF-06`).
   - `[NEW]` `src/tools/` — Persistent Tools Bar with Clue Board (source badges), Notebook, and Casebook card viewer (`EN-11`, `TA-06`, `TA-07`).
   - `[NEW]` `src/host/` — `ComponentHost`, `usePickOrDrag` touch+tap hook (`PC-03`), animated demo hand overlay (`PC-05`), 3-step hint ladder UI (`PC-04`).
   - `[NEW]` `src/components/classify/`, `eliminate/`, `accuse/` — Full M1 components + isolated standalone component test pages (`PC-08`).
   - `[NEW]` `src/debug/DebugOverlay.tsx` — Step/sourceMap inspector, variable viewer, jump-to-label, replay last interaction (`EN-19`).
   - `[NEW]` `vite.config.ts` — Base PWA manifest + iOS Safari meta tags (`apple-mobile-web-app-capable`, `viewport-fit=cover`).
4. **M1 Verification & Third-Party Code Review Gate (User Rule 8):** Run full Vitest + Benchmark + Playwright iPad E2E + Bot suite, perform independent subagent review, resolve findings, and deploy preview for Chris's iPad playtest.

---

## 7. Verification Plan (TDD, Benchmarks, Concurrency & E2E)

### Automated Tests (`Vitest` & `Playwright`)

| Layer | Exact Command (once scaffolded) | What It Must Prove |
| :--- | :--- | :--- |
| **Core & Compiler Unit + Golden Tests** | `pnpm --filter @dc/core test && pnpm --filter @dc/compiler test` | 100% pass on Clue Logic parser/evaluator, 2-pass `@demo` locking, `CC-01`..`CC-07`, `CC-13`, byte-for-byte determinism (`CC-17`), and `Pillar1_Foundation.md` ↔ `curriculum.yaml` ID sync. |
| **Epistemic Solver Edge Cases** | `pnpm --filter @dc/compiler test solver` | Verifies: (a) unrevealed attribute blocks premature proof (`{K1}` alone fails without `K2`), (b) `__UNREVEALED_OTHER__` prevents closed-world leaks, (c) 0-solution & 2-solution cases fail `CC-06`, (d) minimal proof sets exclude supersets (`CC-07`), (e) untruthful clue fails if actually true (`CC-10`). |
| **VM Determinism & Snapshot Equivalence** | `pnpm --filter @dc/engine test` | Running Case 1 straight through produces identical final state & event log as serializing `VMSnapshot` to JSON and rehydrating after **every single PC step** (`EN-04`, `NF-11`). |
| **Concurrency & Race Tests** | `pnpm --filter @dc/adapters test concurrency` | Rapid double-submit on VM step queue, overlapping IndexedDB snapshot writes, and rapid `speechSynthesis` cancel/speak bursts never corrupt state, drop snapshots, or double-log events. |
| **Performance Benchmarks** | `pnpm bench` | `casec` full compile + epistemic solve on 6-entity / 12-clue case `< 50 ms`; single VM step `< 1 ms`; production gzipped bundle size check strictly `< 300 KB` (`NF-03`). |
| **Component & iPad Touch E2E** | `pnpm test:e2e` | Playwright tests (`PC-08`) on iPad landscape (`1180×820`) & phone portrait (`390×844`) exercising **both** pointer drag-and-drop AND tap-pick/tap-place, mid-case page reload recovery, Case 1 bot playthrough across happy path + `F1-T1` + `F1-T3` + unproved accusation (`TA-04`), and zero console errors. |

### Manual Verification (M1 Exit Gate on Real iPad)
1. Open deployed preview URL in **iPad Safari (landscape)**; verify Add-to-Home-Screen prompt & standalone full-screen launch without clipped controls.
2. Toggle **Read-Aloud** on; verify clear spoken playback across dialogue and puzzle items with zero silent-drop skips on rapid tapping.
3. Mid-way through `Classify` in Case 1, lock the iPad / kill the web app and reopen; verify exact step, Clue Board, Notebook, and partially placed items resume cleanly.
4. Complete Case 1 with Chris; open Debug Overlay / exported event log and confirm objective IDs (`F1.R1.a`, `D1.R1.a`), trap tags (`F1-T1` / `F1-T3` if triggered), proof status (`proved`), confidence, and timing are recorded cleanly.

---

## 8. Key Technical Pitfalls & Re-plan Triggers

### Pitfalls Engineered Against
- **Closed-world leak in epistemic solver:** Mitigated by the `__UNREVEALED_OTHER__` sentinel in unrevealed attribute domains.
- **Dead `@on trap` branches after `@demo` locking:** Mitigated by Case 1's 6-sentence structure and `CC-11` reachability checks.
- **iPad Safari 7-day storage eviction & Web Speech drops:** Mitigated by standalone Home-Screen onboarding (`NF-05`), `navigator.storage.persist()`, JSON backup/restore (`EN-17`), and gesture-unlocked queued TTS.
- **CSP violations in browser compiler preview:** Mitigated by Zod v4 (zero `eval`/`new Function` codegen) and zero Node `fs` imports in `packages/compiler` core.
- **Engine work crowding out content:** Mitigated by locking M1 strictly to 3 components (`classify@1`, `eliminate@1`, `accuse@1`) and placeholder art (`EN-12`) until Chris passes the M1 gate.

### Re-plan If:
- A real Rank 1 case in Casebook 1 requires a Clue Logic operator beyond v0.1 (e.g., arithmetic or relational joins across 3+ collections) or pushes backtracking solver time past `200 ms`.
- iPad Safari's native Web Speech voice quality proves too robotic for Chris during M1 playtesting (triggering an earlier switch to pre-generated offline MP3/Opus audio clips in the pack).
- You decide the code repository must live inside Google Drive rather than a local directory (requiring npm/hoisted `node_modules` workarounds or Drive-ignore configuration).
- Reconciliation of the Curriculum Google Doc changes the unit IDs or pillar letters (`F`, `D`, `E`, `I`, `C`) before `curriculum.yaml` is frozen at M0.
