import React, { useEffect, useId, useRef, useState } from "react";
import { isValidPinFormat } from "@dc/adapters";

export interface ParentPinDialogProps {
  open: boolean;
  hasExistingPin: boolean;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onCreatePin: (pin: string) => Promise<void>;
  onSuccess: () => void;
  onClose: () => void;
}

export const ParentPinDialog: React.FC<ParentPinDialogProps> = ({
  open,
  hasExistingPin,
  onVerifyPin,
  onCreatePin,
  onSuccess,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const pinInputId = useId();
  const confirmInputId = useId();
  const helpId = useId();

  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setPin("");
      setConfirmPin("");
      setErrorMsg(null);
      setShowPin(false);
      if (!dialog.open) {
        dialog.showModal();
      }
      globalThis.requestAnimationFrame(() => pinInputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Pointer-bounds light-dismiss fallback for browsers without native `closedby` (Safari)
  const pressedOutsideRef = useRef(false);
  const isOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPinFormat(pin)) {
      setErrorMsg("Enter a 4-digit numeric PIN (e.g., 2468).");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      if (hasExistingPin) {
        const ok = await onVerifyPin(pin);
        if (!ok) {
          setErrorMsg("Incorrect 4-digit PIN. Please try again.");
          return;
        }
      } else {
        if (pin !== confirmPin) {
          setErrorMsg("PIN entries do not match.");
          return;
        }
        await onCreatePin(pin);
      }
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not verify PIN.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="pin-dialog"
      data-testid="parent-pin-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (dialog) pressedOutsideRef.current = isOutside(e, dialog);
      }}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (dialog && pressedOutsideRef.current && isOutside(e, dialog)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", marginBottom: "0.75rem" }}>
        <h1 id={titleId} style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800 }}>
          {hasExistingPin ? "Enter Parent PIN" : "Create 4-Digit Parent PIN"}
        </h1>
        <button type="button" className="control-btn" onClick={onClose} data-testid="pin-cancel-btn">
          Close
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }} noValidate>
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.35rem" }}>
            <label htmlFor={pinInputId} style={{ fontWeight: 800, fontSize: "0.9rem" }}>
              {hasExistingPin ? "Parent PIN (4 digits)" : "New 4-digit PIN"}
            </label>
            <button
              type="button"
              className="control-btn"
              aria-pressed={showPin}
              onClick={() => setShowPin((v) => !v)}
            >
              {showPin ? "Hide" : "Show"}
            </button>
          </div>
          <input
            ref={pinInputRef}
            id={pinInputId}
            data-testid="parent-pin-input"
            className="pin-input"
            type={showPin ? "text" : "password"}
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            autoComplete="one-time-code"
            enterKeyHint={hasExistingPin ? "done" : "next"}
            autoFocus
            required
            aria-invalid={errorMsg !== null}
            aria-describedby={helpId}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
              if (errorMsg) setErrorMsg(null);
            }}
          />
          <div id={helpId} style={{ fontSize: "0.78rem", color: "var(--comic-muted)", marginTop: "0.25rem", fontWeight: 600 }}>
            Stored locally on this device using a salted SHA-256 hash.
          </div>
        </div>

        {!hasExistingPin && (
          <div>
            <label htmlFor={confirmInputId} style={{ display: "block", fontWeight: 800, fontSize: "0.9rem", marginBottom: "0.35rem" }}>
              Confirm 4-digit PIN
            </label>
            <input
              id={confirmInputId}
              data-testid="parent-pin-confirm-input"
              className="pin-input"
              type={showPin ? "text" : "password"}
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="one-time-code"
              enterKeyHint="done"
              required
              aria-invalid={errorMsg !== null}
              value={confirmPin}
              onChange={(e) => {
                setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                if (errorMsg) setErrorMsg(null);
              }}
            />
          </div>
        )}

        {errorMsg && (
          <div role="status" data-testid="pin-error-msg" className="comic-panel-sm" style={{ padding: "0.65rem", background: "var(--comic-crimson-soft)", color: "var(--comic-crimson)", fontWeight: 700 }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="comic-btn comic-btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={busy} data-testid="pin-submit-btn" className="comic-btn comic-btn--primary">
            {hasExistingPin ? "Unlock Dashboard" : "Save PIN & Open"}
          </button>
        </div>
      </form>
    </dialog>
  );
};
