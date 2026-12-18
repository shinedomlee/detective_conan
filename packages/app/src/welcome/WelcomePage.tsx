import React, { useMemo, useState } from "react";
import type {
  EarnedCardRecord,
  PackCatalogEntry,
  PackManifest,
  PillarId,
  Profile,
  RuntimeRegistries,
  VMSnapshot,
} from "@dc/core";
import { IpadInstallBanner } from "../shell/IpadInstallBanner.js";
import { TopBar } from "../shell/TopBar.js";
import {
  buildCasebookCatalog,
  filterCatalogCases,
  type CaseCatalogEntry,
  type CaseLockStatus,
} from "./caseCatalog.js";

const PACK_TAB_ORDER = ["CB1", "CB2", "CB3", "SIDE-R1", "CHECK-R1"];

export interface WelcomePageProps {
  profile: Profile;
  profiles: readonly Profile[];
  manifest: PackManifest;
  catalogPacks?: readonly PackCatalogEntry[];
  registries: RuntimeRegistries;
  snapshotsByCaseId: Record<string, VMSnapshot>;
  lockMap?: ReadonlyMap<string, CaseLockStatus>;
  caseNumberOffset?: number;
  allowCheckReplay?: boolean;
  coPlayActive?: boolean;
  earnedCards: readonly EarnedCardRecord[];
  isSpeaking: boolean;
  storageWarning: string | null;
  sessionReminderDue?: boolean;
  onDismissSessionReminder?: () => void;
  onDismissStorageWarning: () => void;
  onUnlockSpeech: () => void;
  onToggleReadAloud: () => void;
  onToggleCoPlayActive?: () => void;
  onChangeTextSize: (size: "s" | "m" | "l") => void;
  onSwitchProfile: (profileId: string) => void;
  onSelectPack?: (packId: string) => void;
  onOpenParentDashboard: () => void;
  onOpenCase: (caseId: string) => void;
}

function renderStatusBadge(item: CaseCatalogEntry, kind?: PackManifest["kind"]): React.ReactNode {
  if (!item.playable) {
    return <span className="status-pill status-pill--locked">Coming Soon</span>;
  }
  if (item.locked) {
    return <span className="status-pill status-pill--locked">Locked</span>;
  }
  if (item.status === "completed") {
    if (kind === "check") {
      return <span className="status-pill status-pill--done">Completed</span>;
    }
    return (
      <span className="status-pill status-pill--done">
        Solved ({item.stars ?? 3}/3 stars)
      </span>
    );
  }
  if (item.status === "in_progress") {
    return (
      <span className="status-pill status-pill--active">
        {kind === "check"
          ? "In Progress"
          : `In Progress (${item.stars ?? 3}/3 stars · ${item.cluesFound} clues)`}
      </span>
    );
  }
  return <span className="status-pill status-pill--ready">Ready to Play</span>;
}

function getPlayButtonLabel(item: CaseCatalogEntry, kind?: PackManifest["kind"]): string {
  if (item.status === "in_progress") return kind === "check" ? "Continue Check" : "Continue Case";
  if (item.status === "completed") return "Review / Replay";
  return kind === "check" ? "Start Check" : "Play Case";
}

function formatCatalogNumber(item: CaseCatalogEntry, kind?: PackManifest["kind"]): string {
  if (kind === "check") return `Check ${item.order}`;
  if (kind === "side") return `Practice ${item.order}`;
  return `Case ${item.globalOrder}`;
}

function getHeroCtaLabel(item: CaseCatalogEntry, kind?: PackManifest["kind"]): string {
  const numLabel = formatCatalogNumber(item, kind);
  if (item.status === "in_progress") return `Continue ${numLabel}: ${item.title}`;
  if (item.status === "completed") return `Review / Replay ${numLabel}: ${item.title}`;
  return `Start ${numLabel}: ${item.title}`;
}

function renderSettingHeroArt(setting: string, kind?: PackManifest["kind"]): React.ReactNode {
  if (kind === "check" || kind === "side") {
    return (
      <svg viewBox="0 0 180 128" width="180" height="128">
        <rect x="4" y="4" width="172" height="120" rx="14" fill="#FEF3C7" stroke="#0F172A" strokeWidth="3" />
        <rect x="46" y="20" width="88" height="92" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <rect x="70" y="14" width="40" height="14" rx="5" fill="#F59E0B" stroke="#0F172A" strokeWidth="2" />
        <line x1="60" y1="44" x2="120" y2="44" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
        <polyline points="60,64 68,72 82,56" fill="none" stroke="#16A34A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="90" y1="64" x2="120" y2="64" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
        <polyline points="60,86 68,94 82,78" fill="none" stroke="#16A34A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="90" y1="86" x2="120" y2="86" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (setting === "school") {
    return (
      <svg viewBox="0 0 180 128" width="180" height="128">
        <rect x="4" y="4" width="172" height="120" rx="14" fill="#DCFCE7" stroke="#0F172A" strokeWidth="3" />
        <rect x="20" y="20" width="110" height="64" rx="6" fill="#065F46" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M36 46 Q56 32 76 48 T112 44" fill="none" stroke="#FEF3C7" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="34" y="90" width="90" height="14" rx="4" fill="#FDE68A" stroke="#0F172A" strokeWidth="2" />
        <circle cx="140" cy="74" r="18" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <line x1="152" y1="88" x2="164" y2="102" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
        <circle cx="140" cy="74" r="7" fill="#93C5FD" />
      </svg>
    );
  }
  if (setting === "kitchen") {
    return (
      <svg viewBox="0 0 180 128" width="180" height="128">
        <rect x="4" y="4" width="172" height="120" rx="14" fill="#FFEDD5" stroke="#0F172A" strokeWidth="3" />
        <path d="M12 96 L168 96" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M52 54 C40 54 38 34 56 30 C64 16 96 16 104 30 C122 34 120 54 108 54 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <rect x="56" y="54" width="48" height="16" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <circle cx="132" cy="72" r="20" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <line x1="132" y1="72" x2="132" y2="58" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="132" y1="72" x2="142" y2="76" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 128" width="180" height="128">
      <rect x="4" y="4" width="172" height="120" rx="14" fill="#DBEAFE" stroke="#0F172A" strokeWidth="3" />
      <path d="M10 92 L170 92" stroke="#0F172A" strokeWidth="2.5" />
      <rect x="24" y="44" width="38" height="48" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
      <rect x="30" y="52" width="26" height="12" rx="2" fill="#93C5FD" stroke="#0F172A" strokeWidth="2" />
      <path d="M68 62 L152 44 L144 58 L156 64 L106 72 L96 84 L86 72 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="122" cy="30" r="14" fill="#FEF3C7" stroke="#0F172A" strokeWidth="2.5" />
      <line x1="132" y1="40" x2="144" y2="52" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="122" cy="30" r="5" fill="#1D4ED8" />
    </svg>
  );
}

export const WelcomePage: React.FC<WelcomePageProps> = ({
  profile,
  profiles,
  manifest,
  catalogPacks,
  registries,
  snapshotsByCaseId,
  lockMap,
  caseNumberOffset = 0,
  allowCheckReplay = false,
  coPlayActive = false,
  earnedCards,
  isSpeaking,
  storageWarning,
  sessionReminderDue,
  onDismissSessionReminder,
  onDismissStorageWarning,
  onUnlockSpeech,
  onToggleReadAloud,
  onToggleCoPlayActive,
  onChangeTextSize,
  onSwitchProfile,
  onSelectPack,
  onOpenParentDashboard,
  onOpenCase,
}) => {
  const [pillarFilter, setPillarFilter] = useState<PillarId | "all">("all");

  const catalog = useMemo(() => {
    const map = new Map(Object.entries(snapshotsByCaseId));
    return buildCasebookCatalog({
      manifest,
      registries,
      snapshots: map,
      earnedCards,
      caseNumberOffset,
      allowCheckReplay,
      ...(lockMap ? { lockMap } : {}),
    });
  }, [allowCheckReplay, caseNumberOffset, earnedCards, lockMap, manifest, registries, snapshotsByCaseId]);

  const orderedCatalogPacks = useMemo(() => {
    if (!catalogPacks) return undefined;
    return [...catalogPacks].sort((a, b) => {
      const ia = PACK_TAB_ORDER.indexOf(a.packId);
      const ib = PACK_TAB_ORDER.indexOf(b.packId);
      const ra = ia === -1 ? 99 : ia;
      const rb = ib === -1 ? 99 : ib;
      return ra - rb || a.packId.localeCompare(b.packId);
    });
  }, [catalogPacks]);

  const showPreCheckCta =
    Boolean(lockMap?.get("CB1-01")?.locked) &&
    Boolean(catalogPacks?.some((p) => p.kind === "check"));

  const filteredCases = useMemo(
    () => filterCatalogCases(catalog.cases, pillarFilter),
    [catalog.cases, pillarFilter]
  );

  const resumeCase = catalog.resumeCaseId
    ? catalog.cases.find((c) => c.id === catalog.resumeCaseId) ?? null
    : null;

  return (
    <div
      className="app-shell"
      onPointerDownCapture={onUnlockSpeech}
      onKeyDownCapture={onUnlockSpeech}
    >
      <TopBar
        kicker={`Rank ${catalog.rank} | ${catalog.settingLabel}`}
        title="Detective Conan Casebook"
        showCaseProgress={false}
        readAloud={profile.settings.readAloud}
        isSpeaking={isSpeaking}
        textSize={profile.settings.textSize}
        onToggleReadAloud={onToggleReadAloud}
        onChangeTextSize={onChangeTextSize}
      />

      <main className={`stage-main stage-main--${profile.settings.textSize} welcome-main`}>
        <IpadInstallBanner />

        {sessionReminderDue && onDismissSessionReminder && (
          <div
            role="status"
            data-testid="break-reminder-banner"
            className="comic-panel-sm"
            style={{
              padding: "0.75rem 1rem",
              background: "var(--comic-amber-soft)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: "0.88rem" }}>
              Great detective work! Ready for a short eye break before the next case?
            </span>
            <button type="button" className="control-btn" onClick={onDismissSessionReminder}>
              Keep Playing
            </button>
          </div>
        )}

        {storageWarning && (
          <div
            role="status"
            className="comic-panel-sm"
            style={{
              padding: "0.75rem 1rem",
              background: "var(--comic-crimson-soft)",
              borderColor: "var(--comic-crimson)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
            }}
          >
            <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>{storageWarning}</span>
            <button type="button" className="control-btn" onClick={onDismissStorageWarning}>
              Dismiss
            </button>
          </div>
        )}

        {showPreCheckCta && (
          <div
            role="region"
            aria-label="Before Check step"
            data-testid="before-check-cta-banner"
            className="comic-panel-sm"
            style={{
              padding: "0.85rem 1rem",
              background: "var(--comic-sky)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
            }}
          >
            <div>
              <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "var(--comic-cobalt)" }}>
                Step 1: Complete Before Check (CHECK-R1-PRE)
              </div>
              <div style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                Take the short 14-question baseline first to unlock Casebook 1 &amp; Side Practice.
              </div>
            </div>
            <button
              type="button"
              data-testid="start-before-check-btn"
              className="comic-btn comic-btn--primary"
              onClick={() => onOpenCase("CHECK-R1-PRE")}
            >
              Start Before Check
            </button>
          </div>
        )}

        <section className="comic-panel welcome-hero" data-testid="welcome-hero">
          <div className="welcome-hero__copy">
            {orderedCatalogPacks && orderedCatalogPacks.length > 1 && (
              <div className="pack-switcher" data-testid="pack-switcher" role="group" aria-label="Casebooks">
                {orderedCatalogPacks.map((pack) => (
                  <button
                    key={pack.packId}
                    type="button"
                    data-testid={`pack-tab-${pack.packId}`}
                    aria-pressed={pack.packId === manifest.packId}
                    className="control-btn"
                    onClick={() => {
                      setPillarFilter("all");
                      onSelectPack?.(pack.packId);
                    }}
                  >
                    {pack.packId} · {pack.title}
                  </button>
                ))}
              </div>
            )}
            <div className="welcome-hero__eyebrow">
              Welcome, Detective {profile.name} · {catalog.packId}
            </div>
            <h2 className="welcome-hero__title">{catalog.title}</h2>
            <p className="welcome-hero__desc">{catalog.description}</p>

            <div className="welcome-stats">
              <span className="welcome-stat-chip">
                {catalog.playableCount} / {catalog.totalCount} cases ready
              </span>
              <span className="welcome-stat-chip">
                {catalog.completedCount} solved
              </span>
              <span className="welcome-stat-chip">
                {catalog.earnedCardsCount} {catalog.earnedCardsCount === 1 ? "Casebook card" : "Casebook cards"}
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
              {resumeCase && (
                <button
                  type="button"
                  className="comic-btn comic-btn--primary"
                  data-testid="welcome-hero-cta"
                  onClick={() => onOpenCase(resumeCase.id)}
                >
                  {getHeroCtaLabel(resumeCase, manifest.kind)}
                </button>
              )}

              {profiles.length > 1 && (
                <select
                  aria-label="Switch detective profile"
                  data-testid="profile-select"
                  value={profile.id}
                  onChange={(e) => onSwitchProfile(e.target.value)}
                  style={{
                    minHeight: "44px",
                    padding: "0.45rem 0.7rem",
                    borderRadius: "10px",
                    border: "2px solid var(--comic-ink)",
                    background: "var(--comic-paper)",
                    font: "inherit",
                    fontSize: "max(16px, 1em)",
                    fontWeight: 800,
                  }}
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      Detective: {p.name}
                    </option>
                  ))}
                </select>
              )}

              {profile.settings.watsonCoPlay !== false && onToggleCoPlayActive && (
                <button
                  type="button"
                  className="control-btn"
                  data-testid="coplay-session-toggle"
                  aria-pressed={coPlayActive}
                  style={{
                    background: coPlayActive ? "var(--comic-amber-soft)" : undefined,
                    borderColor: coPlayActive ? "var(--comic-ink)" : undefined,
                  }}
                  onClick={onToggleCoPlayActive}
                >
                  {coPlayActive ? "Grown-Up Co-Play On" : "Solo Kid Mode"}
                </button>
              )}

              <button
                type="button"
                className="comic-btn comic-btn--ghost"
                data-testid="open-parent-btn"
                onClick={onOpenParentDashboard}
              >
                Parent View
              </button>
            </div>
          </div>

          <div className="welcome-hero__art" aria-hidden="true">
            {renderSettingHeroArt(manifest.setting, manifest.kind)}
          </div>
        </section>

        <section className="filter-section" aria-label="Filter cases by logic topic pillar">
          <div className="filter-bar" role="group" aria-label="Reasoning pillars">
            <button
              type="button"
              className="control-btn"
              data-testid="filter-pillar-all"
              aria-pressed={pillarFilter === "all"}
              onClick={() => setPillarFilter("all")}
            >
              All Topics ({catalog.totalCount})
            </button>
            {catalog.pillars.map((pillar) => (
              <button
                key={pillar.id}
                type="button"
                className="control-btn"
                data-testid={`filter-pillar-${pillar.id}`}
                aria-pressed={pillarFilter === pillar.id}
                onClick={() => setPillarFilter(pillar.id)}
              >
                {pillar.name} ({pillar.caseCount})
              </button>
            ))}
          </div>
        </section>

        <section className="case-grid" aria-label="Casebook cases">
          {filteredCases.map((item) => (
            <article
              key={item.id}
              className={`comic-panel case-card${!item.playable || item.locked ? " case-card--locked" : ""}`}
              data-testid={`case-card-${item.id}`}
            >
              <header className="case-card__header">
                <div className="case-card__meta">
                  <span className="case-card__num">
                    {formatCatalogNumber(item, manifest.kind)} · ~{item.minutes} min
                  </span>
                  {renderStatusBadge(item, manifest.kind)}
                </div>
                <h3 className="case-card__title">{item.title}</h3>
              </header>

              <div className="case-card__body">
                <p className="case-card__summary">{item.summary}</p>

                {item.topics.length > 0 && (
                  <>
                    <div className="topic-section">
                      <div className="topic-section__label">Logic &amp; Reasoning Topics</div>
                      <ul className="topic-list">
                        {item.topics.map((topic) => (
                          <li key={topic.unitId} className="topic-row">
                            <span className={`topic-chip topic-chip--${topic.pillarId}`}>
                              {topic.unitId} · {topic.kidName}
                            </span>
                            <span className="topic-formal">{topic.formalName}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <details className="case-teach-details" data-testid={`case-teach-${item.id}`}>
                      <summary className="case-teach-summary">
                        <span>
                          What this teaches ({item.topics.length}{" "}
                          {item.topics.length === 1 ? "topic" : "topics"})
                        </span>
                      </summary>
                      <div className="case-teach-content">
                        {item.topics.map((topic) => (
                          <div key={topic.unitId} className="teach-unit-block">
                            <div className="teach-unit-head">
                              {topic.pillarName} · {topic.unitId} — {topic.formalName}
                            </div>
                            <p className="teach-unit-rule">
                              <strong>Detective rule:</strong> {topic.rule}
                            </p>
                            <p className="teach-unit-example">
                              <strong>Example:</strong> {topic.example}
                            </p>
                            {topic.objectives.length > 0 && (
                              <ul className="teach-unit-objectives">
                                {topic.objectives.map((objText, idx) => (
                                  <li key={idx}>{objText}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
                  </>
                )}
              </div>

              <footer className="case-card__footer">
                {item.playable && !item.locked ? (
                  item.replayBlocked ? (
                    <div className="locked-pill" data-testid={`completed-check-${item.id}`}>
                      <span>Check Completed</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="comic-btn comic-btn--primary"
                      style={{ width: "100%" }}
                      data-testid={`play-case-${item.id}`}
                      onClick={() => onOpenCase(item.id)}
                    >
                      {getPlayButtonLabel(item, manifest.kind)}
                    </button>
                  )
                ) : (
                  <div className="locked-pill" data-testid={`locked-case-${item.id}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <span>{item.lockReason ?? `Coming Soon in ${catalog.packId}`}</span>
                  </div>
                )}
              </footer>
            </article>
          ))}
        </section>

      </main>
    </div>
  );
};
