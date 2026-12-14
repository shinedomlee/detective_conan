export interface SpeakOptions {
  voiceHint?: string;
  rate?: number;
  pitch?: number;
}

export interface SpeechPort {
  isSupported(): boolean;
  unlock(): void;
  speak(text: string, options?: SpeakOptions): void;
  cancel(): void;
  isSpeaking(): boolean;
  subscribe(listener: (speaking: boolean) => void): () => void;
}

