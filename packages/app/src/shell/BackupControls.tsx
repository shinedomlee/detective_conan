import React, { useRef, useState } from "react";

export interface BackupControlsProps {
  exportLabel?: string;
  importLabel?: string;
  importAriaLabel: string;
  variant?: "control" | "comic";
  onExportBackup: () => void;
  onImportBackup?: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  trailingActions?: React.ReactNode;
}

/**
 * Shared JSON backup export/import actions with guarded file reading and status feedback.
 */
export const BackupControls: React.FC<BackupControlsProps> = ({
  exportLabel = "Export Save JSON",
  importLabel = "Import Save JSON",
  importAriaLabel,
  variant = "control",
  onExportBackup,
  onImportBackup,
  trailingActions,
}) => {
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const btnClass = variant === "comic" ? "comic-btn comic-btn--ghost" : "control-btn";

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !onImportBackup) return;
    try {
      const text = await file.text();
      const result = await onImportBackup(text);
      setImportStatus(
        result.ok
          ? "Save file restored cleanly!"
          : `Import failed: ${result.error ?? "Invalid file"}`
      );
    } catch (err) {
      setImportStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
        <button type="button" className={btnClass} onClick={onExportBackup}>
          {exportLabel}
        </button>
        {onImportBackup && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="visually-hidden"
              aria-label={importAriaLabel}
              onChange={(e) => {
                void handleFileChange(e);
              }}
            />
            <button
              type="button"
              className={btnClass}
              onClick={() => fileInputRef.current?.click()}
            >
              {importLabel}
            </button>
          </>
        )}
        {trailingActions}
      </div>

      {importStatus && (
        <div
          role="status"
          style={{
            fontSize: "0.82em",
            fontWeight: 700,
            color: importStatus.startsWith("Import failed")
              ? "var(--comic-crimson)"
              : "var(--comic-emerald-text)",
          }}
        >
          {importStatus}
        </div>
      )}
    </div>
  );
};
