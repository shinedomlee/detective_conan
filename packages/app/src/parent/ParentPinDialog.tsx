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

const PIN_LOCKOUT_STORAGE_KEY = "dc_pin_lockout_v1";
const MAX_FAILED_PIN_TRIES = 5;
const PIN_LOCKOUT_MS = 30_000;

interface PinLockState {
  failures: number;
  lockoutUntilMs: number;
}

function readPinLockState(): PinLockState {
  try {
    const raw = window.localStorage.getItem(PIN_LOCKOUT_STORAGE_KEY);
    if (!raw) return { failures: 0, lockoutUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<PinLockState>;
    const failures = typeof parsed.failures === "number" ? parsed.failures : 0;
    const lockoutUntilMs = typeof parsed.lockoutUntilMs === "number" ? parsed.lockoutUntilMs : 0;
    if (lockoutUntilMs > 0 && Date.now() >= lockoutUntilMs) {
      window.localStorage.removeItem(PIN_LOCKOUT_STORAGE_KEY);
      return { failures: 0, lockoutUntilMs: 0 };
    }
    return { failures, lockoutUntilMs };
  } catch {
    return { failures: 0, lockoutUntilMs: 0 };
  }
}

function writePinLockState(state: PinLockState): void {
  try {
    if (state.failures === 0 && state.lockoutUntilMs === 0) {
      window.localStorage.removeItem(PIN_LOCKOUT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PIN_LOCKOUT_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore localStorage unavailable errors
  }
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
  const [lockState, setLockState] = useState<PinLockState>(() => readPinLockState());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const lockoutRemainingSec =
    lockState.lockoutUntilMs > nowMs
      ? Math.ceil((lockState.lockoutUntilMs - nowMs) / 1000)
      : 0;
  const isLockedOut = hasExistingPin && lockoutRemainingSec > 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setPin("");
      setConfirmPin("");
      setErrorMsg(null);
      setShowPin(false);
      setLockState(readPinLockState());
      setNowMs(Date.now());
      if (!dialog.open) {
        dialog.showModal();
      }
      globalThis.requestAnimationFrame(() => pinInputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open || !isLockedOut) return;
    const timer = globalThis.setInterval(() => {
      const cur = Date.now();
      setNowMs(cur);
      if (cur >= lockState.lockoutUntilMs) {
        const cleared = { failures: 0, lockoutUntilMs: 0 };
        writePinLockState(cleared);
        setLockState(cleared);
      }
    }, 500);
    return () => globalThis.clearInterval(timer);
  }, [isLockedOut, lockState.lockoutUntilMs, open]);

  // Pointer-bounds light-dismiss fallback for browsers without native `closedby` (Safari)
  const pressedOutsideRef = useRef(false);
  const isOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;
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
          const prev = readPinLockState();
          const nextFailures = prev.failures + 1;
          if (nextFailures >= MAX_FAILED_PIN_TRIES) {
            const nextState = { failures: nextFailures, lockoutUntilMs: Date.now() + PIN_LOCKOUT_MS };
            writePinLockState(nextState);
            setLockState(nextState);
            setNowMs(Date.now());
            setErrorMsg(`Too many wrong PIN guesses. Locked for ${Math.round(PIN_LOCKOUT_MS / 1000)} seconds.`);
          } else {
            const nextState = { failures: nextFailures, lockoutUntilMs: 0 };
            writePinLockState(nextState);
            setLockState(nextState);
            setErrorMsg(
              `Incorrect 4-digit PIN (${MAX_FAILED_PIN_TRIES - nextFailures} attempt(s) left before cooldown).`
            );
          }
          return;
        }
        writePinLockState({ failures: 0, lockoutUntilMs: 0 });
        setLockState({ failures: 0, lockoutUntilMs: 0 });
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
            disabled={isLockedOut}
            aria-invalid={errorMsg !== null || isLockedOut}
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

        {isLockedOut && (
          <div
            role="status"
            data-testid="pin-lockout-msg"
            className="comic-panel-sm"
            style={{ padding: "0.65rem", background: "var(--comic-amber-soft)", color: "var(--comic-crimson)", fontWeight: 800 }}
          >
            Too many failed PIN attempts. Wait {lockoutRemainingSec}s before trying again.
          </div>
        )}

        {errorMsg && !isLockedOut && (
          <div role="status" data-testid="pin-error-msg" className="comic-panel-sm" style={{ padding: "0.65rem", background: "var(--comic-crimson-soft)", color: "var(--comic-crimson)", fontWeight: 700 }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="comic-btn comic-btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={busy || isLockedOut} data-testid="pin-submit-btn" className="comic-btn comic-btn--primary">
            {hasExistingPin ? "Unlock Dashboard" : "Save PIN & Open"}
          </button>
        </div>
      </form>
    </dialog>
  );
};
