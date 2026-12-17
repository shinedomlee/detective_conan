import { describe, expect, it } from "vitest";
import { createParentPinRecord, isValidPinFormat, verifyParentPin } from "./parentPin.js";

describe("Parent 4-digit salted SHA-256 PIN (EN-15, PV-01)", () => {
  it("validates 4-digit numeric PINs and verifies salted hashes", async () => {
    expect(isValidPinFormat("2468")).toBe(true);
    expect(isValidPinFormat("246")).toBe(false);
    expect(isValidPinFormat("abcd")).toBe(false);

    const recordA = await createParentPinRecord("2468", {
      saltHex: "abcdef0123456789",
      nowIso: "2026-12-17T10:00:00.000Z",
    });
    const recordB = await createParentPinRecord("2468", {
      saltHex: "9876543210fedcba",
      nowIso: "2026-12-17T10:00:00.000Z",
    });

    expect(recordA.hashHex).not.toBe(recordB.hashHex);
    expect(await verifyParentPin("2468", recordA)).toBe(true);
    expect(await verifyParentPin("1234", recordA)).toBe(false);
    expect(await verifyParentPin("bad", recordA)).toBe(false);
    await expect(createParentPinRecord("12a4")).rejects.toThrow(/4 numeric digits/);
  });
});
