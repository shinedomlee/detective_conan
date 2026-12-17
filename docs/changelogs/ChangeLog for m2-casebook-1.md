# ChangeLog for m2-casebook-1

**Branch:** `m2-casebook-1` (branched from `m1-vertical-slice` @ `aec33dc`; `main` merge remains held pending Chris's M1 real-iPad playtest)  
**Milestone:** Phase M2 — Casebook 1: Casebook of First Principles (Track M2.1 & Track M2.2 Complete)

---

## Summary of Changes (Track M2.1)

1. **Core Schemas & Helpers (`@dc/core`)**
   - `packages/core/src/schemas/components.ts`: Added author and compiled Zod v4 schemas for all 5 M2 interactive components (`venn@1`, `segment@1`, `timeline@1`, `grid@1`, `suppose@1`), added `cantTellExpected` on `AccuseConfigSchema`/`CompiledAccuseConfigSchema`, disallowed reserved Venn circle IDs (`"neither"` and `"+"` substrings), added deterministic ASCII-sorted `getVennRegionIds`, and registered all 8 components in `COMPONENT_SCHEMAS`.
   - `packages/core/src/schemas/caseProgram.ts`: Added `cantTellExpected` on `accuse` instructions, `sessionReminderMinutes` on `PlayerSettingsSchema`, and `MasteryStatusSchema`, `UnitMasterySchema`, and `ParentPinRecordSchema`.
   - `packages/core/src/schemas/components.test.ts`: Added schema validation and Draft 2020-12 JSON Schema export coverage across all 8 components.

2. **Compiler Static Passes, Template Expander, Reporting & CLI (`@dc/compiler`)**
   - `packages/compiler/src/solver/epistemicSolver.ts`: Extracted shared `createWorldEvaluator` helper, exported `findConsistentCandidates` (`CC-09`), and supported `cantTellExpected` mid-case accusations (emitting empty `sets: []` when no proving accusation exists for an `unknown`).
   - `packages/compiler/src/passes/linker.ts` & `packages/compiler/src/emit/emitter.ts`: Extended `@demo` locking, trap validation, fallback trap collection, and localized text extraction across all 5 M2 components; added `@checkpoint` unknown validation (`CC-03`), disallowed `accuse_` interact ID prefix collisions, extracted shared `extractWorldCollections` & `checkUnreachableTrapHandlers` helpers (DRY), and skipped `@demo`-locked items during fallback trap generation.
   - `packages/compiler/src/passes/cfgAnalyzer.ts` & `compile.ts`: Implemented `CC-08` fair-play must-clues check, `CC-09` `"can't tell yet"` ambiguity check (`>= 2` surviving candidates under may-clues), `CC-11` forward reachability & `@end` termination with fixed-point nested `@call` return-edge linking, and `collectAccuseClueSets` forward-CFG clue extraction (excluding `__retry_*` back-edges so trap/wrong branches cannot satisfy `CC-06`, while `@call` subroutines properly contribute revealed clues).
   - `packages/compiler/src/passes/readabilityLint.ts`: Added non-blocking `CC-12` linter checking vague logic-clue qualifiers (including `about`), ambiguous `"all/every ... not/n't"` quantifier phrasing, Rank 1 sentences exceeding 16 words, and accurate instruction-key line reporting.
   - `packages/compiler/src/report/solverReport.ts`: Added plain-language Markdown solver & proof-set audit generator (`CC-14`).
   - `packages/compiler/src/templates/templateExpander.ts`: Added parameterized YAML side-case template expander (`CC-16`, `AU-06`) enforcing safe `[A-Za-z0-9_-]+` slugs, rejecting `params.id` overrides, and compiling every variant.
   - `packages/compiler/src/cli.ts`: Added `casec report`, `casec expand`, and directory-watching `casec watch` (`CC-15`, resilient to atomic editor saves + `SIGINT`/`SIGTERM` cleanup), plus `resolveContainedPath` containment checks on `expand` and `pack`.

3. **Pure Evaluators, Step VM Extensions & Mastery Engine (`@dc/engine`)**
   - `packages/engine/src/assessment/proofCheck.ts`: Extracted shared `evaluateMappedItems`, implemented `evaluateVenn`, `evaluateSegment`, `evaluateTimeline`, `evaluateGrid`, and `evaluateSuppose`, handled empty `proofSpec.sets` cleanly in `verifyProof`, and handled invalid `suppose@1` selection IDs gracefully.
   - `packages/engine/src/vm/stepVm.ts`: Wired `createInitialDraft`, `applyWorkedItemHint` (`@worked-item`), and `handleInteractSubmit` for all 5 M2 components, plus `allowCantTell` `"cant_tell"` accusation validation and `proofSpec.sets.length > 0` gating on Rank 1 Watson interception.
   - `packages/engine/src/assessment/mastery.ts`: Implemented pure, zero-I/O `computeUnitMastery` (`TA-09`: 3+ distinct hint-free case runs, 2+ distinct settings, proved chain, `attempts <= 1 + maxRetries`, `>= 7`-day span, `profileId` isolation, parameterized `reviewAfterDays`, strict ISO validation), `computeTopTraps` (`PV-03`), and `recommendSideCases` (`TA-10`).

---

## Independent Third-Party Code Review Log (User Rule 8)

Reviewed independently by subagent `fe1de713-5b9a-4657-83bd-42da1d37de33` (`pro` model) against `tech_plan.md` and `@dc/engine` purity constraints (**0 P0, 7 P1, 7 P2** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P1-1** | Missing slug & path containment checks in `templateExpander.ts` / `cli.ts`, plus `params.id` overriding `inst.id`. | Enforced `/^[A-Za-z0-9_-]+$/` on template & instance IDs, blocked `params.id`, verified `header.id === inst.id`, and added `resolveContainedPath` in `cli.ts` (`expand` & `pack`). |
| **P1-2** | `cfgAnalyzer.ts` (`CC-09`) unconditionally treated every `accuse` with `allowCantTell: true` as unsolvable, blocking solvable accusations with a `"Can't tell yet"` distractor; `verifyProof` returned `right_unproved` when `proofSpec.sets` was empty. | Separated `cantTellExpected: true` (requiring `allowCantTell: true`) from distractor `allowCantTell: true`, updated `epistemicSolver.ts` & `cfgAnalyzer.ts`, and returned `"wrong"` in `verifyProof`/`stepVm.ts` when `proofSpec.sets.length === 0`. |
| **P1-3** | `computeUnitMastery` double-counted `interact` + `accuse` events in a single case, let earlier hinted steps pass clean `accuse` runs, ignored `maxRetries`, and mixed profiles. | Grouped chronologically ordered events per case run (`caseId::caseVersion`) within the scoped `profileId`, checking case-wide `maxHints`, per-unit final step correctness & `1 + maxRetries`, and added regression tests. |
| **P1-4** | `linker.ts` skipped `@checkpoint` validation and computed `revealedCluesBefore` linearly (missing `@call` subroutines). | Added `CC-03` `@checkpoint` target checks in `linker.ts` & `cfgAnalyzer.ts`, and fed `collectAccuseClueSets` forward-CFG may-clues (excluding `__retry_*` back-edges) into `compile.ts` solver input. |
| **P1-5** | `applyWorkedItemHint` for `grid@1` skipped rows that had both the solution cell and a wrong cell ticked. | Updated `grid@1` hint logic to repair any row where any cell differs from `col.id === solCol ? "tick" : "cross"`. |
| **P1-6** | `casec watch` broke on atomic editor saves and lacked error/signal cleanup. | Switched `watch` to monitor `path.dirname(absFile)` with filename filtering, `watcher.on("error")`, and `SIGINT`/`SIGTERM` timer + watcher cleanup. |
| **P1-7** | Parallel Vitest CPU contention failed un-warmed `solver.test.ts:256` (`< 50 ms`), plus missing M2 end-to-end compile and `stepVm` tests. | Added JIT warmup + `< 250 ms` CI tolerance in `solver.test.ts` (keeping `< 50 ms` strict regression in `compiler.bench.ts`), and added `m2ComponentsCompile.test.ts`, `stepVm.test.ts` M2 cases, `cfgAnalyzer.test.ts`, `readabilityLint.test.ts`, and `templateExpander.test.ts` security tests. |
| **P2 (Selected)** | Nested `@call` return linking in `cfgAnalyzer.ts`; dead fallback traps for `@demo` items in `emitter.ts`; `CC-12` contractions (`n't`), `about`, and line numbers; `segment@1` truncated `workedNote`; `venn@1` `"neither"`/`"+"` IDs & locale sort; `Date.now()` fallback & hardcoded `21` in `mastery.ts`; `evaluateSuppose` unknown-ID handling; duplicated `getWorldCollections` / unreachable-trap loops. | Fixed all listed P2 items across `@dc/core`, `@dc/compiler`, and `@dc/engine`; left only `botRunner.ts` M2 scenario support and Flesch-Kincaid reading-grade heuristic for Track M2.2 alongside Casebook 1 authoring. |

---

## Verification (Post-Fix)

- `corepack pnpm run ci`:
  - `build` & `typecheck`: **0 errors** across `@dc/core`, `@dc/compiler`, `@dc/engine`, `@dc/adapters`, and `@dc/app` (`Case 1` pack compiled cleanly with 0 error diagnostics).
  - `vitest run`: **27/27 test files, 83/83 tests passed** (`3.24s`).
  - `eslint packages tests`: **0 errors**.
  - `check:bundle`: Initial load **`134.36 KB` gzip / `300 KB` budget** (`7.77 KB` gzip lazy chunks).
- `corepack pnpm run bench`:
  - `single VM ADVANCE transition (< 1 ms)`: `0.0002 ms` mean (`4,349,684 hz`).
  - `compile Case 1 end-to-end`: `1.2457 ms` mean (`802.75 hz`).
  - `epistemic solve on 6-entity / 12-clue synthetic case`: `12.8945 ms` mean (`77.5523 hz`).
- `corepack pnpm run test:e2e`: **10/10 Playwright tests passed** (`15.5s`).

---

## Summary of Changes (Track M2.2)

1. **Curriculum Guide, Registries, Cast & Side-Case Templates (`content/`, `@dc/compiler`)**
   - `content/guides/Pillar2_Deduction.md`, `content/registries/curriculum.yaml`, & `packages/compiler/src/curriculum-sync.test.ts`: Authored Pillar 2 Deduction guide (`D1–D6`), added `D2–D6` traps and `D2-P1`..`D6-P1` patterns to `curriculum.yaml`, and extended sync tests across `F1–F4` and `D1–D6`.
   - `content/registries/cast.yaml`: Added `nina`, `tomas`, and `leo` characters with kid-friendly voices and palettes.
   - `content/casebooks/cb1-airport/cb1-02-wrong-suitcase.case.md` through `cb1-08-missing-model-a380.case.md` & `casebook.yaml`: Authored Cases 2–8 covering `venn@1`, `segment@1`, `timeline@1`, `grid@1`, `suppose@1`, and `accuse@1` (including `cantTellExpected: true` trap-checking and fair-play proof sets) and promoted all 8 cases into `casebook.yaml`.
   - `content/templates/side-f1-observation.template.yaml`, `side-d1-elimination.template.yaml`, & `templateExpander.test.ts`: Added 2 parameterized YAML side-case templates with compilation coverage.

2. **Adapters, Security & Schemas (`@dc/core`, `@dc/adapters`)**
   - `packages/core/src/schemas/caseProgram.ts`: Allowed `0` (`Off`) alongside `5–120` in `PlayerSettingsSchema.sessionReminderMinutes`, and added optional `text` on `CarryItemRecordSchema`.
   - `packages/adapters/src/security/sha256.ts`, `parentPin.ts`, & `parentPin.test.ts`: Extracted shared `sha256Hex`/`sha256HexFallback` helpers and implemented salted SHA-256 4-digit Parent PIN verification; added `getMeta`/`setMeta` on `StoragePort`, `IdbStorageAdapter`, and `MemoryStorageAdapter` (`idbStorage.test.ts`).

3. **Step VM & Bot Coverage (`@dc/engine`)**
   - `packages/engine/src/vm/stepVm.ts` & `stepVm.test.ts`: Fixed `timeline@1` `@worked-item` hint placement to swap/evict colliding unlocked occupants instead of double-booking slots, and gated `cantTellExpected: true` in `accuse` so premature suspect guesses trigger `@on wrong` rather than `right_unproved` Watson interception.
   - `packages/engine/src/bot/botRunner.ts` & `botRunner.test.ts`: Extended the headless bot runner across all 8 Casebook 1 cases, covering M2 trap triggers, hints, and wrong-accusation recovery.

4. **Lazy M2 Components, SVG Cast/Backdrops, Multi-Profile Shell & Parent Dashboard (`@dc/app`)**
   - `packages/app/src/components/` & `host/componentRegistry.ts`: Added 5 lazy-loaded M2 interaction components (`venn@1`, `segment@1`, `timeline@1`, `grid@1`, `suppose@1`) with sandbox entries (`?sandbox=...`), `accuse-answer-cant_tell` test ID, and deduplicated host prompts/instructions (`hidePrompt`).
   - `packages/app/src/stage/StagePanel.tsx` & `DialogueBubble.tsx`: Added SVG cast busts and palettes (`nina`, `tomas`, `leo`), SVG scenes (`baggage-claim`, `crew-lounge`, `cockpit`), and multi-case/multi-profile copy.
   - `packages/app/src/parent/ParentPinDialog.tsx`, `ParentDashboard.tsx`, `shell/useCaseSession.ts`, `welcome/WelcomePage.tsx`, `stage/CaseWrapUp.tsx`, & `App.tsx`: Added multi-profile switching, salted Parent PIN `<dialog>` modal, `EN-14` session break reminder, carry-item readable text persistence, and lazy-loaded `ParentDashboard` (Overview / Curriculum / Profiles / Settings / History tabs) while keeping initial gzipped bundle well under budget.
   - `tests/e2e/`: Updated `case1.spec.ts` (`8 / 8 cases ready`) and `components.spec.ts` (all 8 component sandboxes), and added `parent-dashboard.spec.ts` covering PIN flow, tabs, profile switching, and break reminder (`15` & `0`/`Off`) persistence.

---

## Independent Third-Party Code Review Log (Track M2.2 — User Rule 8)

Reviewed independently by subagent `dfcaed29-5c9b-46df-9c82-460a91522067` (`research` subagent) against `tech_plan.md` and Casebook 1 specifications (**1 P0, 5 P1, 8 P2** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P0-1** | `timeline@1` `@worked-item` locked onto a slot without vacating an existing unlocked occupant, creating a slot-collision soft-lock. | Updated `stepVm.ts` to swap/evict colliding unlocked occupants before locking; updated `TimelineComponent.tsx` to render all `occupantIndices` cleanly and click entire `.drop-zone` slots + `unplaced` tray; added `stepVm.test.ts` regression test. |
| **P1-2** | Selecting `0` (`Off`) for session break reminder failed `PlayerSettingsSchema` validation (`min(5)`). | Updated `PlayerSettingsSchema.sessionReminderMinutes` in `caseProgram.ts` to accept `z.union([z.literal(0), z.number().int().min(5).max(120)]).optional()` and verified `0` persistence in `parent-dashboard.spec.ts`. |
| **P1-3** | `cantTellExpected: true` cases triggered `right_unproved` Watson interception instead of `@on wrong` when guessing a suspect prematurely. | Updated `stepVm.ts` to skip Watson interception when `cantTellExpected` is `true` so premature suspect guesses execute `@on wrong`; added regression test in `stepVm.test.ts`. |
| **P1-4** | `ComponentHost` duplicated interaction headings during live play and showed generic instructions for M2 components. | Added `hidePrompt` prop and component-specific `getComponentCopy()` instructions in `ComponentHost.tsx` while keeping inner headings in sandbox mode. |
| **P1-5** | `ParentDashboard` rendered raw carry item `textKey` IDs (`carry.*`) rather than human-readable text. | Added optional `text` to `CarryItemRecordSchema`, persisted localized text in `useCaseSession.ts`, and rendered `q.text ?? q.textKey` in `ParentDashboard.tsx`. |
| **P1-6** | `cb1-05` & `cb1-07` leaked proving clues via `shown` / mismatched `reveals`; `cb1-03` `@on wrong` drifted from `{K2, K3}`; `cb1-02` `venn@1` lacked trap tags and cases missed `@on wrong` fallbacks. | Tightened `shown`/`reveals` in `cb1-05` & `cb1-07`, aligned `cb1-03` `@on wrong` with `{K2, K3}` (`CC-12` trimmed), completed `cb1-02` trap tags, and added `@on wrong` fallbacks to `cb1-02`, `cb1-03`, `cb1-04`, `cb1-05`, and `cb1-07`. |
| **P2 (Selected)** | Async `switchProfile` race, stale profile array state on audio/text updates, `importBackup` `resetNonce`, dialog re-open focus, accessible `min` text size (`max(16px, 1em)`), ARIA tab panel `id`/`aria-controls`, empty History state, `botRunner` trap/hint coverage, cast palettes, and multi-profile banner copy. | Fixed across `useCaseSession.ts`, `ParentDashboard.tsx`, `WelcomePage.tsx`, `ParentPinDialog.tsx`, `TimelineComponent.tsx`, `VennComponent.tsx`, `SegmentComponent.tsx`, `GridComponent.tsx`, `DialogueBubble.tsx`, `EliminateComponent.tsx`, `IpadInstallBanner.tsx`, `StagePanel.tsx`, `botRunner.ts`, and `botRunner.test.ts`. |

---

## Verification (Track M2.2 Post-Fix)

- `corepack pnpm run ci`:
  - `build` & `typecheck`: **0 errors** across `@dc/core`, `@dc/compiler`, `@dc/engine`, `@dc/adapters`, and `@dc/app` (8 Casebook 1 cases compiled & packed into `dist/packs/cb1-airport/pack.json`).
  - `vitest run`: **28/28 test files, 87/87 tests passed**.
  - `eslint packages tests`: **0 errors**.
  - `check:bundle`: Initial load **`140.61 KB` gzip / `300 KB` budget** (`24.41 KB` gzip lazy chunks, including `ParentDashboard` at `5.12 KB` gzip).
- `corepack pnpm run bench`:
  - `single VM ADVANCE transition (< 1 ms)`: `0.0002 ms` mean (`4,491,573.10 hz`).
  - `compile Case 1 end-to-end`: `1.2257 ms` mean (`815.84 hz`).
  - `epistemic solve on 6-entity / 12-clue synthetic case`: `9.9599 ms` mean (`100.40 hz`).
- `corepack pnpm run test:e2e`: **22/22 Playwright tests passed** (`15.4s`).
