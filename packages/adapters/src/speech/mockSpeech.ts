import type { SpeakOptions, SpeechPort } from "./speechPort.js";

export interface RecordedSpeechCall {
  text: string;
  options?: SpeakOptions;
}

export class MockSpeechAdapter implements SpeechPort {
  public unlocked = false;
  public calls: RecordedSpeechCall[] = [];
  public cancelCount = 0;
  private speaking = false;
  private readonly listeners = new Set<(speaking: boolean) => void>();

  isSupported(): boolean {
    return true;
  }

  unlock(): void {
    this.unlocked = true;
  }

  speak(text: string, options?: SpeakOptions): void {
    this.calls.push(options ? { text, options } : { text });
    this.speaking = true;
    for (const cb of this.listeners) cb(true);
  }

  cancel(): void {
    this.cancelCount += 1;
    this.speaking = false;
    for (const cb of this.listeners) cb(false);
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

