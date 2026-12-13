import { describe, expect, it } from "vitest";
import { RingBufferLogger, type ClockPort, type LogEntry } from "./logger.js";

function createFakeClock(): ClockPort {
  let tick = 1000;
  return {
    nowMs: () => {
      tick += 10;
      return tick;
    },
    nowIso: () => {
      tick += 10;
      return `2026-12-13T00:00:00.${tick}Z`;
    },
  };
}

describe("RingBufferLogger", () => {
  it("caps retained entries at configured capacity without unbounded growth", () => {
    const logger = new RingBufferLogger({ capacity: 3, clock: createFakeClock() });
    logger.info("compiler", "msg-1");
    logger.warn("compiler", "msg-2");
    logger.error("compiler", "msg-3");
    logger.fatal("compiler", "msg-4", { code: "E_FATAL" });

    const entries = logger.entries();
    expect(entries).toHaveLength(3);
    expect(entries.map((e) => e.message)).toEqual(["msg-2", "msg-3", "msg-4"]);
    expect(entries[2]?.level).toBe("fatal");
    expect(entries[2]?.meta).toEqual({ code: "E_FATAL" });
  });

  it("forwards entries to an injected sink with deterministic timestamps", () => {
    const forwarded: LogEntry[] = [];
    const logger = new RingBufferLogger({
      clock: createFakeClock(),
      sink: (entry) => forwarded.push(entry),
    });

    logger.info("vm", "step executed", { pc: 4 });
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0]).toEqual({
      timestamp: "2026-12-13T00:00:00.1010Z",
      level: "info",
      scope: "vm",
      message: "step executed",
      meta: { pc: 4 },
    });

    logger.clear();
    expect(logger.entries()).toHaveLength(0);
  });
});
