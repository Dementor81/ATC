import type { VoiceSettings } from "./VoiceSettings";

/** Cached because getVoices() is often empty until voiceschanged fires. */
let installed: SpeechSynthesisVoice[] = [];

function refreshInstalled(): void {
  if (typeof speechSynthesis === "undefined") return;
  installed = speechSynthesis.getVoices();
}

if (typeof speechSynthesis !== "undefined") {
  refreshInstalled();
  speechSynthesis.addEventListener("voiceschanged", refreshInstalled);
}

export function voicesReady(): boolean {
  if (typeof speechSynthesis === "undefined") return false;
  if (installed.length === 0) refreshInstalled();
  return installed.length > 0;
}

function langMatches(voiceLang: string, code: string): boolean {
  return voiceLang.toLowerCase().startsWith(code.toLowerCase());
}

/**
 * Resolve by voice name, preferring settings.language, then English.
 * Example: name "google" + "de" → Google Deutsch, else Google English.
 */
export function resolveVoice(settings: VoiceSettings): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  if (installed.length === 0) refreshInstalled();

  const nameNeedle = settings.nameIncludes.toLowerCase();
  const byName = installed.filter((v) => v.name.toLowerCase().includes(nameNeedle));
  if (byName.length === 0) return null;

  const preferred = byName.find((v) => langMatches(v.lang, settings.language));
  if (preferred) return preferred;

  if (settings.language !== "en") {
    const english = byName.find((v) => langMatches(v.lang, "en"));
    if (english) return english;
  }

  return null;
}
