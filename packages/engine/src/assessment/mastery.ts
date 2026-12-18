import {
  getTeachingPolicy,
  type CurriculumRegistry,
  type MasteryCriteria,
  type PlayEvent,
  type TeachingPolicy,
  type UnitMastery,
} from "@dc/core";
import { isAssessmentEvent, segmentCaseRuns } from "./eventFilters.js";

const MS_PER_DAY = 86_400_000;

export interface MasteryCriteriaOptions extends Partial<MasteryCriteria> {
  minCleanSolves?: number;
  minDistinctSettings?: number;
  minSpanDays?: number;
}

export interface ComputeMasteryOptions {
  profileId?: string;
  reviewAfterDays?: number;
  policy?: TeachingPolicy;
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
  return ev.assesses.some((objId) => objId.startsWith(`${unitId}.`));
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

interface EvaluatedCaseRun {
  caseKey: string;
  setting: PlayEvent["setting"];
  maxHints: number;
  provedAccusation: boolean;
  latestStepStatus: Map<string, PlayEvent["status"]>;
  stepMaxAttempts: Map<string, number>;
  assessedUnits: Set<string>;
  unitMaxAttempts: Map<string, number>;
  unitStepIds: Map<string, Set<string>>;
  latestCorrectTs: number | null;
  latestCorrectIso: string | null;
}

function summarizeSegmentedRunsByCase(
  events: readonly PlayEvent[],
  unitIds: readonly string[]
): Map<string, EvaluatedCaseRun[]> {
  const eventsByCase = new Map<string, PlayEvent[]>();
  for (const ev of events) {
    const caseKey = ev.caseId;
    const bucket = eventsByCase.get(caseKey) ?? [];
    bucket.push(ev);
    eventsByCase.set(caseKey, bucket);
  }

  const runsByCase = new Map<string, EvaluatedCaseRun[]>();
  for (const [caseKey, caseEvents] of eventsByCase) {
    const segmented = segmentCaseRuns(caseEvents);
    const evaluatedRuns: EvaluatedCaseRun[] = [];
    for (const seg of segmented) {
      const setting = seg.events[0]?.setting ?? "airport";
      let maxHints = 0;
      let provedAccusation = false;
      const latestStepStatus = new Map<string, PlayEvent["status"]>();
      const stepMaxAttempts = new Map<string, number>();
      const assessedUnits = new Set<string>();
      const unitMaxAttempts = new Map<string, number>();
      const unitStepIds = new Map<string, Set<string>>();
      let latestCorrectTs: number | null = null;
      let latestCorrectIso: string | null = null;

      for (const ev of seg.events) {
        if (!isAssessmentEvent(ev)) continue;
        maxHints = Math.max(maxHints, ev.hintsUsed);
        if (ev.proofStatus === "proved") {
          provedAccusation = true;
        }
        latestStepStatus.set(ev.stepId, ev.status);
        stepMaxAttempts.set(
          ev.stepId,
          Math.max(stepMaxAttempts.get(ev.stepId) ?? 0, ev.attempts)
        );

        for (const unitId of unitIds) {
          if (ev.assesses.some((objId) => objId.startsWith(`${unitId}.`))) {
            assessedUnits.add(unitId);
            unitMaxAttempts.set(
              unitId,
              Math.max(unitMaxAttempts.get(unitId) ?? 0, ev.attempts)
            );
            const stepSet = unitStepIds.get(unitId) ?? new Set<string>();
            stepSet.add(ev.stepId);
            unitStepIds.set(unitId, stepSet);
          }
        }

        if (ev.status === "correct") {
          const ts = Date.parse(ev.timestamp);
          if (Number.isFinite(ts) && (latestCorrectTs === null || ts > latestCorrectTs)) {
            latestCorrectTs = ts;
            latestCorrectIso = ev.timestamp;
          }
        }
      }

      evaluatedRuns.push({
        caseKey,
        setting,
        maxHints,
        provedAccusation,
        latestStepStatus,
        stepMaxAttempts,
        assessedUnits,
        unitMaxAttempts,
        unitStepIds,
        latestCorrectTs,
        latestCorrectIso,
      });
    }
    runsByCase.set(caseKey, evaluatedRuns);
  }
  return runsByCase;
}

/**
 * Pure Mastery Engine (`TA-01`, `TA-09`): applies `TeachingPolicy.masteryCriteria` per unit
 * across segmented replays (best/latest qualifying proved run per distinct case).
 */
export function computeUnitMastery(
  events: readonly PlayEvent[],
  curriculum: CurriculumRegistry,
  nowIso: string,
  options: ComputeMasteryOptions = {}
): Record<string, UnitMastery> {
  const baseCriteria = (options.policy ?? getTeachingPolicy("R1")).masteryCriteria;
  const reviewAfterDays = options.reviewAfterDays ?? 21;
  const minCleanSolves =
    options.criteria?.minSolves ?? options.criteria?.minCleanSolves ?? baseCriteria.minSolves;
  const minDistinctSettings =
    options.criteria?.minSettings ?? options.criteria?.minDistinctSettings ?? baseCriteria.minSettings;
  const requireProved = options.criteria?.requireProved ?? baseCriteria.requireProved;
  const maxHints = options.criteria?.maxHints ?? baseCriteria.maxHints;
  const maxRetries = options.criteria?.maxRetries ?? baseCriteria.maxRetries;
  const minSpanDays =
    options.criteria?.minSpacingDays ?? options.criteria?.minSpanDays ?? baseCriteria.minSpacingDays;

  const nowMs = parseIsoTimestampMs(nowIso, "computeUnitMastery");
  const scopedEvents = scopeEventsToProfile(events, options.profileId).filter(
    (ev) => isAssessmentEvent(ev) && ev.isCheckPack !== true
  );
  const unitIds = Object.keys(curriculum.units);
  const runsByCase = summarizeSegmentedRunsByCase(scopedEvents, unitIds);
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

    const cleanRuns: EvaluatedCaseRun[] = [];
    let unprovedCleanCases = 0;

    for (const caseRuns of runsByCase.values()) {
      const cleanUnproved = caseRuns.filter((run) => {
        if (!run.assessedUnits.has(unitId)) return false;
        if (run.maxHints > maxHints) return false;
        if (run.latestCorrectTs === null || run.latestCorrectIso === null) return false;
        if ((run.unitMaxAttempts.get(unitId) ?? 0) > 1 + maxRetries) return false;
        const stepIds = run.unitStepIds.get(unitId);
        if (!stepIds || stepIds.size === 0) return false;
        for (const sid of stepIds) {
          if (run.latestStepStatus.get(sid) !== "correct") return false;
        }
        return true;
      });

      if (cleanUnproved.length === 0) continue;

      const qualifying = requireProved
        ? cleanUnproved.filter((r) => r.provedAccusation)
        : cleanUnproved;

      if (qualifying.length === 0) {
        unprovedCleanCases += 1;
        continue;
      }

      // Pick the latest qualifying run for this distinct case
      const best = qualifying[qualifying.length - 1]!;
      cleanRuns.push(best);
    }

    const distinctSettings = [...new Set(cleanRuns.map((r) => r.setting))].sort(compareAscii);
    const hasProvedChain =
      !requireProved ||
      (cleanRuns.length > 0 && (cleanRuns.length >= minCleanSolves || unprovedCleanCases === 0));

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
    if (!isAssessmentEvent(ev) || ev.isCheckPack === true) continue;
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
