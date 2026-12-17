# ChangeLog for m3-rank1-complete

**Branch:** `m3-rank1-complete` (branched from `m2-casebook-1` @ `283aaab`)  
**Milestone:** Phase M3 — Rank 1 Complete, Autopsy & Co-Play (Track M3.1 Complete; Track M3.2 Pending)

---

## Summary of Changes (Track M3.1)

1. **Core M3 Schemas & Telemetry Types (`@dc/core`)**
   - `packages/core/src/schemas/components.ts`: Added authoring and compiled Zod v4 strict schemas for `choose@1`, `link@1`, `probe@1`, and `meter@1` (bringing registered `COMPONENT_SCHEMAS` and Draft 2020-12 JSON Schema exports to 12 components), extracted `validateTrapsAgainstAccepted` for shared trap checking (including `meter@1` `acceptedStops`), and added strict validation for `link@1` edge traps and `probe@1` factors/baseline/outcomes.
   - `packages/core/src/schemas/registry.ts` & `packages/core/src/schemas/caseProgram.ts`: Added optional `kind: "story" | "check"` on manifests/headers, added `PackCatalogEntrySchema`/`PackCatalogSchema` for multi-pack catalogs, extended `PlayEventSchema` with `eventKind`, `answer`, `attachedClues`, `watsonRating`, and `isCheckPack`, added `watsonCoPlay` (default `true`) on `PlayerSettingsSchema`, and added `PlaytestNoteRecordSchema` plus optional `playtestNotes` on `StorageExportBundleSchema`.
   - `packages/core/src/schemas/components.test.ts`: Expanded unit coverage for valid/invalid M3 configs, all 12 JSON Schemas, and M3 telemetry/catalog/note schemas.

2. **Compiler M3 Support, Non-Story Check Packs & Multi-Pack Pipeline (`@dc/compiler`, `@dc/adapters`, `scripts/`)**
   - `packages/compiler/src/parser/casefileParser.ts` & `cli.ts`: Added `kind: "story" | "check"` frontmatter support and enforced `(hdr.kind ?? "story") === (manifest.kind ?? "story")` in `casec pack`.
   - `packages/compiler/src/passes/linker.ts`, `cfgAnalyzer.ts`, `emit/emitter.ts`, & `pack/packBuilder.ts`: Extended `@demo` bounds/locking (`getDemoArrayField` incl. `link@1`/`meter@1`, rejecting full-interaction lockouts and checking locked-item trap references), allowed non-story `check` packs to use only `try`/`prove` beats while still enforcing unit coverage, added `CC-03`/`CC-05`/`CC-11` checks across all 4 M3 components (restricting `wrongClueTrap` / `unfairTestTrap` reachability to enabled rules), added `CC-08` fair-play check on `choose@1` `validSupportClues`, emitted `choose@1`/`link@1`/`probe@1`/`meter@1` string keys and fallback traps while keeping story JSON byte-for-byte unchanged (`CC-17`), and added [m3ComponentsCompile.test.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/passes/m3ComponentsCompile.test.ts).
   - `scripts/prepare-content.mjs` & `packages/adapters/src/loader/packLoader.ts`: Generalized content bundling across all casebooks with unique `packId` enforcement and deterministic `packs/index.json` catalog emission, and added `loadPackCatalog` + unit tests in `packLoader.test.ts` (plus `watsonCoPlay: true` in `idbStorage.test.ts`).

3. **Pure M3 Engine, VM, Mastery Isolation, Autopsy, Calibration, CSV & Bot (`@dc/engine`)**
   - `packages/engine/src/assessment/proofCheck.ts` & `proofCheck.test.ts`: Added pure evaluators `evaluateChoose`, `evaluateLink`, `evaluateProbeOutcome`, `isFairProbeTrial`, `evaluateProbe`, and `evaluateMeter`.
   - `packages/engine/src/vm/stepVm.ts`, `eventLog.ts`, & `stepVm.test.ts`: Added M3 initial drafts, `@worked-item` hints (`choose@1`, `link@1` incl. decoy edge pruning, `probe@1` 1-variable isolation, `meter@1`), submit handling, `SUBMIT_ACCUSE.watsonRating`, and `LOG_WATSON_RATING`, emitting M3 telemetry (`eventKind`, `answer`, `attachedClues`, `watsonRating`, `isCheckPack`).
   - `packages/engine/src/assessment/mastery.ts` & `mastery.test.ts`: Excluded `watson_coplay` and `isCheckPack: true` events from `computeUnitMastery` and `computeTopTraps`.
   - `packages/engine/src/assessment/autopsy.ts` & `autopsy.test.ts`: Implemented deterministic `replayPlaythrough` (`EN-07`, `PC-06`) and `buildReasoningAutopsy` (`TA-11`) across all 12 components with latest-run segmentation, multi-accuse handling, clue usage classification (`used_in_proof`, `over_relied`, `ignored`, `not_needed`), and Watson co-play notes.
   - `packages/engine/src/assessment/calibration.ts` & `calibration.test.ts`: Implemented confidence calibration scoring (`TA-12`) across `guess`, `think`, and `sure` buckets.
   - `packages/engine/src/assessment/csvExport.ts` & `csvExport.test.ts`: Implemented RFC 4180 + formula-injection-safe `escapeCsvCell` and `exportEventsToCsv` (`PV-08`), plus `computeBeforeAfterComparison` (`TA-13`) comparing pre/post check pack sessions across taught vs. untaught units.
   - `packages/engine/src/bot/botRunner.ts` & `botRunner.test.ts`: Extended bot runner across `choose@1`, `link@1`, `probe@1` (including confounded-variable fair-test trap), and `meter@1`, verified on a synthetic M3 program.

4. **App Profile Compatibility (`@dc/app`)**
   - `packages/app/src/shell/useCaseSession.ts`: Added `watsonCoPlay: true` to default and newly created `Profile` settings records.

---

## Independent Third-Party Code Review Log (Track M3.1 — User Rule 8)

Reviewed independently by subagent `fe3f4699-2bb4-40c8-9bc7-8a053ff9b2ca` (`research`, `pro` model) against `tech_plan.md`, PRD M3 requirements, security, and `@dc/engine` zero-I/O purity (**0 P0, 7 P1, 7 P2** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P1-1** | `computeTopTraps` did not filter out `isCheckPack: true` events (`mastery.ts`). | Excluded `ev.isCheckPack === true` alongside `watson_coplay` in `computeTopTraps` and added regression test in `mastery.test.ts`. |
| **P1-2** | `computeBeforeAfterComparison` missed restarts on unsolved baseline steps and split multi-case check packs across case IDs (`csvExport.ts`). | Replaced splitter with `segmentCheckSessions` detecting repeated steps (`attempts <= prevAttempts`), intervening story events, >=4h gaps, or unit overlap; added regression tests in `csvExport.test.ts`. |
| **P1-3** | `evaluateLink` returned empty `wrongIndices` on extra/unknown edges and `applyWorkedItemHint("link@1")` could not prune decoys (`proofCheck.ts`, `stepVm.ts`). | Flagged unknown-node / extra non-solution edges in `evaluateLink`, added decoy edge pruning to `applyWorkedItemHint("link@1")`, and added tests in `proofCheck.test.ts` & `stepVm.test.ts`. |
| **P1-4** | `evaluateProbeOutcome` ignored `baselineResultKey` when baseline settings matched and `isFairProbeTrial` accepted partial settings (`proofCheck.ts`). | Returned `baselineResultKey` on baseline match (when no explicit outcome overrides) and returned `isFair: false` if any baseline factor is missing. |
| **P1-5** | `buildReasoningAutopsy` preferred earlier `cantTellExpected` accusations over final failed accusations and misclassified missed multi-proof-set clues as `not_needed` (`autopsy.ts`). | Prioritized latest non-`cantTellExpected` accusation for `finalAccuse` and marked missed proving clues as `ignored` when unproved; added test in `autopsy.test.ts`. |
| **P1-6** | `casec pack` omitted `header.kind` vs. `casebook.yaml` `kind` parity check (`cli.ts`). | Enforced `(hdr.kind ?? "story") === (manifest.kind ?? "story")` in `cli.ts`. |
| **P1-7** | `choose@1` lacked `CC-08` fair-play check on `world.clues`, and `wrongClueTrap` / `unfairTestTrap` were marked reachable even when disabled (`cfgAnalyzer.ts`, `linker.ts`, `botRunner.ts`). | Added `CC-08` check in `cfgAnalyzer.ts` for `choose@1` `validSupportClues`, scoped `CC-11` reachability on `wrongClueTrap` / `unfairTestTrap`, updated `botRunner.ts` to inspect unlocked clues, and added negative compiler tests in `m3ComponentsCompile.test.ts`. |
| **P2 (Selected)** | `stepVm.ts` `??` null override bug; `autopsy.ts` failed-run segmentation & `cantTellExpected` `proofSets`; `escapeCsvCell` leading-whitespace formula trigger; `prepare-content.mjs` unique `packId` & key sorting; `packLoader.ts` `UNSUPPORTED_FORMAT`; `linker.ts` all-demo lockout, locked trap typo check & indentation; `StorageExportBundleSchema` optional `playtestNotes`. | Fixed all listed P2 items across `@dc/core`, `@dc/compiler`, `@dc/adapters`, `@dc/engine`, and `prepare-content.mjs`. |

---

## Verification (Track M3.1 Post-Fix)

- `corepack pnpm run ci`:
  - `build` & `typecheck`: **0 errors** across `@dc/core`, `@dc/compiler`, `@dc/engine`, `@dc/adapters`, and `@dc/app`; 8 Casebook 1 cases packed plus `dist/packs/index.json` & `packages/app/public/packs/index.json` generated cleanly.
  - `vitest run`: **32/32 test files, 101/101 tests passed**.
  - `eslint packages tests`: **0 errors**.
  - `check:bundle`: Initial load **`143.86 KB` gzip / `300 KB` budget** (`24.46 KB` gzip lazy chunks).
- `corepack pnpm run bench`:
  - `single VM ADVANCE transition (< 1 ms)`: `0.0002 ms` mean (`4,540,568.78 hz`).
  - `compile Case 1 end-to-end`: `1.1090 ms` mean (`901.70 hz`).
  - `epistemic solve on 6-entity / 12-clue synthetic case`: `9.9987 ms` mean (`100.01 hz`).
- `corepack pnpm run test:e2e`: **22/22 Playwright tests passed** (`15.6s`).
