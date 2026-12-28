import type { LangCode } from "./config";

const SPEECH_LOCALE: Record<LangCode, string> = {
  en: "en-US",
  ar: "ar-SA",
  es: "es-US",
  bs: "bs-BA",
  bn: "bn-BD",
  zh: "zh-CN",
  vi: "vi-VN",
  ht: "fr-HT",
  ur: "ur-PK",
  th: "th-TH",
};

export function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors in restricted browsers
    }
  }
}

export function speakResourceText(
  text: string,
  lang: LangCode,
  onEnd?: () => void
): boolean {
  if (!isSpeechSupported()) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const targetLocale = SPEECH_LOCALE[lang] ?? "en-US";
    utter.lang = targetLocale;
    utter.rate = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const prefix = targetLocale.split("-")[0];
    const match =
      voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) utter.voice = match;

    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
