import React from "react";
import type { StageSlot } from "@dc/core";

export interface StageActorEntry {
  id: string;
  name: string;
  slot: StageSlot;
  pose: string;
}

interface PositionedActor extends StageActorEntry {
  xPercent: number;
}

const SLOT_ORDER: Record<StageSlot, number> = {
  left: 0,
  centre: 1,
  center: 1,
  right: 2,
};

export function layoutStageActors(actors: readonly StageActorEntry[]): PositionedActor[] {
  if (actors.length === 0) return [];
  const ordered = [...actors].sort(
    (a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot] || a.id.localeCompare(b.id)
  );
  const count = ordered.length;
  return ordered.map((actor, index) => {
    const xPercent = count === 1 ? 50 : 14 + (index * 72) / (count - 1);
    return { ...actor, xPercent };
  });
}

function ActorSvgBust({ actor, isActive }: { actor: PositionedActor; isActive: boolean }) {
  const x = (actor.xPercent / 100) * 960;
  const label = actor.name;
  const plateStroke = isActive ? "#F59E0B" : "#0F172A";
  const plateWidth = isActive ? 3.2 : 2;

  if (actor.id === "bumble") {
    return (
      <g transform={`translate(${x - 58}, 92)`}>
        <path d="M 18 178 C 18 128 98 128 98 178 Z" fill="#1E3A8A" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 48 135 L 58 165 L 68 135" fill="#F59E0B" stroke="#0F172A" strokeWidth="2" />
        <circle cx="58" cy="86" r="32" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 24 80 C 24 44 92 44 92 80 Z" fill="#78350F" stroke="#0F172A" strokeWidth="2.5" />
        <g transform="rotate(-8 58 64)">
          <rect x="30" y="54" width="24" height="16" rx="6" fill="#93C5FD" stroke="#0F172A" strokeWidth="2.2" />
          <rect x="62" y="54" width="24" height="16" rx="6" fill="#93C5FD" stroke="#0F172A" strokeWidth="2.2" />
        </g>
        <circle cx="48" cy="88" r="3.2" fill="#0F172A" />
        <circle cx="68" cy="88" r="3.2" fill="#0F172A" />
        <path d="M 48 102 Q 58 109 68 101" fill="none" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="4" y="150" width="108" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="58" y="166" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "hasty") {
    return (
      <g transform={`translate(${x - 60}, 86)`}>
        <path d="M 16 184 C 16 132 104 132 104 184 Z" fill="#9F1239" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 24 72 C 26 40 94 40 96 72 Z" fill="#D97706" stroke="#0F172A" strokeWidth="2.5" />
        <ellipse cx="60" cy="72" rx="42" ry="8" fill="#B45309" stroke="#0F172A" strokeWidth="2.5" />
        <circle cx="60" cy="92" r="31" fill="#FED7AA" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 39 81 L 54 86 M 81 81 L 66 86" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
        <circle cx="48" cy="91" r="3" fill="#0F172A" />
        <circle cx="72" cy="91" r="3" fill="#0F172A" />
        <path d="M 42 104 Q 60 97 78 104" fill="none" stroke="#451A03" strokeWidth="4" strokeLinecap="round" />
        <rect x="6" y="156" width="108" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="60" y="172" textAnchor="middle" fill="#9F1239" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "watson") {
    return (
      <g transform={`translate(${x - 59}, 90)`}>
        <path d="M 16 180 C 16 128 102 128 102 180 Z" fill="#1D4ED8" stroke="#0F172A" strokeWidth="2.5" />
        <circle cx="59" cy="88" r="31" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 28 80 C 32 48 86 48 90 80 Q 60 66 28 80 Z" fill="#334155" stroke="#0F172A" strokeWidth="2.2" />
        <circle cx="47" cy="89" r="10" fill="#FFFFFF" fillOpacity="0.6" stroke="#0F172A" strokeWidth="2.3" />
        <circle cx="71" cy="89" r="10" fill="#FFFFFF" fillOpacity="0.6" stroke="#0F172A" strokeWidth="2.3" />
        <line x1="57" y1="89" x2="61" y2="89" stroke="#0F172A" strokeWidth="2.3" />
        <circle cx="47" cy="89" r="2.8" fill="#0F172A" />
        <circle cx="71" cy="89" r="2.8" fill="#0F172A" />
        <path d="M 48 104 Q 59 111 70 104" fill="none" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="8" y="152" width="102" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="59" y="168" textAnchor="middle" fill="#1D4ED8" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "nina") {
    return (
      <g transform={`translate(${x - 58}, 92)`}>
        <path d="M 20 176 C 20 128 96 128 96 176 Z" fill="#0D9488" stroke="#0F172A" strokeWidth="2.5" />
        <rect x="44" y="138" width="28" height="10" rx="3" fill="#FEF3C7" stroke="#0F172A" strokeWidth="2" />
        <circle cx="58" cy="86" r="30" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 26 84 C 24 44 92 44 90 84 Q 58 64 26 84 Z" fill="#451A03" stroke="#0F172A" strokeWidth="2.2" />
        <circle cx="90" cy="68" r="10" fill="#451A03" stroke="#0F172A" strokeWidth="2" />
        <circle cx="48" cy="88" r="3" fill="#0F172A" />
        <circle cx="68" cy="88" r="3" fill="#0F172A" />
        <path
          d={actor.pose === "surprised" ? "M 53 102 Q 58 109 63 102" : "M 48 100 Q 58 108 68 100"}
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <rect x="6" y="148" width="104" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="58" y="164" textAnchor="middle" fill="#0F766E" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "tomas") {
    return (
      <g transform={`translate(${x - 59}, 90)`}>
        <path d="M 16 180 C 16 128 102 128 102 180 Z" fill="#EA580C" stroke="#0F172A" strokeWidth="2.5" />
        <line x1="36" y1="142" x2="36" y2="178" stroke="#FEF08A" strokeWidth="5" />
        <line x1="82" y1="142" x2="82" y2="178" stroke="#FEF08A" strokeWidth="5" />
        <circle cx="59" cy="88" r="31" fill="#FED7AA" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 24 76 C 28 46 90 46 94 76 Z" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
        <line x1="22" y1="76" x2="96" y2="76" stroke="#0F172A" strokeWidth="2.5" />
        <circle cx="48" cy="90" r="3" fill="#0F172A" />
        <circle cx="70" cy="90" r="3" fill="#0F172A" />
        <path d="M 48 104 Q 59 108 70 103" fill="none" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
        <rect x="6" y="152" width="106" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="59" y="168" textAnchor="middle" fill="#C2410C" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "leo") {
    return (
      <g transform={`translate(${x - 58}, 94)`}>
        <path d="M 20 176 C 20 128 96 128 96 176 Z" fill="#4338CA" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 52 132 L 58 148 L 64 132 Z" fill="#E11D48" stroke="#0F172A" strokeWidth="1.8" />
        <circle cx="58" cy="86" r="29" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 29 78 C 33 46 83 46 87 78 Q 58 62 29 78 Z" fill="#334155" stroke="#0F172A" strokeWidth="2.2" />
        <circle cx="48" cy="88" r="3" fill="#0F172A" />
        <circle cx="68" cy="88" r="3" fill="#0F172A" />
        <path
          d={actor.pose === "confused" ? "M 48 102 Q 58 97 68 102" : "M 48 100 Q 58 109 68 100"}
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <rect x="8" y="146" width="100" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="58" y="162" textAnchor="middle" fill="#3730A3" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "prof_lim") {
    return (
      <g transform={`translate(${x - 58}, 92)`}>
        <path d="M 18 178 C 18 128 98 128 98 178 Z" fill="#0F766E" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 46 134 L 58 170 L 70 134 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
        <circle cx="58" cy="86" r="30" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 28 80 C 30 48 86 48 88 80 Q 58 64 28 80 Z" fill="#94A3B8" stroke="#0F172A" strokeWidth="2.2" />
        <rect x="36" y="79" width="18" height="12" rx="3" fill="#FFFFFF" fillOpacity="0.6" stroke="#0F172A" strokeWidth="2" />
        <rect x="62" y="79" width="18" height="12" rx="3" fill="#FFFFFF" fillOpacity="0.6" stroke="#0F172A" strokeWidth="2" />
        <line x1="54" y1="85" x2="62" y2="85" stroke="#0F172A" strokeWidth="2" />
        <circle cx="45" cy="85" r="2.6" fill="#0F172A" />
        <circle cx="71" cy="85" r="2.6" fill="#0F172A" />
        <path d="M 49 100 Q 58 106 67 100" fill="none" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="4" y="150" width="108" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="58" y="166" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  if (actor.id === "chef_hana") {
    return (
      <g transform={`translate(${x - 58}, 86)`}>
        <path d="M 18 184 C 18 134 98 134 98 184 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <path d="M 42 138 L 74 138 L 70 184 L 46 184 Z" fill="#FB923C" stroke="#0F172A" strokeWidth="2" />
        <path d="M 28 70 C 20 42 96 42 88 70 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
        <rect x="30" y="68" width="56" height="14" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
        <circle cx="58" cy="96" r="29" fill="#FED7AA" stroke="#0F172A" strokeWidth="2.5" />
        <circle cx="48" cy="95" r="2.8" fill="#0F172A" />
        <circle cx="68" cy="95" r="2.8" fill="#0F172A" />
        <path d="M 48 107 Q 58 114 68 107" fill="none" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="4" y="156" width="108" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
        <text x="58" y="172" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">
          {label}
        </text>
      </g>
    );
  }

  const coatColor =
    actor.id === "ali"
      ? "#059669"
      : actor.id === "mei"
        ? "#1D4ED8"
        : actor.id === "raj"
          ? "#0284C7"
          : actor.id === "sam"
            ? "#CA8A04"
            : "#475569";
  const capColor =
    actor.id === "ali" ? "#BE123C" : actor.id === "raj" ? "#1E40AF" : actor.id === "sam" ? "#1D4ED8" : null;

  return (
    <g transform={`translate(${x - 58}, 98)`}>
      <path d="M 22 172 C 22 126 94 126 94 172 Z" fill={coatColor} stroke="#0F172A" strokeWidth="2.5" />
      <circle cx="58" cy="84" r="29" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
      {capColor ? (
        <>
          <path d="M 28 76 C 30 46 86 46 88 76 Z" fill={capColor} stroke="#0F172A" strokeWidth="2.5" />
          <path d="M 28 76 L 100 76 Q 100 84 84 82 L 28 80 Z" fill="#9F1239" stroke="#0F172A" strokeWidth="2" />
        </>
      ) : (
        <path d="M 28 82 C 30 44 86 44 88 82 Q 58 64 28 82 Z" fill="#1E293B" stroke="#0F172A" strokeWidth="2.2" />
      )}
      <circle cx="48" cy="88" r="3" fill="#0F172A" />
      <circle cx="68" cy="88" r="3" fill="#0F172A" />
      <path
        d={actor.pose === "happy" ? "M 47 99 Q 58 110 69 99" : "M 49 101 Q 58 97 67 101"}
        fill="none"
        stroke="#0F172A"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="8" y="144" width="100" height="24" rx="6" fill="#FFFFFF" stroke={plateStroke} strokeWidth={plateWidth} />
      <text x="58" y="160" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">
        {label}
      </text>
    </g>
  );
}

export interface StagePanelProps {
  sceneId: string | null;
  actors: readonly StageActorEntry[];
  activeSpeakerId?: string | undefined;
}

export const StagePanel: React.FC<StagePanelProps> = ({ sceneId, actors, activeSpeakerId }) => {
  const positioned = layoutStageActors(actors);
  const isGate7 = sceneId === "gate7-morning";
  const isBaggage = sceneId === "baggage-claim";
  const isLounge = sceneId === "crew-lounge";
  const isCockpit = sceneId === "cockpit";
  const isClassroom = sceneId === "classroom";
  const isScienceFair = sceneId === "science-fair";
  const isCanteen = sceneId === "canteen";
  const isHomeKitchen = sceneId === "home-kitchen";
  const isDiningTable = sceneId === "dining-table";
  const skyBg = isGate7
    ? "#DBEAFE"
    : isBaggage
      ? "#FEF3C7"
      : isLounge
        ? "#ECFDF5"
        : isCockpit
          ? "#E0E7FF"
          : isClassroom
            ? "#FEF9C3"
            : isScienceFair
              ? "#E0F2FE"
              : isCanteen
                ? "#FFEDD5"
                : isHomeKitchen
                  ? "#ECFDF5"
                  : isDiningTable
                    ? "#FCE7F3"
                    : "#E2E8F0";

  return (
    <div className="comic-panel" style={{ overflow: "hidden", background: skyBg }} data-testid="stage-panel">
      <svg
        viewBox="0 0 960 270"
        style={{ width: "100%", height: "auto", display: "block" }}
        role="img"
        aria-label={
          isGate7
            ? "Gate 7 airport terminal stage with characters"
            : `Scene stage: ${sceneId ?? "story stage"}`
        }
      >
        <rect width="960" height="270" fill={skyBg} />
        <rect y="185" width="960" height="85" fill="#E2E8F0" />
        <line x1="0" y1="185" x2="960" y2="185" stroke="#0F172A" strokeWidth="3" />

        {isGate7 ? (
          <>
            <g stroke="#0F172A" strokeWidth="2.5">
              <rect x="30" y="18" width="210" height="145" rx="4" fill="#BFDBFE" />
              <rect x="255" y="18" width="210" height="145" rx="4" fill="#BFDBFE" />
              <rect x="480" y="18" width="210" height="145" rx="4" fill="#BFDBFE" />
              <rect x="705" y="18" width="225" height="145" rx="4" fill="#BFDBFE" />
            </g>
            <g transform="translate(520, 72)">
              <path
                d="M 40 55 L 250 55 Q 285 55 300 45 L 330 20 L 355 20 L 335 55 L 365 55 Q 385 55 395 66 Q 380 76 355 76 L 55 76 Q 20 76 15 65 Q 20 55 40 55 Z"
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth="2.5"
              />
              <path
                d="M 325 22 L 348 22 L 332 52 L 306 52 Z"
                fill="#1D4ED8"
                stroke="#0F172A"
                strokeWidth="2"
              />
            </g>
            <g transform="translate(370, 20)">
              <rect width="220" height="46" rx="6" fill="#0F172A" />
              <rect x="4" y="4" width="212" height="38" rx="4" fill="#1E293B" stroke="#F59E0B" strokeWidth="2" />
              <text x="110" y="29" textAnchor="middle" fill="#FBBF24" fontSize="16" fontWeight="800">
                GATE 07 | TOKYO
              </text>
            </g>
            <rect x="646" y="168" width="144" height="34" rx="6" fill="#3B82F6" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="668" y="156" width="100" height="16" rx="4" fill="#60A5FA" stroke="#0F172A" strokeWidth="2" />
            <text x="718" y="190" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">
              SEAT 12
            </text>
            <rect
              x="684"
              y="210"
              width="46"
              height="22"
              rx="3"
              transform="rotate(-10 684 210)"
              fill="#FEF3C7"
              stroke="#0F172A"
              strokeWidth="2"
            />
            <text
              x="707"
              y="226"
              textAnchor="middle"
              fill="#0F172A"
              fontSize="12"
              fontWeight="800"
              transform="rotate(-10 707 226)"
            >
              PASS
            </text>
          </>
        ) : isBaggage ? (
          <>
            <g stroke="#0F172A" strokeWidth="2.5">
              <rect x="80" y="128" width="800" height="42" rx="20" fill="#475569" />
              <rect x="330" y="20" width="300" height="46" rx="6" fill="#0F172A" />
              <text x="480" y="49" textAnchor="middle" fill="#FBBF24" fontSize="16" fontWeight="800">
                BAGGAGE CAROUSEL 3
              </text>
              <rect x="190" y="96" width="76" height="46" rx="6" fill="#1D4ED8" />
              <rect x="260" y="114" width="16" height="12" rx="2" fill="#F43F5E" />
              <rect x="640" y="98" width="72" height="44" rx="6" fill="#059669" />
            </g>
          </>
        ) : isLounge ? (
          <>
            <g stroke="#0F172A" strokeWidth="2.5">
              <rect x="60" y="24" width="840" height="130" rx="8" fill="#D1FAE5" />
              <rect x="330" y="18" width="300" height="42" rx="6" fill="#065F46" />
              <text x="480" y="45" textAnchor="middle" fill="#FEF3C7" fontSize="15" fontWeight="800">
                CREW &amp; BADGE LOUNGE
              </text>
              <rect x="140" y="132" width="180" height="52" rx="8" fill="#A7F3D0" />
              <rect x="640" y="132" width="180" height="52" rx="8" fill="#A7F3D0" />
            </g>
          </>
        ) : isCockpit ? (
          <>
            <g stroke="#0F172A" strokeWidth="2.5">
              <path d="M 80 185 L 180 28 L 780 28 L 880 185 Z" fill="#BFDBFE" />
              <line x1="480" y1="28" x2="480" y2="185" stroke="#0F172A" strokeWidth="4" />
              <rect x="240" y="138" width="480" height="48" rx="6" fill="#1E293B" />
              <circle cx="310" cy="162" r="10" fill="#22C55E" />
              <circle cx="350" cy="162" r="10" fill="#F59E0B" />
              <rect x="420" y="150" width="120" height="24" rx="4" fill="#38BDF8" />
            </g>
          </>
        ) : isClassroom ? (
          <g stroke="#0F172A" strokeWidth="2.5">
            <rect x="210" y="22" width="540" height="122" rx="8" fill="#14532D" />
            <rect x="224" y="34" width="512" height="98" rx="4" fill="#166534" stroke="#A7F3D0" strokeWidth="2" />
            <text x="480" y="76" textAnchor="middle" fill="#ECFDF5" fontSize="18" fontWeight="800">
              ROOM 3B · MORNING LOG
            </text>
            <rect x="120" y="148" width="160" height="36" rx="6" fill="#D97706" />
            <rect x="680" y="148" width="160" height="36" rx="6" fill="#D97706" />
          </g>
        ) : isScienceFair ? (
          <g stroke="#0F172A" strokeWidth="2.5">
            <rect x="280" y="18" width="400" height="44" rx="6" fill="#1D4ED8" />
            <text x="480" y="46" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="800">
              SCHOOL SCIENCE FAIR
            </text>
            <rect x="110" y="110" width="210" height="75" rx="6" fill="#FFFFFF" />
            <rect x="640" y="110" width="210" height="75" rx="6" fill="#FFFFFF" />
            <polygon points="215,62 185,110 245,110" fill="#F97316" />
            <circle cx="745" cy="90" r="22" fill="#22C55E" />
          </g>
        ) : isCanteen ? (
          <g stroke="#0F172A" strokeWidth="2.5">
            <rect x="310" y="18" width="340" height="42" rx="6" fill="#9A3412" />
            <text x="480" y="45" textAnchor="middle" fill="#FEF3C7" fontSize="16" fontWeight="800">
              SCHOOL CANTEEN
            </text>
            <rect x="90" y="128" width="780" height="56" rx="8" fill="#FDBA74" />
            <rect x="180" y="106" width="84" height="22" rx="4" fill="#E2E8F0" />
            <rect x="690" y="106" width="84" height="22" rx="4" fill="#E2E8F0" />
          </g>
        ) : isHomeKitchen ? (
          <g stroke="#0F172A" strokeWidth="2.5">
            <rect x="70" y="24" width="230" height="92" rx="6" fill="#D1FAE5" />
            <rect x="660" y="24" width="230" height="92" rx="6" fill="#D1FAE5" />
            <rect x="330" y="20" width="300" height="42" rx="6" fill="#065F46" />
            <text x="480" y="47" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800">
              HOME TEST KITCHEN
            </text>
            <rect x="80" y="130" width="800" height="55" rx="6" fill="#FDE68A" />
          </g>
        ) : isDiningTable ? (
          <g stroke="#0F172A" strokeWidth="2.5">
            <rect x="310" y="18" width="340" height="42" rx="6" fill="#831843" />
            <text x="480" y="45" textAnchor="middle" fill="#FDF2F8" fontSize="15" fontWeight="800">
              DINING &amp; TASTING TABLE
            </text>
            <rect x="130" y="136" width="700" height="48" rx="12" fill="#B45309" />
            <ellipse cx="290" cy="134" rx="44" ry="12" fill="#FFFFFF" />
            <ellipse cx="670" cy="134" rx="44" ry="12" fill="#FFFFFF" />
          </g>
        ) : (
          /* Labelled vector placeholder for scenes without bespoke art yet (EN-12) */
          <g transform="translate(310, 28)">
            <rect width="340" height="58" rx="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
            <text x="170" y="36" textAnchor="middle" fill="#0F172A" fontSize="16" fontWeight="800">
              Scene: {sceneId ?? "Default Stage"}
            </text>
          </g>
        )}

        {positioned.map((actor) => (
          <ActorSvgBust key={actor.id} actor={actor} isActive={actor.id === activeSpeakerId} />
        ))}
      </svg>
    </div>
  );
};
