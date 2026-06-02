export type TtsProvider = "browser" | "cosyvoice" | "fish-speech";

export function isBrowserTtsSupported() {
  return Boolean(
    typeof window !== "undefined" && window.speechSynthesis,
  );
}

export function speakWithBrowser(text: string, lang: string = "zh-CN") {
  if (!isBrowserTtsSupported()) return false;

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;

  const voices = window.speechSynthesis.getVoices();
  if (voices.length) {
    const preferred = voices.find(
      (v) => v.lang.startsWith(lang.split("-")[0]) && v.localService,
    );
    if (preferred) utterance.voice = preferred;
  }

  window.speechSynthesis.speak(utterance);
  return true;
}