import { describe, expect, it } from "vitest";
import { evaluateVmCondition, evaluateVmValue, parseVmCondition, VmConditionError } from "./vmCondition.js";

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

  it("evaluates @set value expressions safely", () => {
    const ctx = {
      vars: { retries: 2, flag: false },
      last: { status: "correct", traps: [], attempts: 1, hintsUsed: 0 },
    };
    expect(evaluateVmValue("'done'", ctx)).toBe("done");
    expect(evaluateVmValue("42", ctx)).toBe(42);
    expect(evaluateVmValue("true", ctx)).toBe(true);
    expect(evaluateVmValue("retries", ctx)).toBe(2);
    expect(evaluateVmValue("last.attempts", ctx)).toBe(1);
    expect(evaluateVmValue("retries >= 2 and not flag", ctx)).toBe(true);
    expect(evaluateVmValue("(retries == 2)", ctx)).toBe(true);
    expect(() => evaluateVmValue("process.exit(1)", ctx)).toThrow(VmConditionError);
  });
});
