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

export interface CaseCatalogEntry {
  id: string;
  order: number;
  title: string;
  summary: string;
  minutes: number;
  playable: boolean;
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
}: BuildCasebookCatalogInput): CasebookCatalogView {
  const playableItems: CaseCatalogEntry[] = manifest.cases.map((c) => {
    const snap = snapshots.get(c.id);
    const status: CaseProgressStatus = !snap
      ? "new"
      : snap.completed
        ? "completed"
        : "in_progress";

    return {
      id: c.id,
      order: c.order,
      title: c.title ?? c.id,
      summary: c.summary ?? "Open this case file to investigate the clues and solve the mystery.",
      minutes: c.minutes ?? 12,
      playable: true,
      status,
      stars: snap ? snap.reputationStars : null,
      cluesFound: snap ? snap.tools.clues.length : 0,
      topics: resolveUnitTopics(c.units ?? [], c.assesses ?? [], registries, manifest.rank),
    };
  });

  const upcomingItems: CaseCatalogEntry[] = (manifest.upcoming ?? []).map((u) => ({
    id: u.id,
    order: u.order,
    title: u.title,
    summary: u.summary,
    minutes: u.minutes ?? 12,
    playable: false,
    status: "coming_soon",
    stars: null,
    cluesFound: 0,
    topics: resolveUnitTopics(u.units, [], registries, manifest.rank),
  }));

  const cases = [...playableItems, ...upcomingItems].sort((a, b) => a.order - b.order);

  const playableCases = cases.filter((c) => c.playable);
  const inProgress = playableCases.find((c) => c.status === "in_progress");
  const unstarted = playableCases.find((c) => c.status === "new");
  const resumeCaseId = inProgress?.id ?? unstarted?.id ?? playableCases[0]?.id ?? null;

  const completedCount = playableCases.filter((c) => c.status === "completed").length;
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
