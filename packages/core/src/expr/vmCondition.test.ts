import { describe, expect, it } from "vitest";
import { evaluateVmCondition, parseVmCondition, VmConditionError } from "./vmCondition.js";

describe("VM condition parser & evaluator", () => {
  it("evaluates lastResult and case vars safely without eval", () => {
    const ctx = {
      vars: { retries: 1, sawDemo: true },
      last: { status: "wrong", traps: ["F1-T1"], attempts: 2, hintsUsed: 0 },
    };

    expect(evaluateVmCondition(parseVmCondition("last.status == 'wrong' and 'F1-T1' in last.traps"), ctx)).toBe(true);
    expect(evaluateVmCondition(parseVmCondition("retries <= 1 and sawDemo"), ctx)).toBe(true);
    expect(evaluateVmCondition(parseVmCondition("not ('F1-T3' in last.traps)"), ctx)).toBe(true);
  });

  it("rejects arbitrary code or function calls", () => {
    expect(() => parseVmCondition("process.exit(1)")).toThrow(VmConditionError);
  });
});
