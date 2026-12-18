import type { PlayEvent } from "@dc/core";

export function parseEventTsMs(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

export function compareEventsChronological(
  a: { ev: PlayEvent; idx: number },
  b: { ev: PlayEvent; idx: number }
): number {
  const tsA = parseEventTsMs(a.ev.timestamp);
  const tsB = parseEventTsMs(b.ev.timestamp);
  if (tsA !== tsB) return tsA - tsB;
  return a.idx - b.idx;
}

/**
 * True only for graded puzzle or accusation submissions (excludes auxiliary telemetry events).
 */
export function isAssessmentEvent(ev: PlayEvent): boolean {
  return (
    ev.eventKind === undefined ||
    ev.eventKind === "interaction" ||
    ev.eventKind === "accuse"
  );
}

export interface SegmentedRun {
  events: PlayEvent[];
  firstTs: number;
  latestTs: number;
}

/**
 * Segments a single-case chronologically ordered event stream into separate playthrough runs.
 * A new run begins whenever an assessment step is repeated with `attempts <= prevMaxAttempts`.
 */
export function segmentCaseRuns(events: readonly PlayEvent[]): SegmentedRun[] {
  const ordered = events
    .map((ev, idx) => ({ ev, idx }))
    .sort(compareEventsChronological)
    .map((x) => x.ev);

  const runs: SegmentedRun[] = [];
  let current: SegmentedRun | null = null;
  let currentCaseVersion: string | null = null;
  const stepMaxAttempts = new Map<string, number>();
  const completedSteps = new Set<string>();
  const seenDemos = new Set<string>();
  const seenChoices = new Set<string>();

  for (const ev of ordered) {
    const rawTs = Date.parse(ev.timestamp);
    const ts: number = Number.isFinite(rawTs) ? rawTs : (current?.latestTs ?? 0);

    const prevAttempts = isAssessmentEvent(ev) ? stepMaxAttempts.get(ev.stepId) : undefined;
    const shouldSplit =
      !current ||
      (currentCaseVersion !== null && ev.caseVersion !== currentCaseVersion) ||
      (prevAttempts !== undefined && ev.attempts <= prevAttempts) ||
      (ev.eventKind === "demo" && (seenDemos.has(ev.stepId) || stepMaxAttempts.has(ev.stepId))) ||
      (ev.eventKind === "choice" && seenChoices.has(ev.stepId)) ||
      (ev.eventKind === "hint" && completedSteps.has(ev.stepId));

    if (shouldSplit) {
      current = { events: [], firstTs: ts, latestTs: ts };
      runs.push(current);
      currentCaseVersion = ev.caseVersion;
      stepMaxAttempts.clear();
      completedSteps.clear();
      seenDemos.clear();
      seenChoices.clear();
    }

    if (isAssessmentEvent(ev)) {
      stepMaxAttempts.set(ev.stepId, Math.max(stepMaxAttempts.get(ev.stepId) ?? 0, ev.attempts));
      if (ev.status === "correct") {
        completedSteps.add(ev.stepId);
      }
    } else if (ev.eventKind === "demo") {
      seenDemos.add(ev.stepId);
    } else if (ev.eventKind === "choice") {
      seenChoices.add(ev.stepId);
    }

    current!.firstTs = Math.min(current!.firstTs, ts);
    current!.latestTs = Math.max(current!.latestTs, ts);
    current!.events.push(ev);
  }

  return runs;
}
