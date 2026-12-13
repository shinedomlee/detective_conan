# ChangeLog for m0-spec-and-compiler

**Branch:** `m0-spec-and-compiler` (branched from `main`)  
**Scope:** Phase M0 — Monorepo bootstrap, Curriculum & Case Program Zod v4 schemas (`@dc/core`), Clue Logic & VM expression evaluators, Teaching Policy, Pillar 1 / D1 registries (`content/`), Case 1 `.case.md` script, and the `casec` 2-pass compiler + epistemic backtracking solver + SHA-256 pack bundler (`@dc/compiler`).

---

## Full Overview of Changes on Branch

1. **Workspace, Toolchain & Documentation Consistency**
   - Initialized local Git repo (`main` baseline commit `c5f804b`, development branch `m0-spec-and-compiler`).
   - Configured `pnpm` monorepo (`pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`, `vitest.config.ts`, `eslint.config.mjs`, `.github/workflows/ci.yml`).
   - Updated [tech_plan.md](../../tech_plan.md) with local repo path, fixed `Pillar1_Foundation.md` link, and locked **UI Draft 1 (Skyport Graphic Novel)** for M1.
   - Synced [content/guides/Pillar1_Foundation.md](../../content/guides/Pillar1_Foundation.md) from root `Pillar1_Foundation.md`.

2. **`@dc/core` (`packages/core`) — Pure Schemas, Expressions, Policy & Logging**
   - `src/logging/logger.ts`: `ClockPort`, `LoggerPort`, bounded `RingBufferLogger` (500-entry default cap).
   - `src/schemas/registry.ts`: Zod v4 schemas for `curriculum.yaml`, `cast.yaml`, `settings.yaml`, and `casebook.yaml`.
   - `src/schemas/components.ts`: `z.strictObject` schemas for `classify@1`, `eliminate@1`, `accuse@1` + Draft 2020-12 JSON Schema export (`z.toJSONSchema`).
   - `src/schemas/caseProgram.ts`: Case Program v0.1, `Instruction` union, `InteractionResult`, `VMSnapshot`, `PlayEvent`, and `PackManifest`.
   - `src/expr/clueLogic.ts` & `src/expr/vmCondition.ts`: Zero-`eval` recursive-descent parsers, symbol validator, and evaluators.
   - `src/policy/teachingPolicy.ts`: Rank 1 vs Rank 2+ teaching policies (`TA-01`).

3. **Content Registries & Case 1 (`content/`)**
   - `content/registries/curriculum.yaml`: 5-pillar definition + complete `F1`–`F4` and seeded `D1` units, objectives, traps, `defaultTraps` matrices, patterns, and Casebook cards.
   - `content/registries/cast.yaml` & `settings.yaml`: Recurring cast and airport/school/kitchen settings.
   - `content/briefs/case-brief-template.md` & `cb1-01-lost-boarding-pass.brief.md`.
   - `content/casebooks/cb1-airport/casebook.yaml` & `cb1-01-lost-boarding-pass.case.md`: Full 6-beat Case 1 with Captain Bumble's 6 sentences, item 2 `@demo` lock, `F1-T1`/`F1-T2`/`F1-T3` traps, and `K1` + `K2` proof chain.

4. **`@dc/compiler` (`packages/compiler`) — Pure `casec` Pipeline & CLI**
   - `src/parser/casefileParser.ts`: Multi-error Casefile v0.1 parser using `yaml` `LineCounter` with exact line/col diagnostics (`CC-01`).
   - `src/passes/linker.ts`: 2-pass linker resolving `@demo` locks, pattern defaults, `CC-02`–`CC-05` & `CC-11` checks, and `mustRevealed` clue tracking.
   - `src/solver/epistemicSolver.ts`: Injectable `SolverPort` + `EpistemicBacktrackingSolver` with typed/sentinel domains, connected-component factoring, component memoization, prefix pruning, and minimal proof-set enumeration (`CC-06`, `CC-07`, `CC-10`).
   - `src/emit/emitter.ts` & `src/pack/packBuilder.ts`: Deterministic string-table extraction (`CC-13`), lexicographical canonical JSON (`CC-17`), and Web Crypto SHA-256 `pack.json` manifest builder (`NF-09`).
   - `src/compile.ts` & `src/cli.ts`: Pure `compileCasefile` orchestrator + thin Node CLI (`casec compile`, `casec pack`).

---

## Independent Third-Party Code Review & Resolutions (User Rule 8)

Reviewed by independent subagent (`a797270b-907e-4059-85b1-c2ba29283930`) against M0 requirements; 0 `P0`, 5 `P1`, and 3 `P2` findings were reported and resolved:

| Severity | Finding | Resolution |
| :--- | :--- | :--- |
| **P1** | `revealedCluesBefore` leaked clues placed inside `@on trap` / `@on wrong` branches into `CC-06` accusation checks | Isolated non-`@on correct` outcome branches with a cloned `Set` in `linker.ts` (`validateOutcomeBranch`); added regression test in `linker.test.ts`. |
| **P1** | Multiple `::: accuse` blocks on the same `unknown` collided in labels/IDs; `allowCantTell: true` accusations failed `CC-06` | Added per-target occurrence indexing (`accuse_<unknown>_2`, etc.) across `linker.ts` and `emitter.ts`, and updated `epistemicSolver.ts` to allow `surviving.size >= 1` (including truth) when `allowCantTell: true`. |
| **P1** | Branchless interactions/accusations omitted `outcomes.correct`, `outcomes.else`, and `__after_*` labels | Updated `emitOutcomeHandlers` in `emitter.ts` to always emit `outcomes.else`, `outcomes.correct`, and `__after_*` labels; verified in `compileCase1.test.ts`. |
| **P1** | `CC-03` skipped `<collection>.<attr>` attribute checks on `world.shown`/`clue.reveals`, symbol validation in `clue.logic`, and trap validation on non-`classify@1` blocks | Enforced strict 2-segment `<collection>.<attr>` existence checks, added shared `validateClueLogicSymbols` in `clueLogic.ts`, and validated `@on trap` on all `interact`/`accuse` blocks. |
| **P1** | `UNREVEALED_SENTINEL` broke numeric `<`/`<=`/`>`/`>=` comparisons, created a 3rd boolean state, and `in_list` skipped time normalization | Exported `UNREVEALED_SENTINEL` from `@dc/core`, guarded relational comparisons against it, normalized `in_list` terms, and added typed boolean (`[true, false]`) and numeric/time boundary domains in `epistemicSolver.ts`. |
| **P2** | `z.object` stripped unknown component config keys; `@set`, `choice`, multiple `@demo`, and `assesses`/`hints` gaps | Switched component schemas to `z.strictObject`; validated `@set` via `parseVmCondition`, `choice` option texts/labels & duplicate IDs, multiple `@demo` items (`demoLockedIndices`), and `assesses`/`hints` arrays. |
| **P2** | Parser edge cases (`splitQuotedArgs` unterminated quotes, `@note fixed` flag scan, extra directive args, frontmatter error line `1`) | Tightened `splitQuotedArgs` quote checking, exact directive arities, `args[3] === "fixed"` on `@note`, and YAML `LineCounter` lookup for frontmatter Zod errors. |
| **P2** | Solver DRY/budget/perf issues (12-clue synthetic case hit 20k eval cap), duplicate `@on` handlers, fallback actor & cast casing, `pack` manifest cross-checks | Shared `walkClueAst` in `clueLogic.ts`; added revealed-clue short-circuit, connected-component factoring, component memoization, prefix pruning, and pure-reveal filtering in `epistemicSolver.ts` (`5.00 ms` mean); rejected duplicate `@on` branches, normalized `resources.cast`, and added pack duplicate/header checks in `packBuilder.ts` & `cli.ts`. |

---

## Verification Snapshot
- `corepack pnpm run ci`: **PASS** (build + strict typecheck + 13 Vitest suites / 40 tests + ESLint 0 errors + `casec pack` producing `dist/packs/cb1-airport/pack.json`).
- `corepack pnpm run bench`: **PASS** (`compile Case 1 end-to-end`: `0.45 ms` mean; `epistemic solve on 6-entity / 12-clue synthetic case`: `5.00 ms` mean).
