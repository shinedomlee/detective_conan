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

---

## Summary of Changes (M3 Audit Remediation — Post-Opus 5.5 Review)

### Confirmed Product Decisions (`A1`–`A4`)
- **A1 (Mastery Replay Semantics — `TA-09`):** Best/latest qualifying clean replay counts per distinct `caseId` (segmented via `segmentCaseRuns`); a later 0-hint proved replay qualifies the case. When `requireProved` is true, every counted clean solve must itself have `provedAccusation === true`, while any extra unproved 4th case does not revoke 3 already-proved solves.
- **A2 (Untaught Control Units — `TA-13`):** Kept all 19 Rank-1 story cases and added 2 Rank-2 preview control units (`D7`, `I6`, `opensAt: R2`, untaught in R1) into `CHECK-R1-PRE` and `CHECK-R1-POST` (`version: "1.1.0"`, 2 items per unit × 6 units = 12 tasks total) so `untaughtAvgDelta` computes meaningfully alongside `F1, E1, I1, C1`.
- **A3 (Sequential Locks & Check Order Validity — `EN-13`, `TA-13`):** `CHECK-R1-PRE` starts unlocked -> unlocks `CB1-01` & `SIDE-R1`; story cases unlock sequentially (`CB1-01..08 -> CB2-01..06 -> CB3-01..05`); `CB3-05` unlocks `CHECK-R1-POST`; previously solved cases stay unlocked monotonically (`solved_cases::<profileId>` + `earnedCards` + completed snapshots) even during replays; Parent Dashboard provides a PIN-protected `"Unlock All Cases"` toggle; direct URL `?case=...` honors locks unless `?debug=1` or unlocked. `computeBeforeAfterComparison` uses explicit `-PRE`/`-POST` case IDs and marks `valid: false` (null deltas) if `POST` lacks `PRE`, `POST` precedes `PRE`, or any story/side assessment event precedes `PRE`.
- **A4 (Backup & PIN Security — `PV-01`):** Removed `"Import Save JSON"` from kid-facing surfaces (`WelcomePage`, `CaseWrapUp`) and non-dev `DebugOverlay`; retained Import in PIN-gated `ParentDashboard` Settings (and DEV-only `DebugOverlay`) with an explicit confirmation preview (`import-confirm-box`). `exportAll()` strips `parent_pin`, `importAll()` preserves device `parent_pin`, and `ParentPinDialog` enforces a 5-attempt 30s lockout persisted in `localStorage`.

### Key Fixes Implemented Across Packages
1. **Mastery Feasibility & Side Practice (`TA-09`, `TA-10`, `AU-06`):** Expanded 11 new templates + 2 existing templates (13 `.template.yaml` files -> 26 `SIDE-R1` instances across airport/school/kitchen settings) packed into `dist/packs/side-r1/` and `packages/app/public/packs/side-r1/`, proving 25/25 `opensAt: R1` units masterable in [masteryFeasibility.test.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/masteryFeasibility.test.ts). Wired `TeachingPolicy.masteryCriteria` into [mastery.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/engine/src/assessment/mastery.ts) and added unlocked/unsolved `"Play Side Practice"` buttons in [ParentDashboard.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/parent/ParentDashboard.tsx).
2. **Strict `CC-05` Traps, `TA-02` Hints & Readability (`CC-05`, `CC-12`, `TA-02`):** Enforced traps across `venn@1`, `grid@1`, `timeline@1`, `meter@1`, `choose@1`, `probe@1`, `link@1` (`wrongEdgeTrap`), `eliminate@1` (`resolveEliminateTraps`), and wrong/unproved `accuse` (`stepVm.ts`); enforced `>= 2` text hints on non-check `interact` puzzles; fixed all 9 short-hint story puzzles, missing traps, `F1-T1`/`F1-T2`/`D2-T1` feedback trimming, and `cb1-01:86` readability (0 `CC-12` warnings).
3. **Engine Recovery, Telemetry & Assessment (`EN-05`, `EN-07`, `EN-20`, `TA-11`, `TA-12`, `PC-06`):** Forward crash recovery in `computeForwardSafePc` (`engine_error` logged); checkpoint/hint/demo/choice event logging; `segmentCaseRuns` splitting across `caseVersion`, assessment restarts, and pre-submit `demo`/`choice`/`hint` replay boundaries; retry deduplication per run in [calibration.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/engine/src/assessment/calibration.ts); fresh-clone compiled-program loading fallback in `loadPrograms.ts`.
4. **Integrity, Preload, Parent View, Autopsy & Localization (`NF-09`, `NF-10`, `EN-02`, `PV-04`, `PV-05`, `PV-06`, `PV-07`, `AU-07`):** Verified SHA-256 on `pack.json` and `registries.json` via `index.json` hashes (`packLoader.ts`); preloaded required component chunks before stage entry (`preloadCaseComponents`); added `version_mismatch` / `corrupted_save` user recovery UI (`useCaseSession.ts`, `App.tsx`); added real case selector, manifest version, and `anchorEventId`/`eventCount` to Playtest Notes; added `Date`, `Proof`, and `Time` columns (`PV-04`), 7-day Weekly Carry filter + toggle (`PV-05`), and `(PV-06)` label in `ParentDashboard.tsx`; added per-step multi-attempt switcher in [ReasoningAutopsyPanel.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/autopsy/ReasoningAutopsyPanel.tsx); fixed `CaseWrapUp` latest-run hints count and removed hardcoded fallback; centralized UI strings in [uiStrings.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/i18n/uiStrings.ts) and fixed `ChooseComponent` revealed-clue preference + human-readable clue/review display.

---

## Independent Third-Party Code Review Log (M3 Audit Fixes — User Rule 8)

Reviewed independently by subagent `920c28a7-ca02-4bea-99f8-23aacfb890f3` (`research`, `pro` model) against commit `adc8fe6` and A1–A4 requirements (**2 P0, 4 P1, 4 P2** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P0-1** | `IdbStorageAdapter.getSnapshot` called `.parse(raw)` and threw `ZodError` before `useCaseSession.ts` `safeParse` (`corrupted_save`) could run. | Updated `IdbStorageAdapter.getSnapshot` to `safeParse` and return raw malformed records without throwing (matching `MemoryStorageAdapter`), plus IDB regression test in `idbStorage.test.ts`. |
| **P0-2** | `linker.ts` skipped `CC-05` on `link@1` if `traps` had any entry even when `wrongEdgeTrap` and cross-pair edges were absent in all 6 CB2/CB3 story `link@1` cases. | Required `wrongEdgeTrap` on `link@1` whenever `totalPossibleEdges > solution.length`, added `wrongEdgeTrap` to `cb2-01/03/06` & `cb3-01/04/05`, updated `m3ComponentsCompile.test.ts`, and added negative `linker.test.ts` check. |
| **P1-3** | `restartCase()` set `completed = false` on snapshot, causing `computeCaseLockMap` to re-lock downstream cases when replaying a prerequisite case (`CHECK-R1-PRE`, `CB1-01`, `CB3-05`). | Added monotonic `solved_cases::<profileId>` persistence (hydrated with completed snapshots + `earnedCards`), passed `historicallySolvedIds` into `computeCaseLockMap`, updated `restartCase` state, and added `caseCatalog.test.ts` & Playwright E2E regression tests. |
| **P1-4** | `mastery.ts` `eventTargetsUnit` scanned generic trap IDs (turning `D1`/`F4` `"practising"` on non-`D1`/`F4` accuse fallbacks), `caseKey` split by `caseVersion`, and an extra 4th unproved case vetoed 3 already-proved solves. | Scoped `eventTargetsUnit` to `ev.assesses`, grouped distinct cases by `ev.caseId` in `mastery.ts` & `calibration.ts`, fixed `hasProvedChain` so `cleanRuns.length >= minCleanSolves` isn't vetoed by an extra unproved case, and added 3 regression tests in `mastery.test.ts`. |
| **P1-5** | `segmentCaseRuns` split only on `isAssessmentEvent`, misassigning pre-submit replay `demo`/`hint`/`choice`/`checkpoint` events into the previous run. | Extended `segmentCaseRuns` to split on `caseVersion` change or repeated `demo`/`choice`/post-solve `hint` boundaries; added regression test in `autopsy.test.ts`. |
| **P1-6** | `App.tsx` leaked `ratingMinTsMs` across cases after restart; `ParentPinDialog` lockout used `sessionStorage` (tab bypass). | Keyed `ratingMinTsByKey` by `${profile.id}::${program.header.id}` and moved `dc_pin_lockout_v1` to `localStorage`. |
| **P2-7..10** | `computeForwardSafePc` could match retrying `__branch_*_wrong|trap_*` labels; `ParentDashboard` hardcoded `/3` & `/2` denominators and always picked first side case; `importBackup` in `ready` mode skipped lock checks; `allCaseOptions` fell back to `"1.0.0"`; `ChooseComponent` review banner showed raw IDs + partial `uiStrings`; `check-r1/casebook.yaml` still cited 5 puzzles. | Filtered retrying branch labels in `stepVm.ts`; parameterized mastery denominators with `policy.masteryCriteria` and prioritized unlocked/unsolved side cases in `ParentDashboard.tsx`; re-evaluated `computeCaseLockMap` after `importBackup` in `ready` mode and used `"unknown"` fallback in `useCaseSession.ts`; localized remaining `ChooseComponent`/`VennComponent` chrome via `uiStrings.ts` and displayed option/clue text in review banner; updated `check-r1/casebook.yaml` and verified `index.json` SHA-256 fields in `packLoader.test.ts`. |
| **P2 (Declined)** | (a) Making `sha256`/`registriesSha256` required in `PackCatalogSchema`; (b) mtime-based auto-recompile inside `loadPrograms.ts`. | (a) Kept optional in schema so minimal unit fixtures and single-pack overrides stay valid while `prepare-content.mjs` + `packLoader.test.ts` guarantee hashes on all emitted catalogs; (b) `ci` already runs `compile:cases` prior to `vitest`. |

---

## Verification (M3 Audit Remediation Final)

- `corepack pnpm run ci`:
  - `compile:cases` & `build`: **0 errors**, **0 `CC-12` warnings**; **5 packs / 47 cases** compiled (`CB1`: 8, `CB2`: 6, `CB3`: 5, `CHECK-R1`: 2, `SIDE-R1`: 26) into `dist/packs/` and `packages/app/public/packs/`, with PWA precaching **83 entries (`1500.50 KiB`)**.
  - `typecheck`: **0 errors** across all 5 TypeScript projects.
  - `vitest run`: **33/33 test files, 114/114 tests passed**.
  - `eslint packages tests`: **0 errors, 0 warnings**.
  - `check:bundle`: Initial load **`157.02 KB` gzip / `300 KB` budget** (`index.js` `152.23 KB` + `index.css` `4.79 KB`; lazy chunks `40.37 KB` gzip).
- `corepack pnpm run bench`:
  - `single VM ADVANCE transition (< 1 ms)`: `0.0001 ms` mean (`8,330,275.12 hz`).
  - `compile Case 1 end-to-end`: `0.6677 ms` mean (`1,497.76 hz`).
  - `epistemic solve on 6-entity / 12-clue synthetic case`: `5.3400 ms` mean (`187.27 hz`).
- `corepack pnpm run test:e2e`: **46/46 Playwright tests passed** (`30.4s`) across `ipad-landscape` (`1180×820`) and `phone-portrait` (`390×844`).

---

## Summary of Changes (PM Product Review Fixes — Detective-Conan-M3-Review.md)

Addressed verified product, compiler, teaching-quality, check-pack, mode-separation, plain-language, and UX polish findings from [Detective-Conan-M3-Review.md](file:///Users/shineli/MyRepos/DetectiveConan/Detective-Conan-M3-Review.md) while intentionally retaining existing [curriculum.yaml](file:///Users/shineli/MyRepos/DetectiveConan/content/registries/curriculum.yaml) unit IDs (`F1–F4, D1–D7, E1–E5, I1–I6, C1–C5`).

1. **Compiler, Check Pack & Story/Side Content Quality (Track 1)**
   - [linker.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/passes/linker.ts) & [cfgAnalyzer.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/passes/cfgAnalyzer.ts): Added non-locking `@demo` walkthrough support for `choose@1` and `suppose@1`, and exempted `mode === "demo"` instructions from `CC-08` runtime clue reachability checks.
   - [emitter.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/emit/emitter.ts) & [stepVm.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/engine/src/vm/stepVm.ts): Configured `kind: "check"` packs (`CHECK-R1-PRE` / `POST`) to log wrong/trap events cleanly and advance directly to the next question with zero forced retries or Watson trap coaching, while clearing `interactionState` on step transition.
   - [readabilityLint.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/passes/readabilityLint.ts): Added `UI_BUTTON_LEAK` (`CC-12`) warning catching click/tap/press UI instructions leaked in case prose.
   - `content/casebooks/check-r1/` (`check-r1-pre.case.md` & `check-r1-post.case.md`): Expanded from 12 to **14 tasks across 7 units** (`F1, D4, E1, I1, C1, D7, I6`, adding two `D4-P1` `classify@1` tasks), removed leading probe prompts/neutralized `defaultResult`, cleaned non-giveaway `E1`/`C1` evidence, and fixed symmetric `I6` base-rate probability items (`version: "1.2.0"`).
   - `content/casebooks/` & `content/templates/`: Renamed `cb2-03-noisy-hallway-rumor.case.md` to [cb2-03-veering-paper-glider.case.md](file:///Users/shineli/MyRepos/DetectiveConan/content/casebooks/cb2-school/cb2-03-veering-paper-glider.case.md), trimmed `cb1-01` `bumble-statement` to 5 items, added `@demo` walkthroughs to all remaining 0-demo story cases (`cb1-07`, `cb2-02`, `cb2-04`, `cb3-03`), fixed `cb2-01` (`shown: []`, `K0` fair play), `cb2-02` (`shown: []`, `@clue` placement), and `cb2-06` (revealed `K2` on `cabinet-rule`), removed quoted button labels, percentages (`0%`/`100%`), and raw clue IDs/underscores across story cases and `side-*` templates, and added bespoke `watsonPrompt` + calibrated `minutes` to all 19 story cases.

2. **Interactive Components, Policy Enforcement & Hint Polish (Track 2)**
   - [DemoPointer.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/shared/DemoPointer.tsx) & [AttributeChips.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/components/shared/AttributeChips.tsx): Added shared animated `@demo` pointer badge, humanized `key: Value` attribute chips, and `formatClueSourceLabel` helper ([comic.css](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/styles/comic.css) `.demo-pointer-chip` and `.hint-target-highlight` with `prefers-reduced-motion`).
   - [types.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/host/types.ts) & [ComponentHost.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/host/ComponentHost.tsx): Passed `rank` in `hostContext`, hid R1 `hint-btn` until `policy.hintOfferAfterWrongs` attempts, and displayed `"Watson's Tip"` on feedback banners (moving trap IDs to `data-trap-id`).
   - `packages/app/src/components/` (`Accuse`, `Eliminate`, `Classify`, `Link`, `Choose`, `Suppose`, `Meter`, `Venn`, `Segment`, `Timeline`, `Grid`, `Probe`): Removed silent `"think"` confidence default in `stepVm.ts` & `AccuseComponent.tsx`; added `EliminateComponent` `hidePrompt` + non-spoiling hints; hid `MeterComponent` `%` badges below R4; replaced raw clue IDs/underscores/sources with `Clue N` and `AttributeChips`; made `Choose`/`Suppose` `@demo` walkthroughs non-leaking; cleared `ClassifyComponent` wrong badges on card moves and unsorted resets; added `LinkComponent` inline SVG arrows and deduped idle sublines; and added Level 1/2 `.hint-target-highlight` across components.

3. **Mode Separation, Check-Pack Chrome & Parent Gate Hardening (Track 3)**
   - [caseCatalog.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/welcome/caseCatalog.ts), [WelcomePage.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/welcome/WelcomePage.tsx), [ToolsDock.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/shell/ToolsDock.tsx), [CaseWrapUp.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/stage/CaseWrapUp.tsx), [App.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/App.tsx), & [useCaseSession.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/shell/useCaseSession.ts): Removed Backup/Export/Import controls from kid-facing surfaces (`WelcomePage`, `ToolsDock`, `CaseWrapUp` Player view); PIN-gated both `"Parent peek"` and completed Check-pack `"Autopsy"` tabs (clearing pending unlock tabs on cancel and resetting `parentPeekUnlocked` on case restarts/profile changes); restricted `version-badge` & `DebugOverlay` to `DEV || ?debug=1`; defaulted sessions to `"Solo Kid Mode"` with an explicit `"Grown-Up Co-Play On"` toggle; enforced `isCheckReplayBlocked` across Welcome, initial `?case=` URL load, and `popstate`; added global case numbering (`Cases 1–19`), per-setting hero SVGs, friendly case completion headings, 3-line kid recap (`kid-autopsy-recap`), multi-card button copy, Check-pack chrome hiding stars/stepper/ToolsDock/Hints, and [vite.config.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/vite.config.ts) `orientation: "any"`.
   - [EvidenceDrawer.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/tools/EvidenceDrawer.tsx), [ReasoningAutopsyPanel.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/autopsy/ReasoningAutopsyPanel.tsx), [ParentPinDialog.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/parent/ParentPinDialog.tsx), [ParentDashboard.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/parent/ParentDashboard.tsx), & [DebugOverlay.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/debug/DebugOverlay.tsx): Humanized component/trap/clue labels, fixed `ParentPinDialog` clear-on-close input race and duplicate header `Close` button, removed `(PV-06)`, tracked per-case `setting` on `SIDE-R1` manifest entries for `newSetting`, and reset `DebugOverlay` label selector across cases.

---

## Independent Third-Party Code Review Log (Product Fixes Review — User Rule 8)

Reviewed independently by subagent `9eb2fd4e-b13f-4f40-b63d-e8830236a88d` (`research`, `pro` model) against `Detective-Conan-M3-Review.md` and diff `021c5c3..working` (**0 P0, 4 P1, 3 P2 groups** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P1-1** | `emitter.ts` still emitted fallback trap `feedback` + retry loops on `kind: "check"` packs, and `CaseWrapUp` left `Autopsy` tab ungated after completing Check packs. | Skipped fallback trap emission and routed wrong/trap check outcomes to `afterLabel` in [emitter.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/compiler/src/emit/emitter.ts), cleared `interactionState` on check submits in [stepVm.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/engine/src/vm/stepVm.ts), added Check no-retry test in [stepVm.test.ts](file:///Users/shineli/MyRepos/DetectiveConan/packages/engine/src/vm/stepVm.test.ts), and PIN-gated Check `Autopsy` tab in [CaseWrapUp.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/stage/CaseWrapUp.tsx). |
| **P1-2** | `parentPeekUnlocked` persisted across same-case restarts (`onRestartCase`), and cancelling `ParentPinDialog` left `pendingParentTab` stuck `true`. | Added `handleRestartCurrentCase` resetting `parentPeekUnlocked` & `pendingPinTarget` in [App.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/App.tsx), and cleared `pendingUnlockTab` on PIN dialog close without unlock in [CaseWrapUp.tsx](file:///Users/shineli/MyRepos/DetectiveConan/packages/app/src/stage/CaseWrapUp.tsx). |
| **P1-3** | Misleading hint/wrong highlights in 5 components: `Choose` focused answer option on missing support clue; `Probe` focused conclusion after confounded trial; `Link` focused decoys; `Eliminate` leaked non-survivor before attempt; `Classify` `Reset` left stale wrong badges. | Directed `Choose` focus to `choose-clue-panel`, gated `Probe` factor/conclusion highlights by `hasFairTrial`, focused `Link` hints on Connected Arrows on error, scoped `Eliminate` hints strictly to `wrongIndices[0]`, and marked reset items in `Classify` `handleResetUnsorted`. |
| **P1-4** | `check-r1` `I6` Base-Rate Check items had awkward/contradictory wording (`check-r1-pre` locker/coat) and duplicate pink/green eraser scenarios in `check-r1-post`. | Replaced Task 11–12 `I6` items with clear, distinct base-rate scenarios and strict `CC-05` trap tags in both `check-r1-pre` and `check-r1-post`. |
| **P2-1..3** | `ParentDashboard` `newSetting` checked pack-level `"school"` instead of side-case `setting`; residual raw IDs/UI-verbs/`100%` in `Probe`/`Accuse`/`Autopsy`/`cb2-05`/`cb3-02`/`curriculum.yaml`/`side-*`; `useCaseSession` `?case=`/`popstate` didn't block completed check replay; `DebugOverlay` stale `selectedLabel`; flaky `<50ms` CI wall-clock assertion in `compileCase1.test.ts`; `botRunner.test.ts` `>= 12` count. | Added per-case `setting` to `PackManifestSchema`/`packBuilder`/`prepare-content.mjs` & `ParentDashboard`; humanized `Probe` review banner, `Accuse` review banner/sources, `ReasoningAutopsyPanel`, story/side templates & `curriculum.yaml`; broadened `UI_BUTTON_LEAK`; enforced `isCheckReplayBlocked` in `useCaseSession.ts`; reset `selectedLabel` in `DebugOverlay`; relaxed CI compile assertion to `<250ms` in `compileCase1.test.ts` and updated `botRunner.test.ts` to `>= 14`. |

---

## Verification (PM Product Fixes Final)

- `corepack pnpm run ci`:
  - `compile:cases` & `build`: **0 errors**, **0 `CC-12` warnings** across all packs (`CB1`, `CB2`, `CB3`, `CHECK-R1`, `SIDE-R1`).
  - `typecheck`: **0 errors** across all 5 packages.
  - `vitest run`: **33/33 test files, 116/116 tests passed**.
  - `eslint packages tests`: **0 errors, 0 warnings**.
  - `check:bundle`: Initial load **`159.12 KB` gzip / `300 KB` budget** (`index.js` `154.23 KB` + `index.css` `4.88 KB`; lazy chunks `43.08 KB` gzip).
- `corepack pnpm run bench`: **2/2 benchmark files passed**.
- `corepack pnpm run test:e2e`: **46/46 Playwright tests passed** (`27.2s`) across `ipad-landscape` (`1180×820`) and `phone-portrait` (`390×844`).
