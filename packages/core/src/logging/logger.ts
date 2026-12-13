export type LogLevel = "fatal" | "error" | "warn" | "info";

export interface ClockPort {
  nowIso(): string;
  nowMs(): number;
}

export const systemClock: ClockPort = {
  nowIso: () => new Date().toISOString(),
  nowMs: () => Date.now(),
};

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  meta?: Record<string, unknown> | undefined;
}

export interface LoggerPort {
  log(level: LogLevel, scope: string, message: string, meta?: Record<string, unknown>): void;
  info(scope: string, message: string, meta?: Record<string, unknown>): void;
  warn(scope: string, message: string, meta?: Record<string, unknown>): void;
  error(scope: string, message: string, meta?: Record<string, unknown>): void;
  fatal(scope: string, message: string, meta?: Record<string, unknown>): void;
}

export interface RingBufferLoggerOptions {
  capacity?: number;
  clock?: ClockPort;
  sink?: (entry: LogEntry) => void;
}

/**
 * Bounded in-memory structured logger (User Rule 9) preventing log floods
 * while keeping fatal/error/warn/info entries inspectable via Debug Overlay or CLI.
 */
export class RingBufferLogger implements LoggerPort {
  private readonly capacity: number;
  private readonly clock: ClockPort;
  private readonly sink: ((entry: LogEntry) => void) | undefined;
  private readonly buffer: LogEntry[] = [];

  constructor(options: RingBufferLoggerOptions = {}) {
    this.capacity = Math.max(1, options.capacity ?? 500);
    this.clock = options.clock ?? systemClock;
    this.sink = options.sink;
  }

  log(level: LogLevel, scope: string, message: string, meta?: Record<string, unknown>): void {
    const entry: LogEntry =
      meta !== undefined
        ? { timestamp: this.clock.nowIso(), level, scope, message, meta }
        : { timestamp: this.clock.nowIso(), level, scope, message };
    if (this.buffer.length >= this.capacity) {
      this.buffer.shift();
    }
    this.buffer.push(entry);
    this.sink?.(entry);
  }

  info(scope: string, message: string, meta?: Record<string, unknown>): void {
    this.log("info", scope, message, meta);
  }

  warn(scope: string, message: string, meta?: Record<string, unknown>): void {
    this.log("warn", scope, message, meta);
  }

  error(scope: string, message: string, meta?: Record<string, unknown>): void {
    this.log("error", scope, message, meta);
  }

  fatal(scope: string, message: string, meta?: Record<string, unknown>): void {
    this.log("fatal", scope, message, meta);
  }

  entries(): readonly LogEntry[] {
    return [...this.buffer];
  }

  clear(): void {
    this.buffer.length = 0;
  }
}

export const noopLogger: LoggerPort = {
  log: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {},
};
