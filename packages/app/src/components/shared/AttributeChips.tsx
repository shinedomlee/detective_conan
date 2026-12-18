import React from "react";

export function formatClueSourceLabel(source: string): string {
  switch (source) {
    case "saw":
      return "Saw it";
    case "heard":
      return "Heard it";
    case "document":
      return "Document";
    default:
      return "Note";
  }
}

function formatAttrWord(raw: string): string {
  return raw
    .split("_")
    .map((part) => (part.length > 0 ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(" ");
}

/** Shared kid-readable attribute chips replacing raw key=value strings. */
export const AttributeChips: React.FC<{
  attrs: ReadonlyArray<readonly [string, unknown]>;
}> = ({ attrs }) => {
  if (attrs.length === 0) return null;
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: "0.3rem", alignItems: "center" }}>
      {attrs.map(([k, v]) => (
        <span
          key={k}
          className="pill-badge"
          style={{ background: "#FFFFFF", color: "var(--comic-ink)", fontSize: "0.72rem", padding: "0.1rem 0.45rem" }}
        >
          {formatAttrWord(k)}: {formatAttrWord(String(v))}
        </span>
      ))}
    </span>
  );
};
