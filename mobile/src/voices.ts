import * as Speech from "expo-speech";

/** The phone's voices, as the website expects them from a browser. */
export async function listVoices() {
  const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  return voices.map(({ identifier, name, language }) => ({
    voiceURI: identifier,
    name,
    lang: language,
    // Android's other voices send the text to a company; the website never uses those.
    localService: !/network/i.test(identifier),
    default: false,
  }));
}

export function say(text: string, voice: string, onEnd: (isDone: boolean) => void) {
  Speech.speak(text, { voice, onDone: () => onEnd(true), onError: () => onEnd(false) });
}

export const stopTalking = () => void Speech.stop();
