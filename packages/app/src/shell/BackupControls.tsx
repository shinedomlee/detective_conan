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

interface PendingImportPreview {
  jsonText: string;
  profilesCount: number;
  snapshotsCount: number;
  eventsCount: number;
}

/**
 * Shared JSON backup export/import actions with confirmation preview and PIN preservation notice.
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
  const [pendingImport, setPendingImport] = useState<PendingImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const btnClass = variant === "comic" ? "comic-btn comic-btn--ghost" : "control-btn";

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !onImportBackup) return;
    setImportStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setImportStatus("Import failed: Invalid backup JSON structure.");
        return;
      }
      setPendingImport({
        jsonText: text,
        profilesCount: Array.isArray(parsed["profiles"]) ? parsed["profiles"].length : 0,
        snapshotsCount: Array.isArray(parsed["snapshots"]) ? parsed["snapshots"].length : 0,
        eventsCount: Array.isArray(parsed["events"]) ? parsed["events"].length : 0,
      });
    } catch (err) {
      setImportStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function confirmImport() {
    if (!pendingImport || !onImportBackup) return;
    setImporting(true);
    try {
      const result = await onImportBackup(pendingImport.jsonText);
      setPendingImport(null);
      setImportStatus(
        result.ok
          ? "Save file restored cleanly! Existing Parent PIN preserved."
          : `Import failed: ${result.error ?? "Invalid file"}`
      );
    } catch (err) {
      setPendingImport(null);
      setImportStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setImporting(false);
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
              data-testid="import-backup-trigger"
              className={btnClass}
              onClick={() => fileInputRef.current?.click()}
            >
              {importLabel}
            </button>
          </>
        )}
        {trailingActions}
      </div>

      {pendingImport && (
        <div
          role="alertdialog"
          aria-label="Confirm save restore"
          data-testid="import-confirm-box"
          className="comic-panel-sm"
          style={{
            padding: "0.75rem",
            background: "var(--comic-amber-soft)",
            display: "flex",
            flexDirection: "column",
            gap: "0.5rem",
          }}
        >
          <div style={{ fontSize: "0.84rem", fontWeight: 700 }}>
            Replace current saves with backup ({pendingImport.profilesCount} profile(s),{" "}
            {pendingImport.snapshotsCount} case save(s), {pendingImport.eventsCount} event(s))?
            Your Parent PIN on this device will be kept.
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={importing}
              data-testid="import-confirm-btn"
              className="comic-btn comic-btn--primary"
              onClick={() => void confirmImport()}
            >
              {importing ? "Restoring..." : "Replace Saves"}
            </button>
            <button
              type="button"
              disabled={importing}
              data-testid="import-cancel-btn"
              className="comic-btn comic-btn--ghost"
              onClick={() => {
                setPendingImport(null);
                setImportStatus("Import cancelled.");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {importStatus && (
        <div
          role="status"
          data-testid="import-status-msg"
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
