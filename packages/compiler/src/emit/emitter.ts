import type {
  Beat,
  CaseProgramV1,
  CompiledWorld,
  Instruction,
  ProofSpec,
  SourceMapEntry,
} from "@dc/core";
import type { BodyNodeAst, OutcomeBranchAst } from "../parser/casefileParser.js";
import { extractWorldCollections, type LinkedCasefile, type Registries } from "../passes/linker.js";

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const val = record[key];
      if (val !== undefined) {
        sorted[key] = sortKeysDeep(val);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Produces byte-for-byte deterministic JSON (CC-17).
 */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value), null, 2) + "\n";
}

function getWorldCollections(linked: LinkedCasefile): CompiledWorld["collections"] {
  return extractWorldCollections(linked.frontmatter);
}

export function buildCompiledWorld(
  linked: LinkedCasefile,
  addString: (beat: Beat, text: string) => string
): CompiledWorld | undefined {
  const fm = linked.frontmatter;
  if (!fm.world) return undefined;

  const clues: CompiledWorld["clues"] = {};
  for (const [clueId, clue] of Object.entries(fm.clues ?? {})) {
    clues[clueId] = {
      id: clueId,
      textKey: addString("hook", clue.text),
      source: clue.source,
      ...(clue.by !== undefined ? { by: clue.by } : {}),
      ...(clue.logic !== undefined ? { logic: clue.logic } : {}),
      ...(clue.reveals !== undefined ? { reveals: [...clue.reveals] } : {}),
      truthful: clue.truthful !== false,
    };
  }

  return {
    collections: getWorldCollections(linked),
    shown: [...fm.world.shown],
    unknowns: { ...fm.world.unknown },
    truth: { ...fm.world.truth },
    clues,
    ...(fm.world.order !== undefined ? { order: [...fm.world.order] } : {}),
  };
}

export function emitCaseProgram(
  linked: LinkedCasefile,
  proofs: Record<string, ProofSpec>,
  registries: Registries
): CaseProgramV1 {
  const fm = linked.frontmatter;
  const casePrefix = fm.id.toLowerCase();
  const strings: Record<string, string> = {};
  const beatCounters = new Map<Beat, number>();

  function addString(beat: Beat, text: string): string {
    const nextNum = (beatCounters.get(beat) ?? 0) + 1;
    beatCounters.set(beat, nextNum);
    const key = `s.${casePrefix}.${beat}.${String(nextNum).padStart(3, "0")}`;
    strings[key] = text;
    return key;
  }

  const titleKey = addString("hook", fm.title);
  const world = buildCompiledWorld(linked, addString);

  const program: Instruction[] = [];
  const labels: Record<string, number> = {};
  const sourceMap: Record<string, SourceMapEntry> = {};
  const usedComponents: Record<string, number> = {};
  const usedScenes = new Set<string>();
  const accuseCounts = new Map<string, number>();
  const lowerCast = fm.cast.map((c) => c.toLowerCase());
  const fallbackActor = lowerCast.includes("watson") ? "watson" : (lowerCast[0] ?? "watson");

  function emit(instr: Instruction, line: number, beat: Beat): number {
    const pc = program.length;
    program.push(instr);
    sourceMap[String(pc)] = { file: linked.file, line, beat };
    return pc;
  }

  function recordComponent(componentId: string): void {
    const [name, verStr] = componentId.split("@");
    const ver = Number(verStr ?? "1");
    if (name) {
      usedComponents[name] = Math.max(usedComponents[name] ?? 0, ver);
    }
  }

  function emitOutcomeBranchBody(
    branch: OutcomeBranchAst,
    beat: Beat,
    retryLabel: string,
    afterLabel: string,
    isSuccessBranch: boolean
  ): void {
    for (const node of branch.body) {
      emitNode(node, beat);
    }
    const lastOp = program[program.length - 1]?.op;
    if (lastOp !== "goto" && lastOp !== "end" && lastOp !== "return") {
      emit({ op: "goto", to: isSuccessBranch ? afterLabel : retryLabel }, branch.span.line, beat);
    }
  }

  function emitOutcomeHandlers(
    outcomes: OutcomeBranchAst[],
    outcomesMap: Record<string, string>,
    retryLabel: string,
    afterLabel: string,
    beat: Beat,
    line: number,
    fallbackTraps: Map<string, string>
  ): void {
    const correctBranch = outcomes.find((b) => b.kind === "correct");
    const wrongBranch = outcomes.find((b) => b.kind === "wrong");
    const trapBranches = outcomes.filter((b) => b.kind === "trap" && b.trapTag);

    const hasBranches = outcomes.length > 0 || fallbackTraps.size > 0;
    if (!hasBranches) {
      outcomesMap["else"] = retryLabel;
      outcomesMap["correct"] = afterLabel;
      labels[afterLabel] = program.length;
      return;
    }

    // Emit non-correct outcome targets after jumping over them on fallthrough
    const handlerPrefix = retryLabel.replace(/^__retry_/, "__branch_");

    for (const tb of trapBranches) {
      const tag = tb.trapTag as string;
      const lbl = `${handlerPrefix}_trap_${tag}`;
      labels[lbl] = program.length;
      outcomesMap[`trap:${tag}`] = lbl;
      // If branch contains a single say/feedback from an actor, emit as feedback when first node is say
      if (tb.body.length === 1 && tb.body[0]?.kind === "say") {
        const sayNode = tb.body[0];
        emit(
          { op: "feedback", trap: tag, actor: sayNode.actor, textKey: addString(beat, sayNode.text) },
          sayNode.span.line,
          beat
        );
        emit({ op: "goto", to: retryLabel }, tb.span.line, beat);
      } else {
        emitOutcomeBranchBody(tb, beat, retryLabel, afterLabel, false);
      }
    }

    // Auto-emit registry default feedback for traps without explicit @on trap
    for (const [trapTag, defaultText] of [...fallbackTraps.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (outcomesMap[`trap:${trapTag}`]) continue;
      const lbl = `${handlerPrefix}_trap_${trapTag}`;
      labels[lbl] = program.length;
      outcomesMap[`trap:${trapTag}`] = lbl;
      emit(
        { op: "feedback", trap: trapTag, actor: fallbackActor, textKey: addString(beat, defaultText) },
        line,
        beat
      );
      emit({ op: "goto", to: retryLabel }, line, beat);
    }

    if (wrongBranch) {
      const lbl = `${handlerPrefix}_wrong`;
      labels[lbl] = program.length;
      outcomesMap["wrong"] = lbl;
      outcomesMap["else"] = lbl;
      emitOutcomeBranchBody(wrongBranch, beat, retryLabel, afterLabel, false);
    } else {
      outcomesMap["else"] = retryLabel;
    }

    if (correctBranch) {
      const lbl = `${handlerPrefix}_correct`;
      labels[lbl] = program.length;
      outcomesMap["correct"] = lbl;
      emitOutcomeBranchBody(correctBranch, beat, retryLabel, afterLabel, true);
    } else {
      outcomesMap["correct"] = afterLabel;
    }

    labels[afterLabel] = program.length;
  }

  function emitNode(node: BodyNodeAst, beat: Beat): void {
    switch (node.kind) {
      case "label":
        labels[node.name] = program.length;
        break;
      case "scene":
        usedScenes.add(node.sceneId);
        emit(
          node.music !== undefined
            ? { op: "scene.set", sceneId: node.sceneId, music: node.music }
            : { op: "scene.set", sceneId: node.sceneId },
          node.span.line,
          beat
        );
        break;
      case "enter":
        emit(
          node.pose !== undefined
            ? { op: "actor.enter", actor: node.actor, slot: node.slot, pose: node.pose }
            : { op: "actor.enter", actor: node.actor, slot: node.slot },
          node.span.line,
          beat
        );
        break;
      case "exit":
        emit({ op: "actor.exit", actor: node.actor }, node.span.line, beat);
        break;
      case "pose":
        emit({ op: "actor.pose", actor: node.actor, pose: node.pose }, node.span.line, beat);
        break;
      case "wait":
        emit(
          node.ms !== undefined ? { op: "wait", ms: node.ms } : { op: "wait" },
          node.span.line,
          beat
        );
        break;
      case "give":
        emit({ op: "tool.grant", tool: node.tool }, node.span.line, beat);
        break;
      case "clue":
        emit({ op: "clue.add", clueId: node.clueId }, node.span.line, beat);
        break;
      case "note":
        emit(
          { op: "note.add", id: node.id, textKey: addString(beat, node.text), fixed: node.fixed },
          node.span.line,
          beat
        );
        break;
      case "card":
        emit({ op: "card.award", unitId: node.unitId }, node.span.line, beat);
        break;
      case "carry":
        emit({ op: "carry", textKey: addString(beat, node.text) }, node.span.line, beat);
        break;
      case "checkpoint":
        emit(
          node.unknownId !== undefined
            ? { op: "checkpoint", kind: node.checkpointKind, unknownId: node.unknownId }
            : { op: "checkpoint", kind: node.checkpointKind },
          node.span.line,
          beat
        );
        break;
      case "set":
        emit({ op: "set", name: node.name, expr: node.expr }, node.span.line, beat);
        break;
      case "if_goto":
        emit({ op: "if", condition: node.condition, goto: node.target }, node.span.line, beat);
        break;
      case "goto":
        emit({ op: "goto", to: node.target }, node.span.line, beat);
        break;
      case "call":
        emit({ op: "call", to: node.target }, node.span.line, beat);
        break;
      case "return":
        emit({ op: "return" }, node.span.line, beat);
        break;
      case "end_case":
        emit({ op: "end" }, node.span.line, beat);
        break;
      case "say":
        emit(
          { op: "say", actor: node.actor, textKey: addString(beat, node.text) },
          node.span.line,
          beat
        );
        break;
      case "narrate":
        emit({ op: "narrate", textKey: addString(beat, node.text) }, node.span.line, beat);
        break;
      case "choice": {
        const rawOpts = (node.rawConfig["options"] as Array<{ text: string; goto: string }>) ?? [];
        emit(
          {
            op: "choice",
            id: node.id,
            options: rawOpts.map((opt) => ({
              textKey: addString(beat, String(opt.text ?? "")),
              goto: opt.goto,
            })),
          },
          node.span.line,
          beat
        );
        break;
      }
      case "demo": {
        const linkInfo = linked.demoTargets.get(node);
        const linkedInt = linkInfo ? linked.interactions.get(linkInfo.interactId) : undefined;
        if (!linkInfo || !linkedInt) break;
        recordComponent(linkedInt.component);
        const clonedConfig = extractConfigStrings(linkedInt.component, linkedInt.config, beat, addString);
        emit(
          {
            op: "interact",
            id: `${linkedInt.id}__demo_${linkInfo.demoItemIndex + 1}`,
            component: linkedInt.component,
            ...(linkedInt.pattern !== undefined ? { pattern: linkedInt.pattern } : {}),
            assesses: [],
            mode: "demo",
            demoItemIndex: linkInfo.demoItemIndex,
            config: clonedConfig,
            hints: [],
            outcomes: {},
          },
          node.span.line,
          beat
        );
        break;
      }
      case "interact": {
        const linkedInt = linked.interactions.get(node.id);
        if (!linkedInt) break;
        recordComponent(linkedInt.component);

        const retryLabel = `__retry_${linkedInt.id}`;
        const afterLabel = `__after_${linkedInt.id}`;
        labels[retryLabel] = program.length;

        const clonedConfig = extractConfigStrings(linkedInt.component, linkedInt.config, beat, addString);
        const hintKeys =
          fm.kind === "check"
            ? []
            : [
                ...linkedInt.hints.slice(0, 2).map((h) => addString(beat, h)),
                "@worked-item",
              ];

        const fallbackTraps = new Map<string, string>();
        if (fm.kind !== "check") {
          collectFallbackTraps(linkedInt.component, linkedInt.config, registries, fallbackTraps);
        }

        const outcomesMap: Record<string, string> = {};
        emit(
          {
            op: "interact",
            id: linkedInt.id,
            component: linkedInt.component,
            ...(linkedInt.pattern !== undefined ? { pattern: linkedInt.pattern } : {}),
            assesses: [...linkedInt.assesses],
            mode: "play",
            config: clonedConfig,
            hints: hintKeys,
            outcomes: outcomesMap,
          },
          node.span.line,
          beat
        );

        emitOutcomeHandlers(
          node.outcomes,
          outcomesMap,
          fm.kind === "check" ? afterLabel : retryLabel,
          afterLabel,
          beat,
          node.span.line,
          fallbackTraps
        );
        break;
      }
      case "accuse": {
        recordComponent("accuse@1");
        const occ = (accuseCounts.get(node.unknown) ?? 0) + 1;
        accuseCounts.set(node.unknown, occ);
        const accuseId = occ === 1 ? `accuse_${node.unknown}` : `accuse_${node.unknown}_${occ}`;
        const retryLabel = `__retry_${accuseId}`;
        const afterLabel = `__after_${accuseId}`;
        labels[retryLabel] = program.length;

        const qText = typeof node.rawConfig["question"] === "string"
          ? node.rawConfig["question"]
          : `Who is ${node.unknown}?`;
        const confidence = node.rawConfig["confidence"] !== false;
        const allowCantTell = node.rawConfig["allowCantTell"] === true;
        const cantTellExpected = node.rawConfig["cantTellExpected"] === true;
        const wrongTrap =
          typeof node.rawConfig["wrongTrap"] === "string" ? node.rawConfig["wrongTrap"] : undefined;
        const unprovedTrap =
          typeof node.rawConfig["unprovedTrap"] === "string"
            ? node.rawConfig["unprovedTrap"]
            : undefined;
        const outcomesMap: Record<string, string> = {};

        emit(
          {
            op: "accuse",
            id: accuseId,
            unknown: node.unknown,
            questionKey: addString(beat, qText),
            confidence,
            ...(allowCantTell ? { allowCantTell: true } : {}),
            ...(cantTellExpected ? { cantTellExpected: true } : {}),
            ...(wrongTrap !== undefined ? { wrongTrap } : {}),
            ...(unprovedTrap !== undefined ? { unprovedTrap } : {}),
            outcomes: outcomesMap,
          },
          node.span.line,
          beat
        );

        const fallbackTraps = new Map<string, string>();
        const regTrap = (tid: string) => {
          const p = tid.split("-")[0] ?? "";
          const fb = registries.curriculum.units[p]?.traps[tid]?.defaultFeedback;
          if (fb) fallbackTraps.set(tid, fb);
        };
        regTrap(wrongTrap ?? "D1-T1");
        regTrap(unprovedTrap ?? "F4-T1");

        emitOutcomeHandlers(
          node.outcomes,
          outcomesMap,
          retryLabel,
          afterLabel,
          beat,
          node.span.line,
          fallbackTraps
        );
        break;
      }
    }
  }

  for (const scene of linked.scenes) {
    for (const node of scene.nodes) {
      emitNode(node, scene.beat);
    }
  }

  if (program[program.length - 1]?.op !== "end") {
    const lastScene = linked.scenes[linked.scenes.length - 1];
    emit({ op: "end" }, lastScene?.span.line ?? 1, lastScene?.beat ?? "carry");
  }

  const watsonPromptKey =
    fm.watsonPrompt !== undefined ? addString("prove", fm.watsonPrompt) : undefined;

  return {
    formatVersion: "0.1",
    header: {
      id: fm.id,
      version: fm.version,
      titleKey,
      casebook: fm.casebook,
      order: fm.order,
      rank: fm.rank,
      setting: fm.setting,
      units: [...fm.units],
      assesses: [...fm.assesses],
      minutes: fm.minutes,
      language: fm.language,
      languageBound: fm.languageBound ?? fm.units.includes("F3"),
      ...(fm.kind && fm.kind !== "story" ? { kind: fm.kind } : {}),
      ...(watsonPromptKey !== undefined ? { watsonPromptKey } : {}),
    },
    requires: {
      engine: "^0.1.0",
      components: usedComponents,
      tools: [...fm.tools],
    },
    resources: {
      cast: [...new Set(lowerCast)],
      scenes: [...usedScenes].sort(),
      art: [],
      audio: [],
    },
    ...(world !== undefined ? { world } : {}),
    proofs,
    entry: 0,
    labels,
    program,
    strings,
    sourceMap,
  };
}

function extractConfigStrings(
  componentId: string,
  config: Record<string, unknown>,
  beat: Beat,
  addString: (beat: Beat, text: string) => string
): Record<string, unknown> {
  if (componentId === "classify@1") {
    const bins = (config["bins"] as Array<{ id: string; label: string; icon?: string }>) ?? [];
    const items =
      (config["items"] as Array<{
        text: string;
        answer: string;
        locked?: boolean;
        traps?: Record<string, string>;
      }>) ?? [];
    return {
      variant: config["variant"] ?? "bins",
      bins: bins.map((b) => ({
        id: b.id,
        labelKey: addString(beat, b.label),
        ...(b.icon !== undefined ? { icon: b.icon } : {}),
      })),
      items: items.map((it) => ({
        textKey: addString(beat, it.text),
        answer: it.answer,
        ...(it.locked ? { locked: true } : {}),
        ...(it.traps !== undefined ? { traps: { ...it.traps } } : {}),
      })),
    };
  }
  if (componentId === "eliminate@1") {
    return {
      cards: config["cards"],
      ...(typeof config["prompt"] === "string"
        ? { promptKey: addString(beat, config["prompt"]) }
        : {}),
      ...(Array.isArray(config["expectedSurvivors"])
        ? { expectedSurvivors: [...config["expectedSurvivors"]] }
        : {}),
      ...(config["traps"] !== undefined
        ? { traps: { ...(config["traps"] as Record<string, string>) } }
        : {}),
      ...(typeof config["wrongEliminateTrap"] === "string"
        ? { wrongEliminateTrap: config["wrongEliminateTrap"] }
        : {}),
      ...(typeof config["missedEliminateTrap"] === "string"
        ? { missedEliminateTrap: config["missedEliminateTrap"] }
        : {}),
    };
  }
  if (componentId === "venn@1") {
    const circles = (config["circles"] as Array<{ id: string; label: string }>) ?? [];
    const items =
      (config["items"] as Array<{
        text: string;
        answer: string;
        locked?: boolean;
        traps?: Record<string, string>;
      }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      circles: circles.map((c) => ({ id: c.id, labelKey: addString(beat, c.label) })),
      items: items.map((it) => ({
        textKey: addString(beat, it.text),
        answer: it.answer,
        ...(it.locked ? { locked: true } : {}),
        ...(it.traps !== undefined ? { traps: { ...it.traps } } : {}),
      })),
    };
  }
  if (componentId === "segment@1") {
    const items =
      (config["items"] as Array<{
        tokens: string[];
        splitAfter: number;
        leftLabel?: string;
        rightLabel?: string;
        locked?: boolean;
        traps?: Record<string, string>;
      }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      items: items.map((it) => ({
        tokenKeys: it.tokens.map((tok) => addString(beat, tok)),
        splitAfter: it.splitAfter,
        ...(it.leftLabel !== undefined ? { leftLabelKey: addString(beat, it.leftLabel) } : {}),
        ...(it.rightLabel !== undefined ? { rightLabelKey: addString(beat, it.rightLabel) } : {}),
        ...(it.locked ? { locked: true } : {}),
        ...(it.traps !== undefined ? { traps: { ...it.traps } } : {}),
      })),
    };
  }
  if (componentId === "timeline@1") {
    const slots = config["slots"] as string[] | undefined;
    const win = config["window"] as { startIndex: number; endIndex: number; label: string } | undefined;
    const events =
      (config["events"] as Array<{
        id: string;
        text: string;
        position: number;
        locked?: boolean;
        traps?: Record<string, string>;
      }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      ...(Array.isArray(slots) ? { slotKeys: slots.map((s) => addString(beat, s)) } : {}),
      ...(win
        ? {
            window: {
              startIndex: win.startIndex,
              endIndex: win.endIndex,
              labelKey: addString(beat, win.label),
            },
          }
        : {}),
      events: events.map((ev) => ({
        id: ev.id,
        textKey: addString(beat, ev.text),
        position: ev.position,
        ...(ev.locked ? { locked: true } : {}),
        ...(ev.traps !== undefined ? { traps: { ...ev.traps } } : {}),
      })),
    };
  }
  if (componentId === "grid@1") {
    const rows = (config["rows"] as Array<{ id: string; label: string }>) ?? [];
    const cols = (config["cols"] as Array<{ id: string; label: string }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      rows: rows.map((r) => ({ id: r.id, labelKey: addString(beat, r.label) })),
      cols: cols.map((c) => ({ id: c.id, labelKey: addString(beat, c.label) })),
      solution: { ...((config["solution"] as Record<string, string>) ?? {}) },
      ...(Array.isArray(config["givens"]) ? { givens: [...(config["givens"] as unknown[])] } : {}),
      ...(config["traps"] !== undefined ? { traps: { ...(config["traps"] as Record<string, string>) } } : {}),
    };
  }
  if (componentId === "suppose@1") {
    const statements =
      (config["statements"] as Array<{
        id: string;
        speaker: string;
        text: string;
        clashesWith?: string[];
      }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      statements: statements.map((st) => ({
        id: st.id,
        speaker: st.speaker,
        textKey: addString(beat, st.text),
        clashesWith: [...(st.clashesWith ?? [])],
      })),
      answer: config["answer"],
      ...(config["traps"] !== undefined ? { traps: { ...(config["traps"] as Record<string, string>) } } : {}),
    };
  }
  if (componentId === "choose@1") {
    const options = (config["options"] as Array<{ id: string; text: string }>) ?? [];
    const evidence = config["evidence"] as Array<{ id: string; text: string }> | undefined;
    const validSupportClues = config["validSupportClues"] as string[] | undefined;
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      options: options.map((opt) => ({
        id: opt.id,
        textKey: addString(beat, opt.text),
      })),
      answer: config["answer"],
      ...(Array.isArray(evidence)
        ? {
            evidence: evidence.map((ev) => ({
              id: ev.id,
              textKey: addString(beat, ev.text),
            })),
          }
        : {}),
      ...(Array.isArray(validSupportClues) ? { validSupportClues: [...validSupportClues] } : {}),
      ...(config["traps"] !== undefined ? { traps: { ...(config["traps"] as Record<string, string>) } } : {}),
      ...(typeof config["wrongClueTrap"] === "string" ? { wrongClueTrap: config["wrongClueTrap"] } : {}),
    };
  }
  if (componentId === "link@1") {
    const nodes = (config["nodes"] as Array<{ id: string; label: string; group?: string }>) ?? [];
    const solution =
      (config["solution"] as Array<{ from: string; to: string; label?: string; locked?: boolean }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      nodes: nodes.map((nd) => ({
        id: nd.id,
        labelKey: addString(beat, nd.label),
        group: nd.group ?? "any",
      })),
      solution: solution.map((edge) => ({
        from: edge.from,
        to: edge.to,
        ...(typeof edge.label === "string" ? { labelKey: addString(beat, edge.label) } : {}),
        ...(edge.locked ? { locked: true } : {}),
      })),
      ...(config["traps"] !== undefined ? { traps: { ...(config["traps"] as Record<string, string>) } } : {}),
      ...(typeof config["wrongEdgeTrap"] === "string" ? { wrongEdgeTrap: config["wrongEdgeTrap"] } : {}),
    };
  }
  if (componentId === "probe@1") {
    const factors =
      (config["factors"] as Array<{
        id: string;
        label: string;
        options: Array<{ id: string; label: string }>;
      }>) ?? [];
    const outcomes =
      (config["outcomes"] as Array<{ when: Record<string, string>; result: string }>) ?? [];
    const conclusions = (config["conclusions"] as Array<{ id: string; text: string }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      targetFactor: config["targetFactor"],
      factors: factors.map((f) => ({
        id: f.id,
        labelKey: addString(beat, f.label),
        options: f.options.map((opt) => ({
          id: opt.id,
          labelKey: addString(beat, opt.label),
        })),
      })),
      baseline: { ...((config["baseline"] as Record<string, string>) ?? {}) },
      baselineResultKey: addString(beat, String(config["baselineResult"] ?? "")),
      outcomes: outcomes.map((rule) => ({
        when: { ...rule.when },
        resultKey: addString(beat, rule.result),
      })),
      defaultResultKey: addString(beat, String(config["defaultResult"] ?? "")),
      conclusions: conclusions.map((c) => ({
        id: c.id,
        textKey: addString(beat, c.text),
      })),
      answer: config["answer"],
      requireFairTest: config["requireFairTest"] !== false,
      ...(typeof config["unfairTestTrap"] === "string" ? { unfairTestTrap: config["unfairTestTrap"] } : {}),
      ...(config["traps"] !== undefined ? { traps: { ...(config["traps"] as Record<string, string>) } } : {}),
    };
  }
  if (componentId === "meter@1") {
    const stops = (config["stops"] as Array<{ id: string; label: string; value: number }>) ?? [];
    const items =
      (config["items"] as Array<{
        text: string;
        answer: string;
        acceptedStops?: string[];
        locked?: boolean;
        traps?: Record<string, string>;
      }>) ?? [];
    return {
      ...(typeof config["prompt"] === "string" ? { promptKey: addString(beat, config["prompt"]) } : {}),
      stops: stops.map((s) => ({
        id: s.id,
        labelKey: addString(beat, s.label),
        value: s.value,
      })),
      items: items.map((it) => ({
        textKey: addString(beat, it.text),
        answer: it.answer,
        ...(Array.isArray(it.acceptedStops) ? { acceptedStops: [...it.acceptedStops] } : {}),
        ...(it.locked ? { locked: true } : {}),
        ...(it.traps !== undefined ? { traps: { ...it.traps } } : {}),
      })),
    };
  }
  return { ...config };
}

function collectFallbackTraps(
  componentId: string,
  config: Record<string, unknown>,
  registries: Registries,
  out: Map<string, string>
): void {
  const registerTrap = (trapId: string) => {
    const unitPrefix = trapId.split("-")[0] ?? "";
    const defFeedback = registries.curriculum.units[unitPrefix]?.traps[trapId]?.defaultFeedback;
    if (defFeedback) out.set(trapId, defFeedback);
  };

  if (
    componentId === "grid@1" ||
    componentId === "suppose@1" ||
    componentId === "choose@1" ||
    componentId === "link@1" ||
    componentId === "probe@1"
  ) {
    const traps = (config["traps"] as Record<string, string> | undefined) ?? {};
    for (const trapId of Object.values(traps)) registerTrap(trapId);
    if (componentId === "choose@1" && typeof config["wrongClueTrap"] === "string") {
      registerTrap(config["wrongClueTrap"]);
    }
    if (componentId === "link@1" && typeof config["wrongEdgeTrap"] === "string") {
      registerTrap(config["wrongEdgeTrap"]);
    }
    if (componentId === "probe@1" && typeof config["unfairTestTrap"] === "string") {
      registerTrap(config["unfairTestTrap"]);
    }
    return;
  }

  if (componentId === "eliminate@1") {
    const traps = (config["traps"] as Record<string, string> | undefined) ?? {};
    for (const trapId of Object.values(traps)) registerTrap(trapId);
    registerTrap(typeof config["wrongEliminateTrap"] === "string" ? config["wrongEliminateTrap"] : "D1-T2");
    registerTrap(typeof config["missedEliminateTrap"] === "string" ? config["missedEliminateTrap"] : "D1-T1");
    return;
  }

  if (
    componentId === "classify@1" ||
    componentId === "venn@1" ||
    componentId === "segment@1" ||
    componentId === "timeline@1" ||
    componentId === "meter@1"
  ) {
    const field = componentId === "timeline@1" ? "events" : "items";
    const items = (config[field] as Array<{ locked?: boolean; traps?: Record<string, string> }>) ?? [];
    for (const item of items) {
      if (item.locked) continue;
      for (const trapId of Object.values(item.traps ?? {})) {
        registerTrap(trapId);
      }
    }
  }
}
