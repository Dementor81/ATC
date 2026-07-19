import { config } from "../config";
import type { VoiceSettings } from "./VoiceSettings";

function hashId(aircraftId: string): number {
  let hash = 0;
  for (let i = 0; i < aircraftId.length; i++) {
    hash = (hash * 31 + aircraftId.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function hashInRange(hash: number, shift: number, min: number, max: number): number {
  const steps = Math.round((max - min) * 100);
  return min + ((hash >>> shift) % (steps + 1)) / 100;
}

/**
 * Pick a voice name from the catalog by aircraft id, keep the aircraft language
 * for resolve-time matching, and randomize rate/pitch from config.
 */
export function assignVoice(
  aircraftId: string,
  names: readonly string[],
  language: string,
): VoiceSettings {
  const hash = hashId(aircraftId);
  const { rate: rateRange, pitch: pitchRange } = config.speech;

  return {
    nameIncludes: names[hash % names.length],
    language,
    rate: hashInRange(hash, 8, rateRange.min, rateRange.max),
    pitch: hashInRange(hash, 16, pitchRange.min, pitchRange.max),
  };
}

/** ATC settings: fixed name, English, rate/pitch from the mid of config ranges. */
export function assignAtcVoice(nameIncludes: string): VoiceSettings {
  const { rate: rateRange, pitch: pitchRange } = config.speech;
  return {
    nameIncludes,
    language: "en",
    rate: (rateRange.min + rateRange.max) / 2,
    pitch: (pitchRange.min + pitchRange.max) / 2,
  };
}
