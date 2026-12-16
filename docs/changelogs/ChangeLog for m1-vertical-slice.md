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
   - `packages/adapters/src/loader/packLoader.ts`: pre-parse raw-byte SHA-256 verification (`NF-09`) with pure-TS FIPS 180-4 `sha256HexFallback` (supporting subarray offsets and non-HTTPS LAN origins where `crypto.subtle` is absent/rejected), engine/component refusal prior to Step 0 (`EN-01`), and `RuntimeRegistries` validation.
   - Root `package.json` & `packages/app/package.json`: added `preview:lan` (`vite preview --host 0.0.0.0 --port 4173 --strictPort`) for same-Wi-Fi iPad playtesting.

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
   - `tests/e2e/case1.spec.ts`: Welcome page catalog (8 cards, logic chips/formal subtitles, non-exclusive `<details>` disclosures, pillar filtering, S/M/L text scaling, `goBack`/`goForward` `popstate` sync, backup export/import), plus full Case 1 vertical slice including settings, traps `F1-T3` & `F1-T1`, mid-case reload recovery, Clue Board `<dialog>`, `@worked-item` hint, wrong-accusation star cost, Rank 1 Watson unproved gate, proved `K1+K2` accusation, Parent Peek telemetry, and Debug Overlay.

7. **Welcome & Casebook List Page (`@dc/core`, `@dc/compiler`, `content/`, `@dc/app`)**
   - Extended `CasebookManifestSchema` (`packages/core/src/schemas/registry.ts`) and `PackManifestSchema` (`packages/core/src/schemas/caseProgram.ts`) with backwards-compatible optional `description`, playable `summary`/`title`/`units`/`assesses`/`minutes`, and `upcoming` entries; enforced objective ID rank alignment in `CurriculumRegistrySchema`.
   - Extended `buildPackManifest` and `casec pack` (`packages/compiler/src/pack/packBuilder.ts`, `cli.ts`) to emit case metadata and validate upcoming curriculum unit IDs; populated `D2`–`D6` in `content/registries/curriculum.yaml` and the full Casebook 1 (`CB1-01`–`CB1-08`) lineup in `content/casebooks/cb1-airport/casebook.yaml`.
   - Added pure zero-I/O catalog projector `buildCasebookCatalog` / `filterCatalogCases` (`packages/app/src/welcome/caseCatalog.ts` + `caseCatalog.test.ts`), `WelcomePage` (`packages/app/src/welcome/WelcomePage.tsx`), shared `TopBar` + `BackupControls` (`packages/app/src/shell/BackupControls.tsx`), and sequence-guarded `?case=` / `popstate` routing in `useCaseSession.ts` with `"Cases"` / `"Back to Casebook"` navigation controls.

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

### Welcome & Casebook Page Review — Subagent `f025b7e2-217f-4661-b306-ba3795de78b1` (`pro` model)

**0 P0, 4 P1, 5 P2** reported and resolved:

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P1-1** | `.welcome-main` CSS used root `rem` font sizes instead of `em`, preventing S/M/L text scaling on `/`. | Converted `.welcome-main` typography, buttons, and status pills in `comic.css` to `em` and added E2E computed `fontSize` verification. |
| **P1-2** | `handlePopState` lacked navigation sequence guards, stranding users on `"Cannot start this case"` error screens and misreporting fetch errors via `reportStorageError`. | Added monotonic `navSeqRef` & `cachedMetaRef` in `useCaseSession.ts`, structured `canReturnToCasebook` error recovery (`App.tsx`), and clean loader errors on `popstate`. |
| **P1-3** | `D5`/`D6` in `curriculum.yaml` declared `opensAt: R2` and `rank: R2` under `.R1.a` IDs inside `rank: R1` Casebook 1. | Aligned `D5`/`D6` to `R1`, added `.R1.`–`.R4.` objective rank enforcement in `CurriculumRegistrySchema`, and switched `caseCatalog.ts` to match `manifest.rank`. |
| **P1-4** | Missing Welcome E2E coverage for `goBack`/`goForward`, hero CTA, S/M/L scaling, Welcome backup export/import, and legacy `PackManifest` unit tests. | Expanded `caseCatalog.test.ts` and `tests/e2e/case1.spec.ts` to cover all Welcome settings, `popstate`, CTA, and backup roundtrips across iPad and phone. |
| **P2-1..5** | Duplicated `TopBar`/backup file pickers (`--comic-red`/`--comic-green` undefined vars in `DebugOverlay`), empty topic chrome on legacy packs, static CTA/title, filter contrast & `@supports (interpolate-size)` guard, unused `speakText`/duplicated ready state. | Extracted shared `BackupControls.tsx`, parameterized `TopBar.tsx` for both Welcome and Case views, guarded empty topics, branched hero/wrap CTA text + `document.title`, fixed filter contrast + chip wrapping + `@supports`, and trimmed unused `useCaseSession.ts` state. |

### Non-HTTPS LAN Preview & SHA-256 Fallback Review — Subagent `48103ecf-528e-43ca-9051-9cf71d15b228` (`pro` model)

**0 P0, 0 P1, 4 P2** reported (**all codebase/test items resolved**; non-HTTPS `sw.js` secure-context scope documented in playtest handoff):

| Severity | Finding Summary | Resolution Implemented |
| :--- | :--- | :--- |
| **P2-1** | `sha256Hex` checked `if (subtle)` without verifying `typeof subtle.digest === "function"` or catching restricted-WebView rejections. | Added `typeof subtle?.digest === "function"` guard and `try/catch` fallthrough to `sha256HexFallback`. |
| **P2-2** | Plain HTTP LAN origins skip `[SecureContext]` Service Worker (`sw.js`) registration. | Noted in M1 Exit Gate checklist: LAN validates online iPad play, while offline/PWA launch test requires HTTPS. |
| **P2-3** | Subarray offset check only called `sha256HexFallback`; `crypto: undefined` and `subtle.digest` rejection untested. | Added `sha256Hex(slice)`, `globalThis.crypto = undefined`, and rejecting `subtle.digest` unit assertions in `packLoader.test.ts`. |
| **P2-4** | Changelog & verification snapshot needed update for `sha256HexFallback`, `preview:lan`, and updated bundle size. | Updated `ChangeLog for m1-vertical-slice.md` with post-fix verification results. |

---

## Verification Snapshot

Executed post-fix via `corepack pnpm run ci && corepack pnpm run bench && corepack pnpm run test:e2e` (exit code `0`):

- **Build & Typecheck:** All 5 TypeScript workspace packages (`@dc/core`, `@dc/compiler`, `@dc/engine`, `@dc/adapters`, `@dc/app`) built and passed `tsc --noEmit`; Vite PWA emitted `dist/sw.js` with 19 precache entries (`517.63 KiB`).
- **Unit & Integration Tests:** `21 / 21` files passed, `66 / 66` tests passed (`vitest run`).
- **Lint:** `eslint packages tests` passed with zero errors.
- **Bundle Budget (`NF-03`):** Initial load `131.40 KB gzip` / `300 KB` budget (`7.78 KB gzip` across lazy component chunks).
- **Benchmarks:** VM `ADVANCE` transition mean `0.0002 ms` (`4,513,982.82 hz`), Case 1 compile mean `1.3569 ms` (`736.98 hz`), 6-entity/12-clue epistemic solve mean `12.3998 ms` (`80.6466 hz`).
- **Playwright E2E:** `10 / 10` specs passed (`15.2s`) across `ipad-landscape` (`1180×820`) and `phone-portrait` (`390×844`).
