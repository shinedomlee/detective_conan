/**
 * Centralized UI chrome string table (`NF-10`). Parameterized tokens use `{key}` syntax.
 */
export const UI_STRINGS = {
  "common.read": "Read",
  "common.return": "Return",
  "common.workedHint": "Worked hint",
  "common.demoLocked": "Demo locked",
  "common.checkClues": "Check clues",
  "common.matched": "Matched",
  "common.correctLabel": "Correct",
  "common.checkAnswer": "Check Answer",
  "common.placeHere": "Place here",
  "common.gotItMyTurn": "Got it — my turn",
  "venn.reviewKicker": "Placed regions (read-only):",
  "venn.tapRegionKicker": "Now tap a region below to place your selected card:",
  "venn.dragOrTapKicker": "Drag a card onto a region — or tap a card, then tap its region:",
  "venn.allPlaced": "All cards placed. Check regions below before clicking Check Answer.",
  "suppose.defaultPrompt": "Test each story — which one avoids a contradiction?",
  "suppose.pickMissing": "Pick which statement stays consistent with the clues.",
  "suppose.clash": "CLASH!",
  "suppose.testing": "Supposing true",
  "suppose.correctBadge": "Consistent (Correct)",
  "suppose.yourPick": "Your Pick",
  "suppose.stopTesting": "Stop testing",
  "suppose.supposeTrue": "Suppose True (check clashes)",
  "choose.demoTitle": "Watson's worked example (Choose + Evidence)",
  "choose.defaultPrompt": "Pick the best answer and backing clue.",
  "choose.validationBoth": "Pick an option AND attach one supporting clue first.",
  "choose.validationOption": "Pick the best option before checking.",
  "choose.reviewMatched": "Matched expected option & backing clue.",
  "choose.correctAnswer": "Correct Answer",
  "choose.yourPick": "Your Pick",
  "choose.attachClue": "Attach supporting clue:",
  "choose.noClues": "No supporting clues unlocked yet.",
  "choose.bestMatch": "Best match",
  "choose.backedBy": "backed by",
} as const;

export type UiStringKey = keyof typeof UI_STRINGS;

export function t(key: UiStringKey, vars?: Record<string, string | number>): string {
  let out: string = UI_STRINGS[key];
  if (!vars) return out;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}
