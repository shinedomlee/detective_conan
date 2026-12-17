import type { ConfidenceLevelSchema, PlayEvent } from "@dc/core";
import type { z } from "zod";

type ConfidenceLevel = z.output<typeof ConfidenceLevelSchema>;

export interface ConfidenceBucketStats {
  level: ConfidenceLevel;
  targetRate: number;
  total: number;
  correct: number;
  accuracy: number | null;
  gap: number | null;
}

export interface CalibrationSummary {
  totalRated: number;
  overallAccuracy: number | null;
  score: number | null;
  buckets: ConfidenceBucketStats[];
  insight: string;
}

const TARGET_RATES: Record<ConfidenceLevel, number> = {
  guess: 0.35,
  think: 0.7,
  sure: 0.95,
};

const LEVELS: readonly ConfidenceLevel[] = ["guess", "think", "sure"];

/**
 * Compares stated confidence ("guess" / "think" / "sure") against actual accuracy (`TA-12`).
 */
export function computeCalibration(
  events: readonly PlayEvent[],
  options: { profileId?: string } = {}
): CalibrationSummary {
  const scoped = options.profileId !== undefined
    ? events.filter((ev) => ev.profileId === options.profileId)
    : events;

  const rated = scoped.filter(
    (ev) => ev.eventKind !== "watson_coplay" && ev.confidence !== undefined
  );

  const counts: Record<ConfidenceLevel, { total: number; correct: number }> = {
    guess: { total: 0, correct: 0 },
    think: { total: 0, correct: 0 },
    sure: { total: 0, correct: 0 },
  };

  let totalCorrect = 0;
  for (const ev of rated) {
    const level = ev.confidence;
    if (!level) continue;
    counts[level].total += 1;
    const ok = ev.status === "correct" || ev.proofStatus === "proved";
    if (ok) {
      counts[level].correct += 1;
      totalCorrect += 1;
    }
  }

  let weightedAbsError = 0;
  const buckets: ConfidenceBucketStats[] = LEVELS.map((level) => {
    const { total, correct } = counts[level];
    const targetRate = TARGET_RATES[level];
    const accuracy = total > 0 ? Number((correct / total).toFixed(3)) : null;
    const gap = accuracy !== null ? Number((accuracy - targetRate).toFixed(3)) : null;
    if (accuracy !== null) {
      weightedAbsError += total * Math.abs(accuracy - targetRate);
    }
    return { level, targetRate, total, correct, accuracy, gap };
  });

  const totalRated = rated.length;
  const overallAccuracy =
    totalRated > 0 ? Number((totalCorrect / totalRated).toFixed(3)) : null;
  const score =
    totalRated > 0
      ? Math.max(0, Math.min(100, Math.round((1 - weightedAbsError / totalRated) * 100)))
      : null;

  const sureBucket = buckets.find((b) => b.level === "sure");
  const guessBucket = buckets.find((b) => b.level === "guess");
  let insight = "Rate confidence on an accusation to measure calibration.";
  if (totalRated > 0) {
    if (sureBucket && sureBucket.total > 0 && (sureBucket.accuracy ?? 1) < 0.75) {
      insight =
        "Overconfident on 'Sure' picks — double-check proof clues before locking in.";
    } else if (guessBucket && guessBucket.total >= 2 && (guessBucket.accuracy ?? 0) >= 0.8) {
      insight =
        "Often right even when marked 'Guess' — trust the clues already proved!";
    } else if ((score ?? 0) >= 80) {
      insight = "Well calibrated: confidence matches actual proof accuracy.";
    } else {
      insight = "Calibration is developing — match confidence to whether clues prove one answer.";
    }
  }

  return {
    totalRated,
    overallAccuracy,
    score,
    buckets,
    insight,
  };
}
