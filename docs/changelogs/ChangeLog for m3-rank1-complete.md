# ChangeLog for m3-rank1-complete

**Branch:** `m3-rank1-complete` (branched from `m2-casebook-1` @ `283aaab`)  
**Milestone:** Phase M3 — Rank 1 Complete, Autopsy & Co-Play (Track M3.1 & Track M3.2 Complete)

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

---

## Summary of Changes (Track M3.2)

1. **Curriculum, Guides & Cast Sync (25 / 25 Units)**
   - Added [Pillar3_Explanation.md](file:///Users/shineli/MyRepos/DetectiveConan/content/guides/Pillar3_Explanation.md) (`E1–E5`), [Pillar4_Induction.md](file:///Users/shineli/MyRepos/DetectiveConan/content/guides/Pillar4_Induction.md) (`I1–I5`), and [Pillar5_CriticalThinking.md](file:///Users/shineli/MyRepos/DetectiveConan/content/guides/Pillar5_CriticalThinking.md) (`C1–C5`).
   - Extended [curriculum.yaml](file:///Users/shineli/MyRepos/DetectiveConan/content/registries/curriculum.yaml) with `E1–E5`, `I1–I5`, and `C1–C5` (including `C3-P1` `defaults`/`defaultTraps`), added `prof_lim`, `chef_hana`, and `sam` to [cast.yaml](file:///Users/shineli/MyRepos/DetectiveConan/content/registries/cast.yaml), and expanded [curriculum-sync.test.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/curriculum-sync.test.ts) to enforce 1:1 parity across all 5 pillars (`F`, `D`, `E`, `I`, `C`).

2. **M3 Interactive Components & Read-Only Review Mode (`PC-06`)**
   - Added lazy components [ChooseComponent.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/choose/ChooseComponent.tsx), [LinkComponent.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/link/LinkComponent.tsx), [ProbeComponent.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/probe/ProbeComponent.tsx), and [MeterComponent.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/meter/MeterComponent.tsx) (12 lazy-loaded components in `componentRegistry.ts`).
   - Updated [ComponentHost.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/host/ComponentHost.tsx), [ComponentSandbox.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/sandbox/ComponentSandbox.tsx) (`?mode=review`), and all 8 existing components (`classify@1`, `eliminate@1`, `accuse@1`, `venn@1`, `segment@1`, `timeline@1`, `grid@1`, `suppose@1`) to enforce read-only `mode="review"` banners and locked inputs.

3. **Reasoning Autopsy, Watson Co-Play, Multi-Pack Switcher & Parent Calibration/Check**
   - Created lazy-loaded [ReasoningAutopsyPanel.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/autopsy/ReasoningAutopsyPanel.tsx) (`buildReasoningAutopsy`, Clue Audit, and step-by-step `mode="review"` board replay), integrated via a third `"Autopsy"` tab in [CaseWrapUp.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/stage/CaseWrapUp.tsx).
   - Created non-blocking [WatsonCoPlayCard.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/shell/WatsonCoPlayCard.tsx) wired in [App.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/App.tsx) (`LOG_WATSON_RATING` + per-profile/case/run state isolation).
   - Updated [useCaseSession.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/shell/useCaseSession.ts) to boot from `packs/index.json` across `CB1`, `CB2`, `CB3`, and `CHECK-R1` (`CB1` default on `/`), added `selectPack`, `toggleWatsonCoPlay`, `addPlaytestNote` (persisted in IDB & backup bundles), and `exportCsv`.
   - Added Casebook switcher (`pack-switcher`) in [WelcomePage.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/welcome/WelcomePage.tsx), `"Calibration & Check"` tab (`computeCalibration`, `computeBeforeAfterComparison`, CSV download, persistent Playtest Notes, Check Pack launcher, `watson-coplay-toggle`) in [ParentDashboard.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/parent/ParentDashboard.tsx), plus SVG busts/scenes (`prof_lim`, `chef_hana`, `sam`, `classroom`, `science-fair`, `canteen`, `home-kitchen`, `dining-table`) in `StagePanel.tsx` / `DialogueBubble.tsx` and touch-target M3 styles in `comic.css`.

4. **Casebooks 2 & 3 (Cases 9–19), `CHECK-R1` Pack & Full Bot Suite**
   - Authored [cb2-school](file:///Users/shineli/MyRepos/DetectiveConan/content/casebooks/cb2-school/casebook.yaml) (`CB2-01`..`CB2-06`), [cb3-kitchen](file:///Users/shineli/MyRepos/DetectiveConan/content/casebooks/cb3-kitchen/casebook.yaml) (`CB3-01`..`CB3-05`), and [check-r1](file:///Users/shineli/MyRepos/DetectiveConan/content/casebooks/check-r1/casebook.yaml) (`CHECK-R1-PRE` & `CHECK-R1-POST`).
   - Expanded [botRunner.test.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/engine/src/bot/botRunner.test.ts) to verify deterministic snapshot round-trip parity, `use_all_hints`, `wrong_accuse_then_prove`, and M3 traps across all 19 story cases and 2 diagnostic check cases.

---

## Independent Third-Party Code Review Log (Track M3.2 — User Rule 8)

Reviewed independently by subagent `de540b0e-2229-45bf-b67e-8abfd3bffff8` (`research`, `pro` model) against Track M3.2 requirements, React hook safety, assessment purity, check-pack isolation, a11y, and offline PWA precaching (**1 P0, 4 P1, 6 P2** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P0-1** | `ChooseComponent.tsx` called `useMemo` (`validSupportSet`) after `if (mode === "demo")` early return (Rules of Hooks violation). | Moved `validSupportSet` above `if (mode === "demo")`. |
| **P1-2** | `ParentDashboard.tsx` displayed `Math.round(calibration.score * 100)%` even though `computeCalibration` already returns `0..100`. | Updated display to `${calibration.score}%` and added E2E assertion (`Calibration score: 95%` in `m3-features.spec.ts`). |
| **P1-3** | `ProbeComponent.tsx` assumed `trial.changedFactors` is always defined, crashing on legacy/bot events omitting it. | Computed fallback `changedFactors` via `isFairProbeTrial` in `parseProbeDraft` and trial log rendering. |
| **P1-4** | `WatsonCoPlayCard` state leaked across cases/restarts/profiles and `buildReasoningAutopsy` emitted duplicate `watsonRatings` entries. | Keyed UI state by `${profile.id}::${program.header.id}::${resetNonce}::${stepId}`, scoped event lookup via `buildReasoningAutopsy`, and deduplicated `watsonRatings` per `stepId` in `autopsy.ts` (plus unit test in `autopsy.test.ts`). |
| **P1-5** | `emitter.ts` appended `"@worked-item"` hints on `kind: "check"` cases (`CHECK-R1-PRE`/`POST`). | Omitted hints for `fm.kind === "check"` in `emitter.ts` and guarded `ComponentHost` (`program.header.kind !== "check"`), plus compiler & E2E assertions. |
| **P2-6..11** | `CaseWrapUp.tsx` `"F1"` fallback on 0-card check packs; `cantTellExpected` omitted in Autopsy/`AccuseComponent`; `Classify`/`Venn`/`Timeline` zone buttons active in `mode="review"`; `.meter-stop-btn` `<44px` height & `"100%"` badge clipping; `role="radiogroup"` containing non-radio `"Read"` buttons; unhandled `addPlaytestNote` rejection & duplicate `importBackup` state sets; Pillar 3–5 overview table drift; expanded E2E coverage (`mode="review"`, CSV download, Check Pack launch). | Fixed all P2 items cleanly across `CaseWrapUp.tsx`, `ReasoningAutopsyPanel.tsx`, `AccuseComponent.tsx`, `ClassifyComponent.tsx`, `VennComponent.tsx`, `TimelineComponent.tsx`, `GridComponent.tsx`, `SegmentComponent.tsx`, `ChooseComponent.tsx`, `ProbeComponent.tsx`, `comic.css`, `useCaseSession.ts`, `ParentDashboard.tsx`, `WelcomePage.tsx`, `Pillar3–5` guides, `components.spec.ts`, `parent-dashboard.spec.ts`, and `m3-features.spec.ts`. |

---

## Verification (Track M3.2 Final)

- `corepack pnpm run ci`:
  - `compile:cases` & `build`: **0 errors** across all 5 workspace packages; **4 packs / 21 cases** compiled (`CB1`: 8, `CB2`: 6, `CB3`: 5, `CHECK-R1`: 2) into `dist/packs/` and `packages/app/public/packs/`, with PWA precaching **55 entries (`1053.05 KiB`)**.
  - `typecheck`: **0 errors** across all 5 workspace packages.
  - `vitest run`: **32/32 test files, 103/103 tests passed**.
  - `eslint packages tests`: **0 errors**.
  - `check:bundle`: Initial load **`151.33 KB` gzip / `300 KB` budget** (`index.js` `146.54 KB` + `index.css` `4.79 KB`; lazy chunks `37.85 KB` gzip).
- `corepack pnpm run bench`:
  - `single VM ADVANCE transition (< 1 ms)`: `0.0001 ms` mean (`8,042,429.58 hz`).
  - `compile Case 1 end-to-end`: `0.6375 ms` mean (`1,568.59 hz`).
  - `epistemic solve on 6-entity / 12-clue synthetic case`: `5.6599 ms` mean (`176.68 hz`).
- `corepack pnpm run test:e2e`: **40/40 Playwright tests passed** (`21.5s`) across `ipad-landscape` (`1180×820`) and `phone-portrait` (`390×844`), including Multi-Pack switching, `CB2-01` + Watson Co-Play + Reasoning Autopsy + Calibration score (`95%`), Parent Dashboard CSV + Check Pack launch + Playtest Notes persistence, all 12 components + review mode, and Offline PWA reload & case launch under `context.setOffline(true)`.
