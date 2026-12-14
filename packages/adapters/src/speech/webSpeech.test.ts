import { describe, expect, it, vi } from "vitest";
import {
  pickBestEnglishVoice,
  WebSpeechAdapter,
  type SpeechSynthesisLike,
  type SpeechUtteranceLike,
} from "./webSpeech.js";

describe("WebSpeechAdapter (iOS Safari TTS safety)", () => {
  it("ranks English voices preferring hint match and local enhanced voices", () => {
    const picked = pickBestEnglishVoice(
      [
        { name: "Foreign", lang: "fr-FR", localService: true },
        { name: "Samantha", lang: "en-US", localService: true },
        { name: "Daniel (Enhanced)", lang: "en-GB", localService: true },
      ],
      "en-GB"
    );
    expect(picked?.name).toBe("Daniel (Enhanced)");
  });

  it("unlocks synthesis silently on first gesture and uses 30ms cancel-then-speak delay", () => {
    vi.useFakeTimers();
    const spoken: SpeechUtteranceLike[] = [];
    let cancels = 0;

    const synth: SpeechSynthesisLike = {
      getVoices: () => [{ name: "Daniel", lang: "en-GB", localService: true }],
      cancel: () => {
        cancels += 1;
      },
      speak: (utt) => {
        spoken.push(utt);
        utt.onstart?.();
      },
    };

    const makeUtt = (text: string): SpeechUtteranceLike => ({
      text,
      lang: "en-US",
      rate: 1,
      pitch: 1,
      volume: 1,
      voice: null,
      onstart: null,
      onend: null,
      onerror: null,
    });

    const adapter = new WebSpeechAdapter({
      synthesis: synth,
      createUtterance: makeUtt,
      delayMs: 30,
    });

    adapter.unlock();
    expect(spoken).toHaveLength(1);
    expect(spoken[0]?.volume).toBe(0);

    adapter.speak("Hello Gate 7!", { voiceHint: "en-GB" });
    expect(cancels).toBe(1);
    expect(spoken).toHaveLength(1); // Not yet spoken before 30ms delay

    vi.advanceTimersByTime(30);
    expect(spoken).toHaveLength(2);
    expect(spoken[1]?.text).toBe("Hello Gate 7!");
    expect(adapter.isSpeaking()).toBe(true);

    spoken[1]?.onend?.();
    expect(adapter.isSpeaking()).toBe(false);
    vi.useRealTimers();
  });
});

