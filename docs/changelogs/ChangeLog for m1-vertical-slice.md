# ChangeLog for m1-vertical-slice

**Branch:** `m1-vertical-slice` (branched from `m0-spec-and-compiler` @ `33c1c0e`)  
**Milestone:** Phase M1 — Vertical Slice (Playable Case 1 on iPad Safari, React 19 PWA — Draft 1 Skyport Graphic Novel UI)

---

## Summary of Changes

1. **Core Contracts (`@dc/core`)**
   - Added compiled runtime component schemas (`CompiledClassifyConfigSchema`, `CompiledEliminateConfigSchema`, `CompiledAccuseConfigSchema`) in `packages/core/src/schemas/components.ts`.
   - Extended `VMSnapshotSchema` with backwards-compatible defaults (`earnedCards`, `carryPrompts`, `lastInteractionPc`, `activeFeedback`, and enriched `interactionState`) and added `PlayerSettingsSchema`, `ProfileSchema`, `EarnedCardRecordSchema`, `CarryItemRecordSchema`, `StorageMetaRecordSchema`, `StorageExportBundleSchema`, and `RuntimeRegistriesSchema` in `packages/core/src/schemas/caseProgram.ts`.
   - Added safe `evaluateVmValue()` (supporting parenthesized boolean expressions cleanly) in `packages/core/src/expr/vmCondition.ts`.

2. **Pure Step VM, Proof Checker & Bot (`@dc/engine`)**
   - `packages/engine/src/assessment/proofCheck.ts`: `verifyProof`, `evaluateClassify`, `evaluateEliminate`, `getRevealedAttributeRefs`, and `getVisibleEntityAttributes` (hides unrevealed entity attributes until revealed by `world.shown` or unlocked clues).
   - `packages/engine/src/assessment/eventLog.ts`: structured `PlayEvent` builder (`EN-06`).
   - `packages/engine/src/vm/stepVm.ts`: pure zero-I/O `initVM` and `reduceVM` covering all v0.1 instructions, `@demo` lock preservation, retry draft preservation, R1 teaching policy (3-step hint ladder + `@worked-item`, wrong-item highlights, Rank 1 Watson pre-accusation proof gate `TA-04`, star cost `TA-08`), explicit beat-boundary `safeReturnPc` tracking (`EN-20`), `EN-19` debug actions, and anchored SemVer compatibility checking (`EN-01`).
   - `packages/engine/src/bot/botRunner.ts`: deterministic playthrough bot verified for continuous vs. per-step JSON snapshot round-trip equivalence across 6 Case 1 scenarios (`happy_path`, `F1-T1`, `F1-T3`, `unproved_accuse_then_prove`, `wrong_accuse_then_prove`, `use_all_hints`).

3. **Injectable Browser I/O Adapters (`@dc/adapters`)**
   - `packages/adapters/src/storage/`: `StoragePort`, `AsyncWriteQueue`, `IdbStorageAdapter` (`idb` multi-store atomic `readwrite` transactions across `profiles`, `snapshots`, `events`, `cards`, `carryQueue`, `meta`, full schema-validated `exportAll`/`importAll`, `requestPersistentStorage`), and `MemoryStorageAdapter` test double.
   - `packages/adapters/src/speech/`: `SpeechPort`, `WebSpeechAdapter` (iOS Safari gesture unlock + `cancel()` + 30 ms delay + voice ranking + rapid-burst race protection), and `MockSpeechAdapter`.
   - `packages/adapters/src/loader/packLoader.ts`: pre-parse raw-byte SHA-256 verification (`NF-09`), engine/component refusal prior to Step 0 (`EN-01`), and `RuntimeRegistries` validation.

4. **Content Prep & Bundle Checks (`scripts/`)**
   - `scripts/prepare-content.mjs`: compiles Casebook 1 packs via `casec` and exports validated runtime `registries.json` into `dist/` and `packages/app/public/` (gitignored).
   - `scripts/check-bundle-size.mjs`: enforces initial gzipped load strictly `< 300 KB` (`NF-03`).

5. **React 19 PWA — Draft 1 Skyport Graphic Novel (`@dc/app`)**
   - `packages/app/index.html`, `vite.config.ts`, PNG iOS/PWA icons (`apple-touch-icon.png` 180×180, `icon-192.png` 192×192, `icon-512.png` 512×512) & `vite-plugin-pwa` offline Workbox precaching.
   - Shell & Stage: `TopBar` (6-beat strip, stars, Read-Aloud toggle, S/M/L text scale, 5-tap Debug trigger), `ToolsDock`, `IpadInstallBanner`, `ErrorBoundary`, `StagePanel` (Gate 7 Ligne Claire backdrop + placeholder fallback + dynamic actor spacing & active speaker highlight), `DialogueBubble` (typewriter + speaker tail), and `CaseWrapUp` (Casebook card award, Carry prompt, Player/Parent Peek toggle, Backup Export/Import).
   - Slide-over native `<dialog>` `EvidenceDrawer` (top-layer `showModal()`, `100svh`, pointer-bounds light-dismiss fallback, `overscroll-behavior: contain`, keyboard arrow tabs).
   - `ComponentHost`, `usePickOrDrag` dual-input hook (scoped `touch-action: none`, GPU `translate3d` ghost, `elementsFromPoint`), lazy-loaded `classify@1`, `eliminate@1`, `accuse@1`, `ComponentSandbox` (`?sandbox=...`), and `DebugOverlay`.

6. **Playwright E2E Suite (`tests/e2e/`)**
   - `playwright.config.ts`: `ipad-landscape` (`1180×820`) and `phone-portrait` (`390×844`) touch projects.
   - `tests/e2e/components.spec.ts`: sandbox drag + tap verification for all 3 M1 components.
   - `tests/e2e/case1.spec.ts`: full Case 1 vertical slice including settings, traps `F1-T3` & `F1-T1`, mid-case reload recovery, Clue Board `<dialog>`, `@worked-item` hint, wrong-accusation star cost, Rank 1 Watson unproved gate, proved `K1+K2` accusation, Backup JSON export/import roundtrip, Parent Peek telemetry, and Debug Overlay.

---

## Independent Third-Party Code Review Log (User Rule 8)

Reviewed independently by subagent `bfe1365c-f109-429e-a197-20d60d079ae5` (`pro` model) against `tech_plan.md`, `ui_draft_1_skyport_comic.html`, and Modern Web Guidance / iOS Safari constraints (**0 P0, 8 P1, 10 P2** reported):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P1-1** | Cross-component `onDraftChange` calls inside React `setState` updaters & missing `<LoadedComponent key>` on reset/replay. | Computed next state via refs before calling `setState` + `onDraftChange` sequentially in `ClassifyComponent` & `EliminateComponent`; added `key={${instruction.id}:${resetNonce}}` in `ComponentHost` and cleared locked selection in `usePickOrDrag`. |
| **P1-2** | Nested buttons inside `touch-action: none` container, card padding click gap, and `< 44px` touch buttons. | Scoped `touch-action: none` strictly to `.draggable-card__handle` button (containing badges), made `"Read"` a sibling outside it, and enforced `>= 44×44px` across card, drawer tabs, `DialogueBubble`, `Size`, and `Move back here` buttons. |
| **P1-3** | Full-height `StagePanel` crowded iPad landscape during interactive `play` & wrapped mobile `ToolsDock` clipped submit buttons on `390×844`. | Dedicated full viewport to `ComponentHost` during `play`/`accuse` beats; added `scroll-margin-bottom: 6.5rem`, compact 1-row mobile dock, and increased mobile `.stage-main` bottom padding. |
| **P1-4** | `EliminateComponent` ignored `wrongIndices` (`showWrongItems: true`) and lacked worked-hint badge. | Rendered crimson border + `"Check clue!"` pill for `wrongSet` indices and `"Worked hint (Locked)"` pill for locked hint items. |
| **P1-5** | `safeReturnPc` (`EN-20`) misdetected beat changes across `SELECT_CHOICE`, `JUMP_TO_LABEL`, and non-linear jumps. | Replaced `fromPreviousAdvance` heuristic with explicit `lastBeat` tracking in `stepVm.ts` + added cross-beat `JUMP_TO_LABEL` regression test. |
| **P1-6** | Storage error swallowing, unvalidated `awardCard`/`carryItem` in `commitStep`, sticky `openDB` failure, intermediate `await` in `importAll`, missing IDB `importAll` test. | Added error logging + dismissible `storageWarning` banner in `useCaseSession`, schema-validated `commitStep` payloads, reset `dbPromise = null` on openDB error, queued synchronous IDB clear+put writes, collected array effects, and added `IdbStorageAdapter.importAll()` unit test. |
| **P1-7** | Hardcoded Case 1 copy (`"Captain Bumble"`) in Host/Drawer/Accuse & SVG-only iOS `apple-touch-icon`. | Sourced prompts/attributes dynamically from `CaseProgram` (`promptKey`, all visible entity attrs, generic fallback strings); generated `180×180`, `192×192`, and `512×512` PNG icons in `packages/app/public/` and wired them in `index.html` + `vite.config.ts`. |
| **P1-8** | Changelog stale & E2E missing star-cost (`TA-08`), `@worked-item` (`PC-04`), settings toggles, and backup export/import checks. | Updated changelog and expanded `tests/e2e/case1.spec.ts` to assert Read-Aloud/Text Size toggles, `@worked-item` hint, wrong-accusation star cost (`3 -> 2`), and Backup JSON Export/Reset/Import restore. |
| **P2-1..10** | Parenthesized `@set` exprs (`(a == 1)`), SemVer `$` anchor, `activeFeedback` stacking on unproved intercept, `MAX_SILENT_STEPS` recovery, `WebSpeechAdapter` `unlock`/`speak` try/catch, manual `"Read line"` gated by auto-TTS, `BASE_URL` asset paths, latest `provedEvent`, active speaker highlight, Drawer tabpanel & `vitest.config.ts` duplicate keys. | Applied all P2 cleanups across `vmCondition.ts`, `stepVm.ts`, `webSpeech.ts`, `useCaseSession.ts`, `App.tsx`, `StagePanel.tsx`, `CaseWrapUp.tsx`, `EvidenceDrawer.tsx`, `ToolsDock.tsx`, `host/types.ts`, and `vitest.config.ts` with regression assertions. |

---

## Verification Snapshot

Executed post-fix via `corepack pnpm run ci && corepack pnpm run bench && corepack pnpm run test:e2e` (exit code `0`):

- **Build & Typecheck:** All 5 TypeScript workspace packages (`@dc/core`, `@dc/compiler`, `@dc/engine`, `@dc/adapters`, `@dc/app`) built and passed `tsc --noEmit`; Vite PWA emitted `dist/sw.js` with 19 precache entries.
- **Unit & Integration Tests:** `20 / 20` files passed, `58 / 58` tests passed (`vitest run`).
- **Lint:** `eslint packages tests` passed with zero errors.
- **Bundle Budget (`NF-03`):** Initial load `125.24 KB gzip` / `300 KB` budget (`7.77 KB gzip` across lazy component chunks).
- **Benchmarks:** VM `ADVANCE` transition mean `0.0001 ms` (`8,877,807.43 hz`), Case 1 compile mean `0.4571 ms` (`2,187.80 hz`), 6-entity/12-clue epistemic solve mean `6.1651 ms` (`162.20 hz`).
- **Playwright E2E:** `8 / 8` specs passed (`11.8s`) across `ipad-landscape` (`1180×820`) and `phone-portrait` (`390×844`).
