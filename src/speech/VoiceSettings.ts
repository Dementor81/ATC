/** Runtime voice profile: name pick + preferred language + randomized rate/pitch. */
export interface VoiceSettings {
  nameIncludes: string;
  /** Short language code for resolve (e.g. "en", "de"); falls back to "en". */
  language: string;
  rate: number;
  pitch: number;
}
