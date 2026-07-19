import { MAC_CHROME_ATC, MAC_CHROME_VOICES } from "./voices/macChrome";
import { MAC_SAFARI_ATC, MAC_SAFARI_VOICES } from "./voices/macSafari";

function isSafari(): boolean {
  const ua = navigator.userAgent;
  return /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/i.test(ua);
}

/** Pilot voice-name catalog for the current browser engine. */
export function detectVoiceList(): readonly string[] {
  return isSafari() ? MAC_SAFARI_VOICES : MAC_CHROME_VOICES;
}

/** Fixed ATC controller voice name for the current browser engine. */
export function detectAtcVoice(): string {
  return isSafari() ? MAC_SAFARI_ATC : MAC_CHROME_ATC;
}
