import { ParentPinRecordSchema, type ParentPinRecord } from "@dc/core";
import { sha256Hex } from "./sha256.js";

const PIN_PATTERN = /^\d{4}$/;

export function isValidPinFormat(pin: string): boolean {
  return PIN_PATTERN.test(pin);
}

function generateSaltHex(byteLen = 16): string {
  const buf = new Uint8Array(byteLen);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(buf);
  } else {
    throw new Error("Cryptographically secure random salt generator unavailable");
  }
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Hashes a 4-digit Parent PIN using a random salt + SHA-256 (`EN-15`, `PV-01`).
 */
export async function createParentPinRecord(
  pin: string,
  opts: { saltHex?: string; nowIso?: string } = {}
): Promise<ParentPinRecord> {
  if (!isValidPinFormat(pin)) {
    throw new Error("Parent PIN must be exactly 4 numeric digits.");
  }
  const saltHex = opts.saltHex ?? generateSaltHex(16);
  if (saltHex.length < 8) {
    throw new Error("Salt must be at least 8 hex characters.");
  }
  const payload = new TextEncoder().encode(`${saltHex}:${pin}`);
  const hashHex = await sha256Hex(payload);
  return ParentPinRecordSchema.parse({
    saltHex,
    hashHex,
    updatedAt: opts.nowIso ?? new Date().toISOString(),
  });
}

/**
 * Verifies a 4-digit Parent PIN against a stored salted SHA-256 record.
 */
export async function verifyParentPin(pin: string, record: ParentPinRecord): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  const parsed = ParentPinRecordSchema.safeParse(record);
  if (!parsed.success) return false;
  const payload = new TextEncoder().encode(`${parsed.data.saltHex}:${pin}`);
  const candidate = await sha256Hex(payload);
  return constantTimeEquals(candidate, parsed.data.hashHex);
}
