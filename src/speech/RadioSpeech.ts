import { config } from "../config";
import type { GameEventBus } from "../domain/events/GameEvents";
import {
  atcLandingClearance,
  pilotLandingReadback,
  pilotUnableToComply,
} from "../domain/radio/landingPhrases";
import {
  atcTakeoffClearance,
  pilotTakeoffReadback,
} from "../domain/radio/takeoffPhrases";
import { atcTurnClearance, pilotTurnReadback } from "../domain/radio/turnPhrases";
import { assignAtcVoice, assignVoice } from "./assignVoice";
import { detectAtcVoice, detectVoiceList } from "./detectVoiceList";
import { resolveVoice, voicesReady } from "./resolveVoice";
import { speakableText } from "./speakableText";
import type { VoiceSettings } from "./VoiceSettings";

type QueuedUtterance = { text: string; settings: VoiceSettings };

/** Speaks ATC clearances immediately, then delayed pilot readbacks. */
export class RadioSpeech {
  private readonly voices: readonly string[];
  private readonly atcVoice: VoiceSettings;
  private readonly queue: QueuedUtterance[] = [];
  private pendingPilot: QueuedUtterance & { delay: number } | null = null;
  private speaking = false;
  private generation = 0;
  private prevElapsed = 0;

  constructor(bus: GameEventBus) {
    this.voices = detectVoiceList();
    this.atcVoice = assignAtcVoice(detectAtcVoice());

    bus.on("aircraftHeadingChanged", ({ aircraft, heading, direction }) => {
      this.resetSpeech();

      this.enqueue({
        text: atcTurnClearance(aircraft.spokenCallsign, direction, heading),
        settings: this.atcVoice,
      });

      this.pendingPilot = {
        text: pilotTurnReadback(aircraft.spokenCallsign, direction, heading),
        settings: assignVoice(aircraft.id, this.voices, aircraft.language),
        delay: config.aircraft.reactionTimeSeconds,
      };
    });

    bus.on("aircraftLandingCleared", ({ aircraft, runwayDesignator, accepted }) => {
      this.resetSpeech();

      this.enqueue({
        text: atcLandingClearance(aircraft.spokenCallsign, runwayDesignator),
        settings: this.atcVoice,
      });

      this.pendingPilot = {
        text: accepted
          ? pilotLandingReadback(aircraft.spokenCallsign, runwayDesignator)
          : pilotUnableToComply(aircraft.spokenCallsign),
        settings: assignVoice(aircraft.id, this.voices, aircraft.language),
        delay: config.aircraft.reactionTimeSeconds,
      };
    });

    bus.on("aircraftTakeoffCleared", ({ aircraft, runwayDesignator }) => {
      this.resetSpeech();

      this.enqueue({
        text: atcTakeoffClearance(aircraft.spokenCallsign, runwayDesignator),
        settings: this.atcVoice,
      });

      this.pendingPilot = {
        text: pilotTakeoffReadback(aircraft.spokenCallsign, runwayDesignator),
        settings: assignVoice(aircraft.id, this.voices, aircraft.language),
        delay: config.aircraft.reactionTimeSeconds,
      };
    });
  }

  /** Advance pending pilot using simulation elapsed time (respects pause/speed). */
  update(elapsedSeconds: number): void {
    const dt = Math.max(0, elapsedSeconds - this.prevElapsed);
    this.prevElapsed = elapsedSeconds;
    if (dt === 0 || !this.pendingPilot) return;

    this.pendingPilot.delay -= dt;
    if (this.pendingPilot.delay > 0) return;

    const { text, settings } = this.pendingPilot;
    this.pendingPilot = null;
    this.enqueue({ text, settings });
  }

  private resetSpeech(): void {
    this.generation++;
    this.queue.length = 0;
    this.pendingPilot = null;
    this.speaking = false;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  private enqueue(item: QueuedUtterance): void {
    this.queue.push(item);
    if (!this.speaking) this.playNext();
  }

  private playNext(): void {
    const next = this.queue.shift();
    if (!next) {
      this.speaking = false;
      return;
    }
    this.speaking = true;
    this.speak(next.text, next.settings, this.generation);
  }

  private speak(text: string, settings: VoiceSettings, generation: number): void {
    if (typeof speechSynthesis === "undefined") {
      this.speaking = false;
      this.playNext();
      return;
    }

    const voice = resolveVoice(settings);
    if (voice) {
      this.utter(text, voice, settings, generation);
      return;
    }
    if (voicesReady()) {
      this.playNext();
      return;
    }

    // Chrome often populates voices only after voiceschanged.
    const onVoices = () => {
      speechSynthesis.removeEventListener("voiceschanged", onVoices);
      if (generation !== this.generation) return;
      const resolved = resolveVoice(settings);
      if (resolved) this.utter(text, resolved, settings, generation);
      else this.playNext();
    };
    speechSynthesis.addEventListener("voiceschanged", onVoices);
  }

  private utter(
    text: string,
    voice: SpeechSynthesisVoice,
    settings: VoiceSettings,
    generation: number,
  ): void {
    const utterance = new SpeechSynthesisUtterance(speakableText(text));
    utterance.voice = voice;
    utterance.rate = settings.rate;
    utterance.pitch = settings.pitch;
    const advance = () => {
      if (generation !== this.generation) return;
      this.playNext();
    };
    utterance.onend = advance;
    utterance.onerror = advance;
    speechSynthesis.speak(utterance);
  }
}
