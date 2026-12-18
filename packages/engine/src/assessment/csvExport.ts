import type { CurriculumRegistry, PlayEvent } from "@dc/core";
import {
  compareEventsChronological,
  isAssessmentEvent,
  segmentCaseRuns,
} from "./eventFilters.js";

const CSV_FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const CSV_LEADING_WS_FORMULA = /^[\s\r\n]+[=+\-@]/;

/**
 * Escapes and neutralizes a single CSV cell against RFC 4180 delimiters and spreadsheet formula injection.
 */
export function escapeCsvCell(value: string): string {
  const safe =
    CSV_FORMULA_TRIGGER.test(value) || CSV_LEADING_WS_FORMULA.test(value) ? `'${value}` : value;
  if (safe !== value || /[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function extractUnitIds(ev: PlayEvent, curriculum?: CurriculumRegistry): string[] {
  const units = new Set<string>();
  for (const objId of ev.assesses) {
    const u = objId.split(".")[0];
    if (u && (!curriculum || curriculum.units[u])) units.add(u);
  }
  for (const trapId of ev.traps) {
    const u = trapId.split("-")[0];
    if (u && (!curriculum || curriculum.units[u])) units.add(u);
  }
  return [...units].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Exports player events to CSV with formula-injection neutralization (`PV-08`).
 */
export function exportEventsToCsv(
  events: readonly PlayEvent[],
  curriculum?: CurriculumRegistry,
  options: { profileId?: string } = {}
): string {
  const scoped = options.profileId !== undefined
    ? events.filter((ev) => ev.profileId === options.profileId)
    : events;
  const ordered = scoped
    .map((ev, idx) => ({ ev, idx }))
    .sort(compareEventsChronological)
    .map((x) => x.ev);

  const header = [
    "eventId",
    "profileId",
    "caseId",
    "caseVersion",
    "setting",
    "eventKind",
    "stepId",
    "unitIds",
    "assesses",
    "traps",
    "status",
    "proofStatus",
    "confidence",
    "watsonRating",
    "hintsUsed",
    "attempts",
    "durationMs",
    "isCheckPack",
    "timestamp",
  ].join(",");

  const rows = ordered.map((ev) => {
    const cells = [
      ev.eventId,
      ev.profileId,
      ev.caseId,
      ev.caseVersion,
      ev.setting,
      ev.eventKind ?? "interaction",
      ev.stepId,
      extractUnitIds(ev, curriculum).join(";"),
      ev.assesses.join(";"),
      ev.traps.join(";"),
      ev.status,
      ev.proofStatus ?? "",
      ev.confidence ?? "",
      ev.watsonRating ?? "",
      String(ev.hintsUsed),
      String(ev.attempts),
      String(ev.durationMs),
      ev.isCheckPack ? "true" : "false",
      ev.timestamp,
    ];
    return cells.map(escapeCsvCell).join(",");
  });

  return [header, ...rows].join("\n");
}

export interface BeforeAfterUnitComparison {
  unitId: string;
  kidName: string;
  taught: boolean;
  preTotal: number;
  preCorrect: number;
  preAccuracy: number | null;
  postTotal: number;
  postCorrect: number;
  postAccuracy: number | null;
  delta: number | null;
}

export interface BeforeAfterReport {
  valid: boolean;
  invalidReason?: string;
  hasPre: boolean;
  hasPost: boolean;
  taughtAvgDelta: number | null;
  untaughtAvgDelta: number | null;
  units: BeforeAfterUnitComparison[];
  summary: string;
}

interface CheckRunGroup {
  key: string;
  firstTs: number;
  latestTs: number;
  events: PlayEvent[];
}

function summarizeCheckAccuracyByUnit(
  events: readonly PlayEvent[]
): Map<string, { total: number; correct: number }> {
  const byStepUnit = new Map<string, { unitId: string; firstCleanCorrect: boolean }>();
  for (const ev of events) {
    const unitIds = new Set(ev.assesses.map((objId) => objId.split(".")[0]).filter(Boolean) as string[]);
    for (const unitId of unitIds) {
      const stepKey = `${unitId}::${ev.caseId}::${ev.stepId}`;
      if (!byStepUnit.has(stepKey)) {
        // First-try accuracy without hints best reflects transfer check mastery
        byStepUnit.set(stepKey, {
          unitId,
          firstCleanCorrect: ev.status === "correct" && ev.attempts === 1 && ev.hintsUsed === 0,
        });
      }
    }
  }
  const counts = new Map<string, { total: number; correct: number }>();
  for (const entry of byStepUnit.values()) {
    const cur = counts.get(entry.unitId) ?? { total: 0, correct: 0 };
    cur.total += 1;
    if (entry.firstCleanCorrect) cur.correct += 1;
    counts.set(entry.unitId, cur);
  }
  return counts;
}

function segmentCheckSessions(
  checkEvents: readonly PlayEvent[],
  storyEvents: readonly PlayEvent[]
): CheckRunGroup[] {
  const storyTimestamps = storyEvents
    .map((ev) => Date.parse(ev.timestamp))
    .filter((ts) => Number.isFinite(ts));

  const sessions: CheckRunGroup[] = [];
  let current: CheckRunGroup | null = null;
  let stepLastAttempts = new Map<string, number>();
  let sessionUnits = new Set<string>();
  let prevCaseId: string | null = null;
  let prevTs = 0;

  for (const ev of checkEvents) {
    const rawTs = Date.parse(ev.timestamp);
    const ts = Number.isFinite(rawTs) ? rawTs : prevTs;
    const stepKey = `${ev.caseId}::${ev.stepId}`;
    const prevAttempts = stepLastAttempts.get(stepKey);
    const evUnits = ev.assesses.map((objId) => objId.split(".")[0]).filter(Boolean) as string[];

    const isRepeatedStepRestart = prevAttempts !== undefined && ev.attempts <= prevAttempts;
    const hasInterveningStory =
      prevCaseId !== null &&
      ev.caseId !== prevCaseId &&
      storyTimestamps.some((sTs) => sTs > prevTs && sTs < ts);
    const isLargeTimeGap =
      prevCaseId !== null && ev.caseId !== prevCaseId && ts - prevTs >= 4 * 60 * 60 * 1000;
    const overlapsExistingUnits =
      prevCaseId !== null &&
      ev.caseId !== prevCaseId &&
      evUnits.some((u) => sessionUnits.has(u));

    if (
      !current ||
      isRepeatedStepRestart ||
      hasInterveningStory ||
      isLargeTimeGap ||
      overlapsExistingUnits
    ) {
      current = {
        key: `session-${sessions.length + 1}`,
        firstTs: ts,
        latestTs: ts,
        events: [],
      };
      sessions.push(current);
      stepLastAttempts = new Map();
      sessionUnits = new Set();
    }

    current.firstTs = Math.min(current.firstTs, ts);
    current.latestTs = Math.max(current.latestTs, ts);
    current.events.push(ev);
    stepLastAttempts.set(stepKey, Math.max(stepLastAttempts.get(stepKey) ?? 0, ev.attempts));
    for (const u of evUnits) sessionUnits.add(u);
    prevCaseId = ev.caseId;
    prevTs = ts;
  }

  return sessions;
}

/**
 * Compares taught vs. untaught unit accuracy between baseline (PRE) and post (POST) Check Packs (`TA-13`).
 */
export function computeBeforeAfterComparison(
  events: readonly PlayEvent[],
  curriculum: CurriculumRegistry,
  options: { profileId?: string } = {}
): BeforeAfterReport {
  const scoped = options.profileId !== undefined
    ? events.filter((ev) => ev.profileId === options.profileId)
    : events;
  const ordered = scoped
    .map((ev, idx) => ({ ev, idx }))
    .sort(compareEventsChronological)
    .map((x) => x.ev);

  const checkEvents = ordered.filter(
    (ev) => ev.isCheckPack === true && isAssessmentEvent(ev)
  );
  const storyEvents = ordered.filter(
    (ev) => ev.isCheckPack !== true && isAssessmentEvent(ev)
  );

  if (checkEvents.length === 0) {
    return {
      valid: true,
      hasPre: false,
      hasPost: false,
      taughtAvgDelta: null,
      untaughtAvgDelta: null,
      units: [],
      summary: "Complete Before Check (CHECK-R1-PRE) before Casebook 1 to measure progress.",
    };
  }

  const isPreCase = (caseId: string) => /(?:^|-)PRE$/i.test(caseId);
  const isPostCase = (caseId: string) => /(?:^|-)POST$/i.test(caseId);
  const hasExplicitPreOrPost = checkEvents.some((ev) => isPreCase(ev.caseId) || isPostCase(ev.caseId));

  let preGroup: CheckRunGroup | null = null;
  let postGroup: CheckRunGroup | null = null;

  if (hasExplicitPreOrPost) {
    const preRuns = segmentCaseRuns(checkEvents.filter((ev) => isPreCase(ev.caseId)));
    const postRuns = segmentCaseRuns(checkEvents.filter((ev) => isPostCase(ev.caseId)));
    const firstPre = preRuns[0];
    if (firstPre) {
      preGroup = { key: "PRE", firstTs: firstPre.firstTs, latestTs: firstPre.latestTs, events: firstPre.events };
    }
    const lastPost = postRuns[postRuns.length - 1];
    if (lastPost) {
      postGroup = { key: "POST", firstTs: lastPost.firstTs, latestTs: lastPost.latestTs, events: lastPost.events };
    }
  } else {
    const groups = segmentCheckSessions(checkEvents, storyEvents);
    preGroup = groups[0] ?? null;
    postGroup = groups.length >= 2 ? groups[groups.length - 1]! : null;
  }

  let valid = true;
  let invalidReason: string | undefined;

  if (!preGroup && postGroup) {
    valid = false;
    invalidReason = "After Check was taken before any Before Check baseline.";
  } else if (preGroup && postGroup && postGroup.firstTs < preGroup.firstTs) {
    valid = false;
    invalidReason = "After Check was recorded earlier than Before Check.";
  } else if (
    preGroup &&
    storyEvents.some((ev) => {
      const ts = Date.parse(ev.timestamp);
      return Number.isFinite(ts) && ts < preGroup.firstTs;
    })
  ) {
    valid = false;
    invalidReason = "Story or side cases were played before completing the Before Check baseline.";
  }

  const preMap = preGroup ? summarizeCheckAccuracyByUnit(preGroup.events) : new Map();
  const postMap = postGroup ? summarizeCheckAccuracyByUnit(postGroup.events) : new Map();

  const cutoffTs = postGroup ? postGroup.latestTs : (preGroup?.latestTs ?? 0);
  const taughtUnits = new Set<string>();
  for (const ev of storyEvents) {
    const ts = Date.parse(ev.timestamp);
    if (Number.isFinite(ts) && ts > cutoffTs) continue;
    for (const objId of ev.assesses) {
      const unitId = objId.split(".")[0];
      if (unitId) taughtUnits.add(unitId);
    }
  }

  const allCheckedUnits = [...new Set([...preMap.keys(), ...postMap.keys()])].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );

  const units: BeforeAfterUnitComparison[] = allCheckedUnits.map((unitId) => {
    const pre = preMap.get(unitId) ?? { total: 0, correct: 0 };
    const post = postMap.get(unitId) ?? { total: 0, correct: 0 };
    const preAccuracy = pre.total > 0 ? Number((pre.correct / pre.total).toFixed(3)) : null;
    const postAccuracy = post.total > 0 ? Number((post.correct / post.total).toFixed(3)) : null;
    const delta =
      valid && preAccuracy !== null && postAccuracy !== null
        ? Number((postAccuracy - preAccuracy).toFixed(3))
        : null;
    return {
      unitId,
      kidName: curriculum.units[unitId]?.kidName ?? unitId,
      taught: taughtUnits.has(unitId),
      preTotal: pre.total,
      preCorrect: pre.correct,
      preAccuracy,
      postTotal: post.total,
      postCorrect: post.correct,
      postAccuracy,
      delta,
    };
  });

  const avgDelta = (items: BeforeAfterUnitComparison[]): number | null => {
    if (!valid) return null;
    const deltas = items.map((i) => i.delta).filter((d): d is number => d !== null);
    if (deltas.length === 0) return null;
    const sum = deltas.reduce((acc, d) => acc + d, 0);
    return Number((sum / deltas.length).toFixed(3));
  };

  const taughtAvgDelta = avgDelta(units.filter((u) => u.taught));
  const untaughtAvgDelta = avgDelta(units.filter((u) => !u.taught));

  let summary = "Baseline check recorded. Finish Rank 1 and take After Check to measure growth.";
  if (!valid && invalidReason) {
    summary = `Comparison invalid: ${invalidReason}`;
  } else if (postGroup) {
    if (taughtAvgDelta !== null && untaughtAvgDelta !== null) {
      summary = `Taught units changed by ${taughtAvgDelta >= 0 ? "+" : ""}${Math.round(taughtAvgDelta * 100)}% vs. untaught control ${untaughtAvgDelta >= 0 ? "+" : ""}${Math.round(untaughtAvgDelta * 100)}%.`;
    } else if (taughtAvgDelta !== null) {
      summary = `Taught units changed by ${taughtAvgDelta >= 0 ? "+" : ""}${Math.round(taughtAvgDelta * 100)}%.`;
    } else {
      summary = "Before and After checks compared across checked units.";
    }
  }

  return {
    valid,
    ...(invalidReason !== undefined ? { invalidReason } : {}),
    hasPre: preGroup !== null,
    hasPost: postGroup !== null,
    taughtAvgDelta,
    untaughtAvgDelta,
    units,
    summary,
  };
}
