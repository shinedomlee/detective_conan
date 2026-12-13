import { describe, expect, it } from "vitest";
import { parseCasefile } from "./casefileParser.js";

describe("Casefile v0.1 parser (CC-01)", () => {
  it("parses frontmatter, 6 beats, blocks, outcome branches, and exact line spans", () => {
    const src = [
      "---",
      "id: TEST-01",
      "title: Sample",
      "casebook: CB1",
      "order: 1",
      "rank: R1",
      "setting: airport",
      "units: [F1]",
      "assesses: [F1.R1.a]",
      "minutes: 10",
      "cast: [watson]",
      "---",
      "",
      "## Gate 7 {beat: hook}",
      "@scene gate7-morning",
      "WATSON: Let's look carefully.",
      "",
      "## Model {beat: model}",
      "@demo stmt item 1",
      "",
      "## Try {beat: try}",
      "::: interact classify stmt",
      "pattern: F1-P1",
      "assesses: [F1.R1.a]",
      "items:",
      "  - text: \"Hello\"",
      "    answer: saw",
      ":::",
      "@on correct",
      "WATSON: Nice!",
      "@end",
    ].join("\n");

    const res = parseCasefile(src, "test.case.md");
    expect(res.diagnostics).toEqual([]);
    expect(res.ast.frontmatter?.id).toBe("TEST-01");
    expect(res.ast.scenes).toHaveLength(3);
    expect(res.ast.scenes[2]?.nodes[0]?.kind).toBe("interact");
    const interact = res.ast.scenes[2]?.nodes[0];
    if (interact?.kind === "interact") {
      expect(interact.span.line).toBe(22);
      expect(interact.outcomes).toHaveLength(1);
    }
  });

  it("collects multiple syntax errors with exact line numbers instead of stopping on error #1", () => {
    const badSrc = [
      "---",
      "id: BAD-01",
      "title: Bad",
      "casebook: CB1",
      "order: 1",
      "rank: R1",
      "setting: airport",
      "units: [F1]",
      "assesses: [F1.R1.a]",
      "minutes: 10",
      "cast: [watson]",
      "---",
      "## Bad Heading Missing Beat",
      "## Good {beat: hook}",
      "@unknown_cmd foo",
      "@demo broken item nope",
    ].join("\n");

    const res = parseCasefile(badSrc, "bad.case.md");
    expect(res.diagnostics.length).toBe(3);
    expect(res.diagnostics[0]?.line).toBe(13);
    expect(res.diagnostics[1]?.line).toBe(15);
    expect(res.diagnostics[2]?.line).toBe(16);
  });

  it("catches unterminated quotes, extra args, strict @note fixed flag, and reports exact frontmatter error line", () => {
    const src = [
      "---",
      "id: TEST-02",
      "title: Bad FM",
      "casebook: CB1",
      "order: -5",
      "rank: R1",
      "setting: airport",
      "units: [F1]",
      "assesses: [F1.R1.a]",
      "minutes: 10",
      "cast: [watson]",
      "---",
      "## Hook {beat: hook}",
      "@note n1 \"fixed\"",
      "@carry \"unterminated",
      "@goto nowhere extra_arg",
    ].join("\n");

    const res = parseCasefile(src, "edge.case.md");
    const orderErr = res.diagnostics.find((d) => d.message.includes("order"));
    expect(orderErr?.line).toBe(5);
    expect(res.diagnostics.some((d) => d.message.includes("Unterminated string quote"))).toBe(true);
    expect(res.diagnostics.some((d) => d.message.includes("@goto"))).toBe(true);
    const noteNode = res.ast.scenes[0]?.nodes.find((n) => n.kind === "note");
    expect(noteNode?.kind).toBe("note");
    if (noteNode?.kind === "note") {
      expect(noteNode.fixed).toBe(false);
      expect(noteNode.text).toBe("fixed");
    }
  });
});
