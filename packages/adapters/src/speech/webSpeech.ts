import type { SpeakOptions, SpeechPort } from "./speechPort.js";

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

export interface SpeechUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: SpeechVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SpeechSynthesisLike {
  getVoices(): SpeechVoiceLike[];
  cancel(): void;
  speak(utterance: SpeechUtteranceLike): void;
}

export interface TimerPort {
  setTimeout(cb: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const defaultTimer: TimerPort = {
  setTimeout: (cb, ms) => globalThis.setTimeout(cb, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Ranks available English voices preferring exact `voiceHint`, local/enhanced voices,
 * and kid-friendly English locales (`en-SG`, `en-GB`, `en-US`).
 */
export function pickBestEnglishVoice(
  voices: readonly SpeechVoiceLike[],
  voiceHint?: string
): SpeechVoiceLike | null {
  if (voices.length === 0) return null;
  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = englishVoices.length > 0 ? englishVoices : [...voices];
  const hintLower = voiceHint?.toLowerCase();

  let best: SpeechVoiceLike | null = null;
  let bestScore = -1;

  for (const voice of pool) {
    let score = 0;
    const lang = voice.lang.toLowerCase();
    const name = voice.name.toLowerCase();

    if (hintLower && lang.startsWith(hintLower)) score += 40;
    else if (lang.startsWith("en-sg")) score += 25;
    else if (lang.startsWith("en-gb")) score += 22;
    else if (lang.startsWith("en-us")) score += 20;

    if (voice.localService) score += 10;
    if (name.includes("enhanced") || name.includes("natural") || name.includes("premium")) {
      score += 8;
    }

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
}

export interface WebSpeechAdapterOptions {
  synthesis?: SpeechSynthesisLike | null;
  createUtterance?: (text: string) => SpeechUtteranceLike;
  timer?: TimerPort;
  delayMs?: number;
}

/**
 * iPad Safari-safe Web Speech adapter (`EN-09`).
 * Unlocks `speechSynthesis` inside first user tap and enforces `cancel()` + 30ms delay
 * before speaking, dropping superseded queued utterances cleanly.
 */
export class WebSpeechAdapter implements SpeechPort {
  private readonly synthesis: SpeechSynthesisLike | null;
  private readonly createUtterance: (text: string) => SpeechUtteranceLike;
  private readonly timer: TimerPort;
  private readonly delayMs: number;
  private readonly listeners = new Set<(speaking: boolean) => void>();
  private unlocked = false;
  private speaking = false;
  private pendingTimer: unknown = null;
  private sequenceId = 0;

  constructor(options: WebSpeechAdapterOptions = {}) {
    this.synthesis =
      options.synthesis !== undefined
        ? options.synthesis
        : typeof window !== "undefined" && "speechSynthesis" in window
          ? (window.speechSynthesis as unknown as SpeechSynthesisLike)
          : null;

    this.createUtterance =
      options.createUtterance ??
      ((text) => {
        const utt = new SpeechSynthesisUtterance(text);
        return utt as unknown as SpeechUtteranceLike;
      });

    this.timer = options.timer ?? defaultTimer;
    this.delayMs = options.delayMs ?? 30;
  }

  isSupported(): boolean {
    return this.synthesis !== null;
  }

  private setSpeaking(val: boolean): void {
    if (this.speaking === val) return;
    this.speaking = val;
    for (const cb of this.listeners) {
      cb(val);
    }
  }

  unlock(): void {
    if (this.unlocked || !this.synthesis) return;
    try {
      const silent = this.createUtterance("");
      silent.volume = 0;
      silent.rate = 1;
      silent.lang = "en-US";
      this.synthesis.speak(silent);
      this.unlocked = true;
    } catch {
      // Safe no-op if host environment blocks programmatic unlock before gesture
    }
  }

  speak(text: string, options: SpeakOptions = {}): void {
    if (!this.synthesis) return;
    const cleaned = text.trim();
    if (!cleaned) return;

    this.sequenceId += 1;
    const mySeq = this.sequenceId;

    if (this.pendingTimer !== null) {
      this.timer.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }

    try {
      this.synthesis.cancel();
    } catch {
      // Ignore cancel errors in restricted runtimes
    }
    this.setSpeaking(false);

    this.pendingTimer = this.timer.setTimeout(() => {
      this.pendingTimer = null;
      if (mySeq !== this.sequenceId || !this.synthesis) return;

      const utt = this.createUtterance(cleaned);
      const voice = pickBestEnglishVoice(this.synthesis.getVoices(), options.voiceHint);
      if (voice) {
        utt.voice = voice;
        utt.lang = voice.lang;
      } else {
        utt.lang = options.voiceHint ?? "en-GB";
      }
      utt.rate = options.rate ?? 0.96;
      utt.pitch = options.pitch ?? 1.02;
      utt.volume = 1;

      utt.onstart = () => {
        if (mySeq === this.sequenceId) this.setSpeaking(true);
      };
      utt.onend = () => {
        if (mySeq === this.sequenceId) this.setSpeaking(false);
      };
      utt.onerror = () => {
        if (mySeq === this.sequenceId) this.setSpeaking(false);
      };

      try {
        this.synthesis.speak(utt);
      } catch {
        this.setSpeaking(false);
      }
    }, this.delayMs);
  }

  cancel(): void {
    this.sequenceId += 1;
    if (this.pendingTimer !== null) {
      this.timer.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    try {
      this.synthesis?.cancel();
    } catch {
      // Safe no-op
    }
    this.setSpeaking(false);
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  subscribe(listener: (speaking: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
