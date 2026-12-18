import type {
  EarnedCardRecord,
  PackManifest,
  PillarId,
  Rank,
  RuntimeRegistries,
  VMSnapshot,
} from "@dc/core";

export type CaseProgressStatus = "new" | "in_progress" | "completed" | "coming_soon";

export interface CaseTopicInfo {
  unitId: string;
  pillarId: PillarId;
  pillarName: string;
  kidName: string;
  formalName: string;
  rule: string;
  example: string;
  objectives: string[];
}

export interface CaseLockStatus {
  locked: boolean;
  reason?: string;
}

export interface CaseCatalogEntry {
  id: string;
  order: number;
  globalOrder: number;
  title: string;
  summary: string;
  minutes: number;
  playable: boolean;
  locked: boolean;
  replayBlocked?: boolean;
  lockReason?: string;
  status: CaseProgressStatus;
  stars: number | null;
  cluesFound: number;
  topics: CaseTopicInfo[];
}

export interface CasebookCatalogView {
  packId: string;
  title: string;
  description: string;
  rank: Rank;
  settingLabel: string;
  cases: CaseCatalogEntry[];
  playableCount: number;
  totalCount: number;
  completedCount: number;
  earnedCardsCount: number;
  resumeCaseId: string | null;
  pillars: Array<{ id: PillarId; name: string; caseCount: number }>;
}

export interface BuildCasebookCatalogInput {
  manifest: PackManifest;
  registries: RuntimeRegistries;
  snapshots: ReadonlyMap<string, VMSnapshot>;
  earnedCards: readonly EarnedCardRecord[];
  lockMap?: ReadonlyMap<string, CaseLockStatus>;
  caseNumberOffset?: number;
  allowCheckReplay?: boolean;
}

/**
 * Enforces sequential casebook locks (`EN-13`, `TA-13`):
 * `CHECK-R1-PRE` unlocks `CB1-01` & `SIDE-R1`; story cases unlock sequentially (`CB1 -> CB2 -> CB3`);
 * `CB3-05` unlocks `CHECK-R1-POST`; already-solved cases stay unlocked for replay.
 */
export function computeCaseLockMap(
  manifestsByPackId: ReadonlyMap<string, PackManifest>,
  allSnapshots: ReadonlyMap<string, VMSnapshot>,
  unlockAllCases = false,
  historicallySolvedIds?: ReadonlySet<string>
): Map<string, CaseLockStatus> {
  const result = new Map<string, CaseLockStatus>();
  const isSolved = (caseId: string): boolean =>
    allSnapshots.get(caseId)?.completed === true || historicallySolvedIds?.has(caseId) === true;

  if (unlockAllCases) {
    for (const manifest of manifestsByPackId.values()) {
      for (const c of manifest.cases) {
        result.set(c.id, { locked: false });
      }
    }
    return result;
  }

  const storyPacks = [...manifestsByPackId.values()]
    .filter((m) => (m.kind ?? "story") === "story")
    .sort((a, b) => (a.packId < b.packId ? -1 : a.packId > b.packId ? 1 : 0));

  const storySequence: string[] = [];
  for (const pack of storyPacks) {
    const orderedCases = [...pack.cases].sort((a, b) => a.order - b.order);
    for (const c of orderedCases) {
      storySequence.push(c.id);
    }
  }

  const hasPreCheck = [...manifestsByPackId.values()].some(
    (m) => m.kind === "check" && m.cases.some((c) => c.id === "CHECK-R1-PRE")
  );
  const preReady = !hasPreCheck || isSolved("CHECK-R1-PRE");
  const lastStoryId = storySequence[storySequence.length - 1];

  storySequence.forEach((caseId, idx) => {
    if (isSolved(caseId)) {
      result.set(caseId, { locked: false });
      return;
    }
    if (idx === 0) {
      result.set(
        caseId,
        preReady
          ? { locked: false }
          : { locked: true, reason: "Complete Before Check (CHECK-R1-PRE) first" }
      );
      return;
    }
    const prevId = storySequence[idx - 1]!;
    result.set(
      caseId,
      isSolved(prevId)
        ? { locked: false }
        : { locked: true, reason: `Solve ${prevId} first` }
    );
  });

  for (const manifest of manifestsByPackId.values()) {
    const kind = manifest.kind ?? "story";
    for (const c of manifest.cases) {
      if (result.has(c.id)) continue;
      if (isSolved(c.id)) {
        result.set(c.id, { locked: false });
        continue;
      }
      if (kind === "side") {
        result.set(
          c.id,
          preReady
            ? { locked: false }
            : { locked: true, reason: "Complete Before Check (CHECK-R1-PRE) first" }
        );
      } else if (kind === "check") {
        if (/(?:^|-)POST$/i.test(c.id)) {
          const postReady = !lastStoryId || isSolved(lastStoryId);
          result.set(
            c.id,
            postReady
              ? { locked: false }
              : { locked: true, reason: `Complete ${lastStoryId} (Rank 1 finale) first` }
          );
        } else {
          result.set(c.id, { locked: false });
        }
      } else {
        result.set(c.id, { locked: false });
      }
    }
  }

  return result;
}

/**
 * Returns true when a completed pre/post check case must not be replayed directly.
 */
export function isCheckReplayBlocked(
  caseId: string,
  manifestsByPackId: ReadonlyMap<string, PackManifest>,
  snapshotsByCaseId: Readonly<Record<string, VMSnapshot>>,
  allowCheckReplay: boolean
): boolean {
  if (allowCheckReplay || snapshotsByCaseId[caseId]?.completed !== true) {
    return false;
  }
  for (const m of manifestsByPackId.values()) {
    if (m.kind === "check" && m.cases.some((c) => c.id === caseId)) {
      return true;
    }
  }
  return false;
}

function resolveUnitTopics(
  unitIds: readonly string[],
  assesses: readonly string[],
  registries: RuntimeRegistries,
  targetRank: Rank
): CaseTopicInfo[] {
  const pillarNames = new Map(registries.curriculum.pillars.map((p) => [p.id, p.name]));
  const topics: CaseTopicInfo[] = [];

  for (const unitId of new Set(unitIds)) {
    const unit = registries.curriculum.units[unitId];
    if (!unit) continue;

    const assessedTexts = assesses
      .filter((id) => id.startsWith(`${unitId}.`))
      .map((id) => unit.objectives[id]?.text)
      .filter((t): t is string => Boolean(t));

    const objectiveEntries = Object.values(unit.objectives);
    const rankTexts = objectiveEntries.filter((o) => o.rank === targetRank).map((o) => o.text);
    const fallbackTexts = objectiveEntries.slice(0, 2).map((o) => o.text);
    const objectives =
      assessedTexts.length > 0 ? assessedTexts : rankTexts.length > 0 ? rankTexts : fallbackTexts;

    topics.push({
      unitId,
      pillarId: unit.pillar,
      pillarName: pillarNames.get(unit.pillar) ?? unit.pillar,
      kidName: unit.kidName,
      formalName: unit.formalName,
      rule: unit.card.rule,
      example: unit.card.example,
      objectives,
    });
  }

  return topics;
}

/**
 * Projects compiled pack metadata, curriculum registries, and player snapshots
 * into a pure Welcome / Casebook view model sorted by case order.
 */
export function buildCasebookCatalog({
  manifest,
  registries,
  snapshots,
  earnedCards,
  lockMap,
  caseNumberOffset = 0,
  allowCheckReplay = false,
}: BuildCasebookCatalogInput): CasebookCatalogView {
  const isCheck = manifest.kind === "check";
  const playableItems: CaseCatalogEntry[] = manifest.cases.map((c) => {
    const snap = snapshots.get(c.id);
    const status: CaseProgressStatus = !snap
      ? "new"
      : snap.completed
        ? "completed"
        : "in_progress";
    const lockInfo = lockMap?.get(c.id);
    const locked = lockInfo?.locked ?? false;
    const replayBlocked = isCheck && status === "completed" && !allowCheckReplay;

    return {
      id: c.id,
      order: c.order,
      globalOrder: caseNumberOffset + c.order,
      title: c.title ?? c.id,
      summary: c.summary ?? "Open this case file to investigate the clues and solve the mystery.",
      minutes: c.minutes ?? 12,
      playable: true,
      locked,
      ...(replayBlocked ? { replayBlocked: true } : {}),
      ...(lockInfo?.reason !== undefined ? { lockReason: lockInfo.reason } : {}),
      status,
      stars: snap ? snap.reputationStars : null,
      cluesFound: snap ? snap.tools.clues.length : 0,
      topics: resolveUnitTopics(c.units ?? [], c.assesses ?? [], registries, manifest.rank),
    };
  });

  const upcomingItems: CaseCatalogEntry[] = (manifest.upcoming ?? []).map((u) => ({
    id: u.id,
    order: u.order,
    globalOrder: caseNumberOffset + u.order,
    title: u.title,
    summary: u.summary,
    minutes: u.minutes ?? 12,
    playable: false,
    locked: true,
    lockReason: `Coming Soon in ${manifest.packId}`,
    status: "coming_soon",
    stars: null,
    cluesFound: 0,
    topics: resolveUnitTopics(u.units, [], registries, manifest.rank),
  }));

  const cases = [...playableItems, ...upcomingItems].sort((a, b) => a.order - b.order);

  const playableCases = cases.filter((c) => c.playable);
  const unlockedPlayable = playableCases.filter((c) => !c.locked && !c.replayBlocked);
  const inProgress = unlockedPlayable.find((c) => c.status === "in_progress");
  const unstarted = unlockedPlayable.find((c) => c.status === "new");
  const resumeCaseId = inProgress?.id ?? unstarted?.id ?? unlockedPlayable[0]?.id ?? null;

  const completedCount = cases.filter((c) => c.playable && c.status === "completed").length;
  const distinctEarnedUnits = new Set(earnedCards.map((c) => c.unitId));

  const pillarCaseCounts = new Map<PillarId, number>();
  for (const item of cases) {
    const seenInCase = new Set<PillarId>();
    for (const topic of item.topics) {
      if (!seenInCase.has(topic.pillarId)) {
        seenInCase.add(topic.pillarId);
        pillarCaseCounts.set(topic.pillarId, (pillarCaseCounts.get(topic.pillarId) ?? 0) + 1);
      }
    }
  }

  const pillars = registries.curriculum.pillars
    .map((p) => ({
      id: p.id,
      name: p.name,
      caseCount: pillarCaseCounts.get(p.id) ?? 0,
    }))
    .filter((p) => p.caseCount > 0);

  const settingLabel =
    registries.settings.settings[manifest.setting]?.name ?? manifest.setting;

  return {
    packId: manifest.packId,
    title: manifest.title,
    description:
      manifest.description ?? `${manifest.rank} reasoning mysteries at ${settingLabel}`,
    rank: manifest.rank,
    settingLabel,
    cases,
    playableCount: playableCases.length,
    totalCount: cases.length,
    completedCount,
    earnedCardsCount: distinctEarnedUnits.size,
    resumeCaseId,
    pillars,
  };
}

export function filterCatalogCases(
  cases: readonly CaseCatalogEntry[],
  pillarFilter: PillarId | "all"
): CaseCatalogEntry[] {
  if (pillarFilter === "all") return [...cases];
  return cases.filter((c) => c.topics.some((t) => t.pillarId === pillarFilter));
}
