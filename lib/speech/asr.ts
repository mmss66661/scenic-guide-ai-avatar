"use client";

export type AsrProvider = "browser" | "siliconflow" | "iflytek";

export function isBrowserAsrSupported() {
  return Boolean(
    typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition),
  );
}

export function createBrowserRecognizer(lang: string = "zh-CN") {
  const SpeechRecognitionAPI =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionAPI) return null;

  const recognition = new SpeechRecognitionAPI();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  return recognition;
}

export async function transcribeWithSiliconFlow(
  audioBlob: Blob,
  apiKey: string,
): Promise<string> {
  const formData = new FormData();
  formData.append("file", audioBlob, "recording.wav");
  formData.append("model", "FunAudioLLM/SenseVoiceSmall");

  const response = await fetch(
    "https://api.siliconflow.cn/v1/audio/transcriptions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    },
  );

  if (!response.ok) {
    throw new Error(`ASR failed: ${response.status}`);
  }

  const data = (await response.json()) as { text?: string };
  return data.text ?? "";
}