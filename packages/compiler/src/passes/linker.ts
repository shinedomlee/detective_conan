import {
  AccuseConfigSchema,
  ClassifyConfigSchema,
  COMPONENT_SCHEMAS,
  EliminateConfigSchema,
  getVennRegionIds,
  isKnownComponentId,
  parseClueLogic,
  parseVmCondition,
  validateClueLogicSymbols,
  type Beat,
  type CastRegistry,
  type ClassifyConfig,
  type CurriculumRegistry,
  type SettingsRegistry,
} from "@dc/core";
import type { Diagnostic } from "../diagnostics.js";
import type {
  BodyNodeAst,
  CasefileAst,
  CasefileFrontmatter,
  OutcomeBranchAst,
  SceneAst,
} from "../parser/casefileParser.js";

export interface Registries {
  curriculum: CurriculumRegistry;
  cast: CastRegistry;
  settings: SettingsRegistry;
}

export interface LinkedInteraction {
  id: string;
  component: string;
  pattern?: string | undefined;
  assesses: string[];
  config: Record<string, unknown>;
  hints: string[];
  demoItemIndices: number[];
}

export interface LinkedAccusation {
  id: string;
  unknown: string;
  beat: Beat;
  line: number;
  revealedCluesBefore: string[];
  allowCantTell: boolean;
  cantTellExpected: boolean;
}

export interface LinkedCasefile {
  file: string;
  frontmatter: CasefileFrontmatter;
  scenes: SceneAst[];
  labels: Set<string>;
  interactions: Map<string, LinkedInteraction>;
  demoTargets: Map<BodyNodeAst, { interactId: string; demoItemIndex: number }>;
  accusations: LinkedAccusation[];
}

const CANONICAL_BEATS: readonly Beat[] = ["hook", "model", "try", "prove", "name", "carry"];

function findUnitTrap(curriculum: CurriculumRegistry, trapId: string) {
  const unitPrefix = trapId.split("-")[0] ?? "";
  return curriculum.units[unitPrefix]?.traps[trapId];
}

function findUnitObjective(curriculum: CurriculumRegistry, objId: string) {
  const unitPrefix = objId.split(".")[0] ?? "";
  return { unitPrefix, objective: curriculum.units[unitPrefix]?.objectives[objId] };
}

function findUnitPattern(curriculum: CurriculumRegistry, patternId: string) {
  const unitPrefix = patternId.split("-")[0] ?? "";
  return curriculum.units[unitPrefix]?.patterns[patternId];
}

export function extractWorldCollections(
  fm: CasefileFrontmatter
): Record<string, Record<string, Record<string, string | number | boolean>>> {
  const collections: Record<string, Record<string, Record<string, string | number | boolean>>> = {};
  if (!fm.world) return collections;
  for (const [key, val] of Object.entries(fm.world)) {
    if (key === "shown" || key === "unknown" || key === "truth" || key === "order") continue;
    if (val && typeof val === "object" && !Array.isArray(val)) {
      collections[key] = val as Record<string, Record<string, string | number | boolean>>;
    }
  }
  return collections;
}

function resolveComponentId(raw: string): string {
  return raw.includes("@") ? raw : `${raw}@1`;
}

export interface LinkResult {
  linked: LinkedCasefile | null;
  diagnostics: Diagnostic[];
}

export function linkCasefile(ast: CasefileAst, registries: Registries): LinkResult {
  const diagnostics: Diagnostic[] = [];
  if (!ast.frontmatter) {
    return { linked: null, diagnostics };
  }
  const fm: CasefileFrontmatter = ast.frontmatter;
  const frontmatter: CasefileFrontmatter = fm;

  const file = ast.file;
  const labels = new Set<string>();
  const choiceIds = new Set<string>();
  const interactBlocks = new Map<
    string,
    {
      node: Extract<BodyNodeAst, { kind: "interact" }>;
      beat: Beat;
      demoLockedIndices: Set<number>;
    }
  >();
  const demos: Array<{ node: Extract<BodyNodeAst, { kind: "demo" }> }> = [];

  // Pass 1: Symbol collection
  function collectFromNodes(nodes: BodyNodeAst[], beat: Beat): void {
    for (const node of nodes) {
      if (node.kind === "label") {
        if (labels.has(node.name)) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `Duplicate label '{#${node.name}}'.`,
          });
        } else {
          labels.add(node.name);
        }
      } else if (node.kind === "choice") {
        if (choiceIds.has(node.id)) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `Duplicate choice ID '${node.id}'.`,
          });
        } else {
          choiceIds.add(node.id);
        }
      } else if (node.kind === "interact") {
        if (interactBlocks.has(node.id)) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `Duplicate interaction ID '${node.id}'.`,
          });
        } else {
          interactBlocks.set(node.id, { node, beat, demoLockedIndices: new Set() });
        }
        for (const branch of node.outcomes) {
          collectFromNodes(branch.body, beat);
        }
      } else if (node.kind === "accuse") {
        for (const branch of node.outcomes) {
          collectFromNodes(branch.body, beat);
        }
      } else if (node.kind === "demo") {
        demos.push({ node });
      }
    }
  }

  for (const scene of ast.scenes) {
    collectFromNodes(scene.nodes, scene.beat);
  }

  // Pass 2: Header & Registry references (CC-03)
  const settingDef = registries.settings.settings[fm.setting];
  if (!settingDef) {
    diagnostics.push({
      code: "CC-03",
      severity: "error",
      file,
      line: 1,
      column: 1,
      message: `Unknown setting '${fm.setting}' not found in settings.yaml.`,
    });
  }

  const headerUnitSet = new Set(fm.units);
  for (const unitId of fm.units) {
    if (!registries.curriculum.units[unitId]) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `Unknown curriculum unit '${unitId}'.`,
      });
    }
  }

  for (const objId of fm.assesses) {
    const { unitPrefix, objective } = findUnitObjective(registries.curriculum, objId);
    if (!objective) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `Unknown objective '${objId}' in frontmatter 'assesses'.`,
      });
    } else if (!headerUnitSet.has(unitPrefix)) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `Objective '${objId}' does not belong to case 'units' (${fm.units.join(", ")}).`,
      });
    }
  }

  const castSet = new Set(fm.cast.map((c) => c.toLowerCase()));
  for (const actor of castSet) {
    if (!registries.cast.actors[actor]) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `Cast member '${actor}' not found in cast.yaml.`,
      });
    }
  }

  // World & clues validation
  const collections = extractWorldCollections(fm);

  function validateCollectionAttrRef(ref: string, contextLabel: string): void {
    const parts = ref.split(".");
    const colName = parts[0];
    const attrName = parts[1];
    if (parts.length !== 2 || !colName || !attrName) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `${contextLabel} '${ref}' must have exact '<collection>.<attribute>' format.`,
      });
      return;
    }
    const col = collections[colName];
    if (!col) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `${contextLabel} '${ref}' references unknown collection '${colName}'.`,
      });
      return;
    }
    const hasAttr = Object.values(col).some((row) =>
      Object.prototype.hasOwnProperty.call(row, attrName)
    );
    if (!hasAttr) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `${contextLabel} '${ref}' references unknown attribute '${attrName}' on collection '${colName}'.`,
      });
    }
  }

  if (fm.world) {
    for (const shownRef of fm.world.shown) {
      validateCollectionAttrRef(shownRef, "world.shown entry");
    }
    for (const [uName, uDef] of Object.entries(fm.world.unknown)) {
      const col = collections[uDef.one_of];
      if (!col) {
        diagnostics.push({
          code: "CC-03",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: `world.unknown.${uName}.one_of references unknown collection '${uDef.one_of}'.`,
        });
      } else {
        const truthVal = fm.world.truth[uName];
        if (!truthVal || !col[truthVal]) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: 1,
            column: 1,
            message: `world.truth.${uName} ('${truthVal ?? ""}') is missing or not in collection '${uDef.one_of}'.`,
          });
        }
      }
    }
  }

  const clueMap = fm.clues ?? {};
  for (const [clueId, clue] of Object.entries(clueMap)) {
    if (clue.by && !castSet.has(clue.by.toLowerCase())) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `Clue '${clueId}' references unknown witness '${clue.by}' not in case cast.`,
      });
    }
    if (clue.reveals) {
      for (const rev of clue.reveals) {
        validateCollectionAttrRef(rev, `Clue '${clueId}' reveals`);
      }
    }
    if (clue.logic) {
      try {
        const astExpr = parseClueLogic(clue.logic);
        const symbolErrs = validateClueLogicSymbols(
          astExpr,
          fm.world?.unknown ?? {},
          collections,
          fm.world?.order
        );
        for (const errMsg of symbolErrs) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: 1,
            column: 1,
            message: `Clue '${clueId}' logic reference error: ${errMsg}`,
          });
        }
      } catch (err) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: `Clue '${clueId}' logic syntax error: ${(err as Error).message}`,
        });
      }
    }
  }

  const DEMO_SUPPORTED_COMPONENTS = new Set([
    "classify@1",
    "venn@1",
    "segment@1",
    "timeline@1",
    "suppose@1",
    "choose@1",
    "link@1",
    "meter@1",
  ]);
  const NON_LOCKING_DEMO_COMPONENTS = new Set(["choose@1", "suppose@1"]);

  function getDemoArrayField(componentId: string): string {
    if (componentId === "timeline@1") return "events";
    if (componentId === "link@1") return "solution";
    if (componentId === "suppose@1") return "statements";
    if (componentId === "choose@1") return "options";
    return "items";
  }

  // Resolve @demo forward links and mark locked item indices
  const demoTargets = new Map<BodyNodeAst, { interactId: string; demoItemIndex: number }>();
  const seenDemoItemByInteract = new Map<string, Set<number>>();
  for (const { node } of demos) {
    const target = interactBlocks.get(node.interactId);
    if (!target) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `@demo references unknown interaction '${node.interactId}'.`,
      });
      continue;
    }
    const targetCompId = resolveComponentId(target.node.component);
    if (!DEMO_SUPPORTED_COMPONENTS.has(targetCompId)) {
      diagnostics.push({
        code: "CC-02",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `@demo '${node.interactId}' targets '${target.node.component}', which does not support item demos.`,
      });
      continue;
    }
    const rawItems = target.node.rawConfig[getDemoArrayField(targetCompId)];
    if (!Array.isArray(rawItems) || node.itemNumber > rawItems.length) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `@demo '${node.interactId}' item ${node.itemNumber} is out of bounds.`,
      });
      continue;
    }
    const itemIdx = node.itemNumber - 1;
    const seenItems = seenDemoItemByInteract.get(node.interactId) ?? new Set<number>();
    if (seenItems.has(itemIdx)) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Duplicate @demo targeting '${node.interactId}' item ${node.itemNumber}.`,
      });
      continue;
    }
    seenItems.add(itemIdx);
    seenDemoItemByInteract.set(node.interactId, seenItems);
    demoTargets.set(node, { interactId: node.interactId, demoItemIndex: itemIdx });
    if (!NON_LOCKING_DEMO_COMPONENTS.has(targetCompId)) {
      target.demoLockedIndices.add(itemIdx);
      if (target.demoLockedIndices.size >= rawItems.length) {
        diagnostics.push({
          code: "CC-02",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `@demo locks every item in '${node.interactId}', leaving no unlocked items for Play.`,
        });
      }
    }
  }

  // Validate 6-beat arc ordering (CC-04)
  const seenBeats = new Set<Beat>();
  let lastBeatRank = -1;
  for (const scene of ast.scenes) {
    const idx = CANONICAL_BEATS.indexOf(scene.beat);
    if (idx < lastBeatRank) {
      diagnostics.push({
        code: "CC-04",
        severity: "error",
        file,
        line: scene.span.line,
        column: scene.span.column,
        message: `Scene beat '${scene.beat}' appears out of canonical order (hook -> model -> try -> prove -> name -> carry).`,
      });
    }
    lastBeatRank = idx;
    seenBeats.add(scene.beat);
  }
  if (fm.kind === "check") {
    if (!seenBeats.has("try") && !seenBeats.has("prove")) {
      diagnostics.push({
        code: "CC-04",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: "Check-pack Casefile must contain at least one scene with '{beat: try}' or '{beat: prove}'.",
      });
    }
  } else {
    for (const reqBeat of CANONICAL_BEATS) {
      if (!seenBeats.has(reqBeat)) {
        diagnostics.push({
          code: "CC-04",
          severity: "error",
          file,
          line: 1,
          column: 1,
          message: `Missing required beat '${reqBeat}' in Casefile.`,
          suggestion: `Add a scene heading with '{beat: ${reqBeat}}'.`,
        });
      }
    }
  }

  // Validate interactions, pattern defaults, component schemas, traps (CC-02, CC-05, CC-11)
  const linkedInteractions = new Map<string, LinkedInteraction>();
  const assessedUnitsInPractice = new Set<string>();

  function validateOutcomeDeclarations(outcomes: OutcomeBranchAst[], blockLabel: string): void {
    const seenKinds = new Set<string>();
    for (const branch of outcomes) {
      const key = branch.kind === "trap" ? `trap:${branch.trapTag ?? ""}` : branch.kind;
      if (seenKinds.has(key)) {
        diagnostics.push({
          code: "CC-01",
          severity: "error",
          file,
          line: branch.span.line,
          column: branch.span.column,
          message: `Duplicate '@on ${branch.kind === "trap" ? `trap ${branch.trapTag ?? ""}` : branch.kind}' handler on ${blockLabel}.`,
        });
      }
      seenKinds.add(key);

      if (branch.kind === "trap" && branch.trapTag) {
        if (!findUnitTrap(registries.curriculum, branch.trapTag)) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: branch.span.line,
            column: branch.span.column,
            message: `Unknown trap tag '${branch.trapTag}' in '@on trap' on ${blockLabel}.`,
          });
        }
      }
    }
  }

  function checkUnreachableTrapHandlers(
    outcomes: OutcomeBranchAst[],
    reachableTraps: ReadonlySet<string>,
    interactId: string
  ): void {
    for (const branch of outcomes) {
      if (branch.kind === "trap" && branch.trapTag && findUnitTrap(registries.curriculum, branch.trapTag)) {
        if (!reachableTraps.has(branch.trapTag)) {
          diagnostics.push({
            code: "CC-11",
            severity: "error",
            file,
            line: branch.span.line,
            column: branch.span.column,
            message: `Unreachable '@on trap ${branch.trapTag}' on '${interactId}' (no unlocked item can trigger it).`,
            suggestion: "Ensure at least one non-demo item can trigger this trap.",
          });
        }
      }
    }
  }

  for (const [id, entry] of interactBlocks.entries()) {
    const { node, beat, demoLockedIndices } = entry;
    if (id.startsWith("accuse_")) {
      diagnostics.push({
        code: "CC-02",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Interaction id '${id}' cannot use reserved prefix 'accuse_'.`,
      });
    }
    const raw = { ...node.rawConfig };
    validateOutcomeDeclarations(node.outcomes, `interaction '${id}'`);

    const patternId = typeof raw["pattern"] === "string" ? raw["pattern"] : undefined;
    const patternDef = patternId ? findUnitPattern(registries.curriculum, patternId) : undefined;
    if (patternId && !patternDef) {
      diagnostics.push({
        code: "CC-03",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Unknown pattern '${patternId}' on interaction '${id}'.`,
      });
    }

    const componentId = resolveComponentId(node.component);
    if (!isKnownComponentId(componentId)) {
      diagnostics.push({
        code: "CC-02",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Unknown component '${componentId}' on interaction '${id}'.`,
      });
      continue;
    }

    if (patternDef && patternDef.component !== componentId) {
      diagnostics.push({
        code: "CC-02",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Interaction '${id}' uses component '${componentId}', but pattern '${patternId}' requires '${patternDef.component}'.`,
      });
    }

    const rawAssesses = raw["assesses"];
    let blockAssesses: string[] = [];
    if (rawAssesses !== undefined) {
      if (
        !Array.isArray(rawAssesses) ||
        rawAssesses.some((x) => typeof x !== "string" || x.trim().length === 0)
      ) {
        diagnostics.push({
          code: "CC-02",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `Interaction '${id}' field 'assesses' must be an array of non-empty objective IDs.`,
        });
      } else {
        blockAssesses = rawAssesses;
      }
    }
    for (const objId of blockAssesses) {
      const { unitPrefix, objective } = findUnitObjective(registries.curriculum, objId);
      if (!objective) {
        diagnostics.push({
          code: "CC-03",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `Unknown objective '${objId}' on interaction '${id}'.`,
        });
      } else if (!headerUnitSet.has(unitPrefix)) {
        diagnostics.push({
          code: "CC-03",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `Objective '${objId}' on '${id}' is not listed in header 'units'.`,
        });
      } else if (beat === "try" || beat === "prove") {
        assessedUnitsInPractice.add(unitPrefix);
      }
    }

    const rawHints = raw["hints"];
    let hints: string[] = [];
    if (rawHints !== undefined) {
      if (
        !Array.isArray(rawHints) ||
        rawHints.some((x) => typeof x !== "string" || x.trim().length === 0)
      ) {
        diagnostics.push({
          code: "CC-02",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `Interaction '${id}' field 'hints' must be an array of non-empty strings.`,
        });
      } else {
        hints = rawHints;
        if (hints.length > 2) {
          diagnostics.push({
            code: "CC-02",
            severity: "warning",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `Interaction '${id}' defines ${hints.length} hints; only the first 2 are used before '@worked-item'.`,
          });
        }
      }
    }
    if (fm.kind !== "check" && hints.length < 2) {
      diagnostics.push({
        code: "CC-02",
        severity: "error",
        file,
        line: node.span.line,
        column: node.span.column,
        message: `Interaction '${id}' must define at least 2 progressive hints before the worked example (TA-02).`,
      });
    }

    // Strip meta fields before component schema validation
    const configCandidate: Record<string, unknown> = {
      ...(patternDef?.defaults ?? {}),
      ...raw,
    };
    delete configCandidate["pattern"];
    delete configCandidate["assesses"];
    delete configCandidate["hints"];

    if (demoLockedIndices.size > 0) {
      const arrayField = getDemoArrayField(componentId);
      if (Array.isArray(configCandidate[arrayField])) {
        configCandidate[arrayField] = configCandidate[arrayField].map((item, idx) => {
          if (demoLockedIndices.has(idx) && item && typeof item === "object") {
            return { ...(item as Record<string, unknown>), locked: true };
          }
          return item;
        });
      }
    }

    const schema = COMPONENT_SCHEMAS[componentId];
    const parsedConfig = schema.safeParse(configCandidate);
    if (!parsedConfig.success) {
      for (const issue of parsedConfig.error.issues) {
        diagnostics.push({
          code: "CC-02",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `Invalid ${componentId} config on '${id}' at '${issue.path.join(".") || "root"}': ${issue.message}`,
        });
      }
      continue;
    }

    let validatedConfig = parsedConfig.data as Record<string, unknown>;

    // CC-05 & CC-11 trap checks for classify@1
    if (componentId === "classify@1") {
      const classifyCfg = ClassifyConfigSchema.parse(validatedConfig);
      const reachableTraps = new Set<string>();
      const caseTrapHandlers = new Set(
        node.outcomes.filter((b) => b.kind === "trap" && b.trapTag).map((b) => b.trapTag as string)
      );

      const resolvedItems: ClassifyConfig["items"] = classifyCfg.items.map((item, itemIdx) => {
        const mergedTraps: Record<string, string> = { ...(item.traps ?? {}) };
        if (!item.locked) {
          for (const bin of classifyCfg.bins) {
            if (bin.id === item.answer) continue;
            const resolvedTrap =
              mergedTraps[bin.id] ?? patternDef?.defaultTraps?.[item.answer]?.[bin.id];
            if (!resolvedTrap) {
              diagnostics.push({
                code: "CC-05",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `Interaction '${id}' item ${itemIdx + 1} option '${bin.id}' (when answer is '${item.answer}') has no trap tag or pattern default.`,
                suggestion: `Add 'traps: { ${bin.id}: <TRAP-ID> }' or add a pattern defaultTraps entry.`,
              });
              continue;
            }
            const trapDef = findUnitTrap(registries.curriculum, resolvedTrap);
            if (!trapDef) {
              diagnostics.push({
                code: "CC-03",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `Interaction '${id}' item ${itemIdx + 1} references unknown trap '${resolvedTrap}'.`,
              });
              continue;
            }
            if (!caseTrapHandlers.has(resolvedTrap) && !trapDef.defaultFeedback) {
              diagnostics.push({
                code: "CC-05",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `Trap '${resolvedTrap}' has neither a case '@on trap' line nor registry defaultFeedback.`,
              });
            }
            mergedTraps[bin.id] = resolvedTrap;
            reachableTraps.add(resolvedTrap);
          }
        }
        return {
          ...item,
          traps: mergedTraps,
        };
      });

      checkUnreachableTrapHandlers(node.outcomes, reachableTraps, id);

      validatedConfig = { ...classifyCfg, items: resolvedItems };
    } else if (
      componentId === "venn@1" ||
      componentId === "segment@1" ||
      componentId === "timeline@1" ||
      componentId === "grid@1" ||
      componentId === "suppose@1" ||
      componentId === "choose@1" ||
      componentId === "link@1" ||
      componentId === "probe@1" ||
      componentId === "meter@1"
    ) {
      const reachableTraps = new Set<string>();
      const caseTrapHandlers = new Set(
        node.outcomes.filter((b) => b.kind === "trap" && b.trapTag).map((b) => b.trapTag as string)
      );

      const validateTrapRef = (resolvedTrap: string, label: string, markReachable = true): void => {
        const trapDef = findUnitTrap(registries.curriculum, resolvedTrap);
        if (!trapDef) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `Interaction '${id}' ${label} references unknown trap '${resolvedTrap}'.`,
          });
          return;
        }
        if (markReachable && !caseTrapHandlers.has(resolvedTrap) && !trapDef.defaultFeedback) {
          diagnostics.push({
            code: "CC-05",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `Trap '${resolvedTrap}' has neither a case '@on trap' line nor registry defaultFeedback.`,
          });
        }
        if (markReachable) {
          reachableTraps.add(resolvedTrap);
        }
      };

      const checkMissingTrap = (
        resolvedTrap: string | undefined,
        missingMessage: string,
        label: string
      ): string | undefined => {
        if (!resolvedTrap) {
          diagnostics.push({
            code: "CC-05",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: missingMessage,
          });
          return undefined;
        }
        validateTrapRef(resolvedTrap, label);
        return resolvedTrap;
      };

      if (componentId === "grid@1") {
        const rows = (validatedConfig["rows"] as Array<{ id: string }>) ?? [];
        const cols = (validatedConfig["cols"] as Array<{ id: string }>) ?? [];
        const solution = (validatedConfig["solution"] as Record<string, string>) ?? {};
        const givens = new Set(
          ((validatedConfig["givens"] as Array<{ row: string; col: string }> | undefined) ?? []).map(
            (g) => `${g.row}:${g.col}`
          )
        );
        const traps = { ...((validatedConfig["traps"] as Record<string, string> | undefined) ?? {}) };
        for (const r of rows) {
          for (const c of cols) {
            if (solution[r.id] === c.id) continue;
            const key = `${r.id}:${c.id}`;
            if (givens.has(key)) continue;
            checkMissingTrap(
              traps[key],
              `grid@1 '${id}' wrong cell '${key}' has no trap tag in 'traps' (CC-05).`,
              `traps.${key}`
            );
          }
        }
      } else if (componentId === "suppose@1") {
        const statements = (validatedConfig["statements"] as Array<{ id: string }>) ?? [];
        const answer = String(validatedConfig["answer"] ?? "");
        const traps = (validatedConfig["traps"] as Record<string, string> | undefined) ?? {};
        for (const st of statements) {
          if (st.id === answer) continue;
          checkMissingTrap(
            traps[st.id],
            `suppose@1 '${id}' wrong statement '${st.id}' has no trap tag in 'traps' (CC-05).`,
            `traps.${st.id}`
          );
        }
      } else if (componentId === "choose@1") {
        const options = (validatedConfig["options"] as Array<{ id: string }>) ?? [];
        const answer = String(validatedConfig["answer"] ?? "");
        const traps = (validatedConfig["traps"] as Record<string, string> | undefined) ?? {};
        for (const opt of options) {
          if (opt.id === answer) continue;
          checkMissingTrap(
            traps[opt.id],
            `choose@1 '${id}' wrong option '${opt.id}' has no trap tag in 'traps' (CC-05).`,
            `traps.${opt.id}`
          );
        }
        const validSupportClues = validatedConfig["validSupportClues"] as string[] | undefined;
        const wrongClueTrap = validatedConfig["wrongClueTrap"];
        if (Array.isArray(validSupportClues) && validSupportClues.length > 0) {
          if (typeof wrongClueTrap === "string") {
            validateTrapRef(wrongClueTrap, "wrongClueTrap", true);
          } else {
            diagnostics.push({
              code: "CC-05",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `choose@1 '${id}' defines 'validSupportClues' without a 'wrongClueTrap' tag (CC-05).`,
            });
          }
        } else if (typeof wrongClueTrap === "string") {
          validateTrapRef(wrongClueTrap, "wrongClueTrap", false);
        }
        const hasInlineEvidence = Array.isArray(validatedConfig["evidence"]);
        if (validSupportClues && !hasInlineEvidence) {
          for (const clueId of validSupportClues) {
            if (!clueMap[clueId]) {
              diagnostics.push({
                code: "CC-03",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `choose@1 '${id}' validSupportClues references unknown clue '${clueId}'.`,
              });
            }
          }
        }
      } else if (componentId === "link@1") {
        const nodesList = (validatedConfig["nodes"] as Array<{ id: string }>) ?? [];
        const solution = (validatedConfig["solution"] as Array<{ from: string; to: string }>) ?? [];
        const traps = (validatedConfig["traps"] as Record<string, string> | undefined) ?? {};
        for (const trapId of Object.values(traps)) {
          validateTrapRef(trapId, "traps");
        }
        const wrongEdgeTrap = validatedConfig["wrongEdgeTrap"];
        if (typeof wrongEdgeTrap === "string") {
          validateTrapRef(wrongEdgeTrap, "wrongEdgeTrap");
        }
        const totalPossibleEdges = nodesList.length * Math.max(0, nodesList.length - 1);
        if (totalPossibleEdges > solution.length && typeof wrongEdgeTrap !== "string") {
          diagnostics.push({
            code: "CC-05",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `link@1 '${id}' must define 'wrongEdgeTrap' for unmapped wrong or incomplete edges (CC-05).`,
          });
        }
      } else if (componentId === "probe@1") {
        const conclusions = (validatedConfig["conclusions"] as Array<{ id: string }>) ?? [];
        const answer = String(validatedConfig["answer"] ?? "");
        const traps = (validatedConfig["traps"] as Record<string, string> | undefined) ?? {};
        for (const conc of conclusions) {
          if (conc.id === answer) continue;
          checkMissingTrap(
            traps[conc.id],
            `probe@1 '${id}' wrong conclusion '${conc.id}' has no trap tag in 'traps' (CC-05).`,
            `traps.${conc.id}`
          );
        }
        const unfairTestTrap = validatedConfig["unfairTestTrap"];
        if (validatedConfig["requireFairTest"] !== false) {
          if (typeof unfairTestTrap === "string") {
            validateTrapRef(unfairTestTrap, "unfairTestTrap", true);
          } else {
            diagnostics.push({
              code: "CC-05",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `probe@1 '${id}' requires fair test without an 'unfairTestTrap' tag (CC-05).`,
            });
          }
        } else if (typeof unfairTestTrap === "string") {
          validateTrapRef(unfairTestTrap, "unfairTestTrap", false);
        }
      } else if (componentId === "venn@1") {
        const circles = (validatedConfig["circles"] as Array<{ id: string }>) ?? [];
        const regionIds = getVennRegionIds(circles.map((c) => c.id));
        const items =
          (validatedConfig["items"] as Array<{ answer: string; locked?: boolean; traps?: Record<string, string> }>) ??
          [];
        const updatedItems = items.map((item, itemIdx) => {
          const mergedTraps = { ...(item.traps ?? {}) };
          if (item.locked) {
            for (const trapId of Object.values(mergedTraps)) {
              validateTrapRef(trapId, `item ${itemIdx + 1}`, false);
            }
            return { ...item, traps: mergedTraps };
          }
          for (const reg of regionIds) {
            if (reg === item.answer) continue;
            const resolved = mergedTraps[reg] ?? patternDef?.defaultTraps?.[item.answer]?.[reg];
            const ok = checkMissingTrap(
              resolved,
              `venn@1 '${id}' item ${itemIdx + 1} region '${reg}' (answer '${item.answer}') has no trap tag (CC-05).`,
              `item ${itemIdx + 1}`
            );
            if (ok) mergedTraps[reg] = ok;
          }
          return { ...item, traps: mergedTraps };
        });
        validatedConfig = { ...validatedConfig, items: updatedItems };
      } else if (componentId === "segment@1") {
        const items =
          (validatedConfig["items"] as Array<{
            tokens: string[];
            splitAfter: number;
            locked?: boolean;
            traps?: Record<string, string>;
          }>) ?? [];
        items.forEach((item, itemIdx) => {
          if (item.locked) {
            for (const trapId of Object.values(item.traps ?? {})) {
              validateTrapRef(trapId, `item ${itemIdx + 1}`, false);
            }
            return;
          }
          for (let b = 0; b < item.tokens.length - 1; b += 1) {
            if (b === item.splitAfter) continue;
            const key = String(b);
            checkMissingTrap(
              item.traps?.[key],
              `segment@1 '${id}' item ${itemIdx + 1} boundary '${key}' (answer '${item.splitAfter}') has no trap tag (CC-05).`,
              `item ${itemIdx + 1}`
            );
          }
        });
      } else if (componentId === "timeline@1") {
        const events =
          (validatedConfig["events"] as Array<{
            id: string;
            position: number;
            locked?: boolean;
            traps?: Record<string, string>;
          }>) ?? [];
        const slots = validatedConfig["slots"] as string[] | undefined;
        const slotCount = Array.isArray(slots) ? slots.length : events.length;
        events.forEach((ev, idx) => {
          if (ev.locked) {
            for (const trapId of Object.values(ev.traps ?? {})) {
              validateTrapRef(trapId, `event ${idx + 1}`, false);
            }
            return;
          }
          for (let s = 0; s < slotCount; s += 1) {
            if (s === ev.position) continue;
            const key = String(s);
            checkMissingTrap(
              ev.traps?.[key],
              `timeline@1 '${id}' event '${ev.id}' slot '${key}' (position ${ev.position}) has no trap tag (CC-05).`,
              `event '${ev.id}'`
            );
          }
        });
      } else if (componentId === "meter@1") {
        const stops = (validatedConfig["stops"] as Array<{ id: string }>) ?? [];
        const items =
          (validatedConfig["items"] as Array<{
            answer: string;
            acceptedStops?: string[];
            locked?: boolean;
            traps?: Record<string, string>;
          }>) ?? [];
        items.forEach((item, itemIdx) => {
          if (item.locked) {
            for (const trapId of Object.values(item.traps ?? {})) {
              validateTrapRef(trapId, `item ${itemIdx + 1}`, false);
            }
            return;
          }
          const accepted = new Set([item.answer, ...(item.acceptedStops ?? [])]);
          for (const stop of stops) {
            if (accepted.has(stop.id)) continue;
            checkMissingTrap(
              item.traps?.[stop.id],
              `meter@1 '${id}' item ${itemIdx + 1} stop '${stop.id}' (answer '${item.answer}') has no trap tag (CC-05).`,
              `item ${itemIdx + 1}`
            );
          }
        });
      }

      checkUnreachableTrapHandlers(node.outcomes, reachableTraps, id);
    } else if (componentId === "eliminate@1") {
      const elimCfg = EliminateConfigSchema.parse(validatedConfig);
      const col = collections[elimCfg.cards];
      if (!col) {
        diagnostics.push({
          code: "CC-03",
          severity: "error",
          file,
          line: node.span.line,
          column: node.span.column,
          message: `eliminate@1 '${id}' references unknown world collection '${elimCfg.cards}'.`,
        });
      } else if (elimCfg.expectedSurvivors) {
        for (const survivor of elimCfg.expectedSurvivors) {
          if (!col[survivor]) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `eliminate@1 '${id}' expectedSurvivor '${survivor}' does not exist in '${elimCfg.cards}'.`,
            });
          }
        }
      }
      const wrongElimTrap = elimCfg.wrongEliminateTrap ?? "D1-T2";
      const missedElimTrap = elimCfg.missedEliminateTrap ?? "D1-T1";
      for (const tTag of [wrongElimTrap, missedElimTrap, ...Object.values(elimCfg.traps ?? {})]) {
        if (!findUnitTrap(registries.curriculum, tTag)) {
          diagnostics.push({
            code: "CC-03",
            severity: "error",
            file,
            line: node.span.line,
            column: node.span.column,
            message: `eliminate@1 '${id}' references unknown trap '${tTag}'.`,
          });
        }
      }
      validatedConfig = {
        ...elimCfg,
        wrongEliminateTrap: wrongElimTrap,
        missedEliminateTrap: missedElimTrap,
      };
    }

    linkedInteractions.set(id, {
      id,
      component: componentId,
      pattern: patternId,
      assesses: blockAssesses,
      config: validatedConfig,
      hints,
      demoItemIndices: [...demoLockedIndices].sort((a, b) => a - b),
    });
  }

  for (const unitId of fm.units) {
    if (!assessedUnitsInPractice.has(unitId)) {
      diagnostics.push({
        code: "CC-04",
        severity: "error",
        file,
        line: 1,
        column: 1,
        message: `Unit '${unitId}' listed in frontmatter has no assessed interaction in a 'try' or 'prove' beat.`,
      });
    }
  }

  // Validate body references and track must-revealed clues leading up to each accusation
  const revealedClues = new Set<string>();
  const accusations: LinkedCasefile["accusations"] = [];
  const accuseCounts = new Map<string, number>();

  function validateBodyNodes(nodes: BodyNodeAst[], beat: Beat, activeRevealed: Set<string>): void {
    for (const node of nodes) {
      switch (node.kind) {
        case "scene": {
          if (settingDef && !settingDef.scenes.includes(node.sceneId)) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Scene '${node.sceneId}' is not registered under setting '${frontmatter.setting}' in settings.yaml.`,
            });
          }
          break;
        }
        case "enter":
        case "pose": {
          if (!castSet.has(node.actor)) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Actor '${node.actor}' is not listed in header 'cast'.`,
            });
          } else if (node.pose) {
            const actorDef = registries.cast.actors[node.actor];
            if (actorDef && !actorDef.poses.includes(node.pose)) {
              diagnostics.push({
                code: "CC-03",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `Pose '${node.pose}' is not valid for actor '${node.actor}'.`,
              });
            }
          }
          break;
        }
        case "exit":
        case "say": {
          if (!castSet.has(node.actor)) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Actor '${node.actor}' is not listed in header 'cast'.`,
            });
          }
          break;
        }
        case "clue": {
          if (!clueMap[node.clueId]) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Unknown clue '${node.clueId}' in '@clue'.`,
            });
          } else {
            activeRevealed.add(node.clueId);
          }
          break;
        }
        case "card": {
          if (!registries.curriculum.units[node.unitId]) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Unknown curriculum unit '${node.unitId}' in '@card'.`,
            });
          }
          break;
        }
        case "checkpoint": {
          if (node.checkpointKind === "cant_tell_yet") {
            if (!frontmatter.world) {
              diagnostics.push({
                code: "CC-03",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `@checkpoint cant_tell_yet requires a declared 'world' block.`,
              });
            } else if (node.unknownId && !frontmatter.world.unknown[node.unknownId]) {
              diagnostics.push({
                code: "CC-03",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `@checkpoint cant_tell_yet references unknown '${node.unknownId}' not declared in world.unknown.`,
              });
            }
          }
          break;
        }
        case "set": {
          try {
            parseVmCondition(node.expr);
          } catch (err) {
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Invalid '@set' expression '${node.expr}': ${(err as Error).message}`,
            });
          }
          break;
        }
        case "if_goto": {
          try {
            parseVmCondition(node.condition);
          } catch (err) {
            diagnostics.push({
              code: "CC-01",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Invalid '@if' condition: ${(err as Error).message}`,
            });
          }
          if (!labels.has(node.target)) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Unknown target label '${node.target}' in '@if'.`,
            });
          }
          break;
        }
        case "goto":
        case "call": {
          if (!labels.has(node.target)) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Unknown target label '${node.target}'.`,
            });
          }
          break;
        }
        case "choice": {
          const opts = node.rawConfig["options"];
          if (!Array.isArray(opts) || opts.length === 0) {
            diagnostics.push({
              code: "CC-02",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Choice '${node.id}' must define a non-empty 'options' list.`,
            });
          } else {
            opts.forEach((opt, optIdx) => {
              if (!opt || typeof opt !== "object" || Array.isArray(opt)) {
                diagnostics.push({
                  code: "CC-02",
                  severity: "error",
                  file,
                  line: node.span.line,
                  column: node.span.column,
                  message: `Choice '${node.id}' option ${optIdx + 1} must be an object with 'text' and 'goto'.`,
                });
                return;
              }
              const optRec = opt as Record<string, unknown>;
              if (typeof optRec["text"] !== "string" || optRec["text"].trim().length === 0) {
                diagnostics.push({
                  code: "CC-02",
                  severity: "error",
                  file,
                  line: node.span.line,
                  column: node.span.column,
                  message: `Choice '${node.id}' option ${optIdx + 1} requires a non-empty 'text' string.`,
                });
              }
              const gotoLabel = optRec["goto"];
              if (typeof gotoLabel !== "string" || !labels.has(gotoLabel)) {
                diagnostics.push({
                  code: "CC-03",
                  severity: "error",
                  file,
                  line: node.span.line,
                  column: node.span.column,
                  message: `Choice '${node.id}' option ${optIdx + 1} references unknown label '${String(gotoLabel ?? "")}'.`,
                });
              }
            });
          }
          break;
        }
        case "interact": {
          for (const branch of node.outcomes) {
            validateOutcomeBranch(branch, beat, activeRevealed);
          }
          break;
        }
        case "accuse": {
          validateOutcomeDeclarations(node.outcomes, `accuse '${node.unknown}'`);
          if (!frontmatter.world?.unknown[node.unknown]) {
            diagnostics.push({
              code: "CC-03",
              severity: "error",
              file,
              line: node.span.line,
              column: node.span.column,
              message: `Accuse block references unknown '${node.unknown}' not declared in world.unknown.`,
            });
          }
          const accuseCfg = AccuseConfigSchema.safeParse({
            unknown: node.unknown,
            ...node.rawConfig,
          });
          if (!accuseCfg.success) {
            for (const issue of accuseCfg.error.issues) {
              diagnostics.push({
                code: "CC-02",
                severity: "error",
                file,
                line: node.span.line,
                column: node.span.column,
                message: `Invalid accuse@${node.unknown} config: ${issue.message}`,
              });
            }
          } else {
            for (const tTag of [accuseCfg.data.wrongTrap, accuseCfg.data.unprovedTrap]) {
              if (tTag && !findUnitTrap(registries.curriculum, tTag)) {
                diagnostics.push({
                  code: "CC-03",
                  severity: "error",
                  file,
                  line: node.span.line,
                  column: node.span.column,
                  message: `accuse@${node.unknown} references unknown trap '${tTag}'.`,
                });
              }
            }
          }
          const occ = (accuseCounts.get(node.unknown) ?? 0) + 1;
          accuseCounts.set(node.unknown, occ);
          const accuseId = occ === 1 ? `accuse_${node.unknown}` : `accuse_${node.unknown}_${occ}`;
          accusations.push({
            id: accuseId,
            unknown: node.unknown,
            beat,
            line: node.span.line,
            revealedCluesBefore: [...activeRevealed],
            allowCantTell: accuseCfg.success ? accuseCfg.data.allowCantTell : false,
            cantTellExpected: accuseCfg.success ? accuseCfg.data.cantTellExpected : false,
          });
          for (const branch of node.outcomes) {
            validateOutcomeBranch(branch, beat, activeRevealed);
          }
          break;
        }
      }
    }
  }

  function validateOutcomeBranch(
    branch: OutcomeBranchAst,
    beat: Beat,
    outerRevealed: Set<string>
  ): void {
    // Only clues revealed inside @on correct are guaranteed on the success path
    const branchSet = branch.kind === "correct" ? outerRevealed : new Set(outerRevealed);
    validateBodyNodes(branch.body, beat, branchSet);
  }

  for (const scene of ast.scenes) {
    validateBodyNodes(scene.nodes, scene.beat, revealedClues);
  }

  const hasErrors = diagnostics.some((d) => d.severity === "error");
  if (hasErrors) {
    return { linked: null, diagnostics };
  }

  return {
    linked: {
      file,
      frontmatter: fm,
      scenes: ast.scenes,
      labels,
      interactions: linkedInteractions,
      demoTargets,
      accusations,
    },
    diagnostics,
  };
}
