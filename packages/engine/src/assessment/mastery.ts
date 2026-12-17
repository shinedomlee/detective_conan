import type {
  CurriculumRegistry,
  PlayEvent,
  UnitMastery,
} from "@dc/core";

const MS_PER_DAY = 86_400_000;

export interface MasteryCriteriaOptions {
  minCleanSolves?: number;
  minDistinctSettings?: number;
  maxHints?: number;
  maxRetries?: number;
  minSpanDays?: number;
}

export interface ComputeMasteryOptions {
  profileId?: string;
  reviewAfterDays?: number;
  criteria?: MasteryCriteriaOptions;
}

export interface TopTrapSummary {
  trapId: string;
  unitId: string;
  name: string;
  explanation: string;
  count: number;
}

export interface SideCaseRecommendation {
  unitId: string;
  kidName: string;
  reason: string;
  priority: number;
}

function parseIsoTimestampMs(iso: string, label: string): number {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid ISO timestamp for ${label}: '${iso}'`);
  }
  return parsed;
}

function compareAscii(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function eventTargetsUnit(ev: PlayEvent, unitId: string): boolean {
  return (
    ev.assesses.some((objId) => objId.startsWith(`${unitId}.`)) ||
    ev.traps.some((trapId) => trapId.startsWith(`${unitId}-`))
  );
}

function scopeEventsToProfile(
  events: readonly PlayEvent[],
  profileId?: string
): readonly PlayEvent[] {
  if (profileId !== undefined) {
    return events.filter((ev) => ev.profileId === profileId);
  }
  const firstProfile = events[0]?.profileId;
  return firstProfile !== undefined ? events.filter((ev) => ev.profileId === firstProfile) : events;
}

interface CaseRunSummary {
  caseKey: string;
  setting: PlayEvent["setting"];
  maxHints: number;
  provedAccusation: boolean;
  latestStepStatus: Map<string, PlayEvent["status"]>;
  assessedUnits: Set<string>;
  latestCorrectTs: number | null;
  latestCorrectIso: string | null;
}

function summarizeCaseRuns(
  events: readonly PlayEvent[],
  unitIds: readonly string[]
): Map<string, CaseRunSummary> {
  const orderedEvents = events
    .map((ev, idx) => {
      const parsed = Date.parse(ev.timestamp);
      return { ev, idx, ts: Number.isFinite(parsed) ? parsed : -Infinity };
    })
    .sort((a, b) => a.ts - b.ts || a.idx - b.idx);

  const runs = new Map<string, CaseRunSummary>();
  for (const { ev } of orderedEvents) {
    const caseKey = `${ev.caseId}::${ev.caseVersion}`;
    let run = runs.get(caseKey);
    if (!run) {
      run = {
        caseKey,
        setting: ev.setting,
        maxHints: 0,
        provedAccusation: false,
        latestStepStatus: new Map(),
        assessedUnits: new Set(),
        latestCorrectTs: null,
        latestCorrectIso: null,
      };
      runs.set(caseKey, run);
    }

    run.maxHints = Math.max(run.maxHints, ev.hintsUsed);
    if (ev.proofStatus === "proved") {
      run.provedAccusation = true;
    }
    run.latestStepStatus.set(ev.stepId, ev.status);

    for (const unitId of unitIds) {
      if (ev.assesses.some((objId) => objId.startsWith(`${unitId}.`))) {
        run.assessedUnits.add(unitId);
      }
    }

    if (ev.status === "correct") {
      const ts = Date.parse(ev.timestamp);
      if (Number.isFinite(ts) && (run.latestCorrectTs === null || ts > run.latestCorrectTs)) {
        run.latestCorrectTs = ts;
        run.latestCorrectIso = ev.timestamp;
      }
    }
  }
  return runs;
}

/**
 * Pure Mastery Engine (`TA-09`): applies the 5-part curriculum mastery rule per unit
 * (3+ hint-free solves across distinct cases, 2+ distinct settings, proved chain, 0 hints, >= 7 days span).
 */
export function computeUnitMastery(
  events: readonly PlayEvent[],
  curriculum: CurriculumRegistry,
  nowIso: string,
  options: ComputeMasteryOptions = {}
): Record<string, UnitMastery> {
  const reviewAfterDays = options.reviewAfterDays ?? 21;
  const minCleanSolves = options.criteria?.minCleanSolves ?? 3;
  const minDistinctSettings = options.criteria?.minDistinctSettings ?? 2;
  const maxHints = options.criteria?.maxHints ?? 0;
  const maxRetries = options.criteria?.maxRetries ?? 1;
  const minSpanDays = options.criteria?.minSpanDays ?? 7;

  const nowMs = parseIsoTimestampMs(nowIso, "computeUnitMastery");
  const scopedEvents = scopeEventsToProfile(events, options.profileId).filter(
    (ev) => ev.eventKind !== "watson_coplay" && ev.isCheckPack !== true
  );
  const unitIds = Object.keys(curriculum.units);
  const caseRuns = summarizeCaseRuns(scopedEvents, unitIds);
  const out: Record<string, UnitMastery> = {};

  for (const unitId of unitIds) {
    const unitEvents = scopedEvents.filter((ev) => eventTargetsUnit(ev, unitId));
    if (unitEvents.length === 0) {
      out[unitId] = {
        unitId,
        status: "not_started",
        cleanSolveCount: 0,
        distinctSettings: [],
        hasProvedChain: false,
        spanDays: 0,
        latestSolveAt: null,
        missingCriteria: ["Start a case teaching this unit."],
      };
      continue;
    }

    const cleanRuns: CaseRunSummary[] = [];
    for (const run of caseRuns.values()) {
      if (!run.assessedUnits.has(unitId)) continue;
      if (run.maxHints > maxHints) continue;
      if (run.latestCorrectTs === null || run.latestCorrectIso === null) continue;

      const unitRunEvents = unitEvents.filter(
        (ev) =>
          `${ev.caseId}::${ev.caseVersion}` === run.caseKey &&
          ev.assesses.some((objId) => objId.startsWith(`${unitId}.`))
      );
      if (unitRunEvents.some((ev) => ev.attempts > 1 + maxRetries)) continue;

      const unitStepStatuses: Array<PlayEvent["status"]> = [];
      const seenStep = new Set<string>();
      for (const ev of unitRunEvents) {
        if (seenStep.has(ev.stepId)) continue;
        seenStep.add(ev.stepId);
        const finalStatus = run.latestStepStatus.get(ev.stepId);
        if (finalStatus !== undefined) unitStepStatuses.push(finalStatus);
      }

      if (
        unitStepStatuses.length > 0 &&
        unitStepStatuses.every((st) => st === "correct")
      ) {
        cleanRuns.push(run);
      }
    }

    const distinctSettings = [...new Set(cleanRuns.map((r) => r.setting))].sort(compareAscii);
    const hasProvedChain = cleanRuns.some((r) => r.provedAccusation);

    const validTimestamps = cleanRuns
      .map((r) => ({ ts: r.latestCorrectTs!, iso: r.latestCorrectIso! }))
      .sort((a, b) => a.ts - b.ts);

    const minTs = validTimestamps[0]?.ts;
    const latestEntry = validTimestamps[validTimestamps.length - 1];
    const spanDays =
      minTs !== undefined && latestEntry !== undefined
        ? Math.max(0, (latestEntry.ts - minTs) / MS_PER_DAY)
        : 0;

    const missingCriteria: string[] = [];
    if (cleanRuns.length < minCleanSolves) {
      missingCriteria.push(`Complete ${minCleanSolves - cleanRuns.length} more hint-free solve(s)`);
    }
    if (distinctSettings.length < minDistinctSettings) {
      missingCriteria.push(
        `Solve cleanly in at least ${minDistinctSettings} different settings`
      );
    }
    if (!hasProvedChain) {
      missingCriteria.push("Complete a full proved accusation chain");
    }
    if (cleanRuns.length === 0 || spanDays < minSpanDays) {
      missingCriteria.push(
        `Confirm again at least ${minSpanDays} days after your first solve`
      );
    }

    let status: UnitMastery["status"] = "practising";
    if (missingCriteria.length === 0 && latestEntry !== undefined) {
      const daysSinceLatest = Math.max(0, (nowMs - latestEntry.ts) / MS_PER_DAY);
      status = daysSinceLatest > reviewAfterDays ? "due_for_review" : "mastered";
    }

    out[unitId] = {
      unitId,
      status,
      cleanSolveCount: cleanRuns.length,
      distinctSettings,
      hasProvedChain,
      spanDays: Number(spanDays.toFixed(2)),
      latestSolveAt: latestEntry?.iso ?? null,
      missingCriteria,
    };
  }

  return out;
}

/**
 * Computes the top recurring traps within the trailing `windowDays` window (`PV-03`).
 */
export function computeTopTraps(
  events: readonly PlayEvent[],
  curriculum: CurriculumRegistry,
  nowIso: string,
  windowDays = 14,
  limit = 3,
  profileId?: string
): TopTrapSummary[] {
  const nowMs = parseIsoTimestampMs(nowIso, "computeTopTraps");
  const minMs = nowMs - windowDays * MS_PER_DAY;
  const scopedEvents = scopeEventsToProfile(events, profileId);
  const counts = new Map<string, number>();

  for (const ev of scopedEvents) {
    if (ev.eventKind === "watson_coplay" || ev.isCheckPack === true) continue;
    const ts = Date.parse(ev.timestamp);
    if (!Number.isFinite(ts) || ts < minMs || ts > nowMs) continue;
    for (const trapId of ev.traps) {
      counts.set(trapId, (counts.get(trapId) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort(([idA, cntA], [idB, cntB]) => cntB - cntA || compareAscii(idA, idB))
    .slice(0, limit)
    .map(([trapId, count]) => {
      const unitId = trapId.split("-")[0] ?? "";
      const trapDef = curriculum.units[unitId]?.traps[trapId];
      return {
        trapId,
        unitId,
        name: trapDef?.name ?? trapId,
        explanation: trapDef?.defaultFeedback ?? "Review the clue carefully before choosing.",
        count,
      };
    });
}

/**
 * Recommends side-case units needing spaced review or trap remediation (`TA-10`).
 */
export function recommendSideCases(
  mastery: Readonly<Record<string, UnitMastery>>,
  topTraps: readonly TopTrapSummary[],
  curriculum: CurriculumRegistry,
  reviewAfterDays = 21
): SideCaseRecommendation[] {
  const trapCountsByUnit = new Map<string, number>();
  for (const t of topTraps) {
    trapCountsByUnit.set(t.unitId, (trapCountsByUnit.get(t.unitId) ?? 0) + t.count);
  }

  const recs: SideCaseRecommendation[] = [];
  for (const [unitId, m] of Object.entries(mastery)) {
    const unit = curriculum.units[unitId];
    if (!unit) continue;
    const trapCount = trapCountsByUnit.get(unitId) ?? 0;

    if (m.status === "due_for_review") {
      recs.push({
        unitId,
        kidName: unit.kidName,
        reason: `Due for spaced review (> ${reviewAfterDays} days since last clean solve)`,
        priority: 100 + trapCount,
      });
    } else if (m.status === "practising") {
      recs.push({
        unitId,
        kidName: unit.kidName,
        reason:
          trapCount > 0
            ? `Recurring trap detected (${trapCount} recent hit(s))`
            : m.missingCriteria[0] ?? "Keep practising",
        priority: 50 + trapCount,
      });
    }
  }

  return recs.sort((a, b) => b.priority - a.priority || compareAscii(a.unitId, b.unitId));
}
