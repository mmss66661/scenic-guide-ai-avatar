import { z } from "zod";

const ttsRequestSchema = z.object({
  text: z.string().min(1).max(2000),
  lang: z.enum(["zh-CN", "en-US", "ja-JP"]).default("zh-CN"),
  provider: z.enum(["cosyvoice", "fish-speech"]).default("cosyvoice"),
});

export async function POST(request: Request) {
  try {
    const { text, provider } = ttsRequestSchema.parse(
      await request.json(),
    );

    const ttsApiKey = process.env.TTS_API_KEY;
    if (!ttsApiKey) {
      return Response.json(
        {
          error: "TTS 未配置 API Key",
          fallback: true,
          text,
        },
        { status: 200 },
      );
    }

    if (provider === "cosyvoice") {
      const response = await fetch(
        "https://api.siliconflow.cn/v1/audio/speech",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${ttsApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "FunAudioLLM/CosyVoice2-0.5B",
            input: text,
            voice: "default",
            response_format: "mp3",
          }),
        },
      );

      if (!response.ok) {
        return Response.json(
          { error: "TTS 合成失败", fallback: true, text },
          { status: 200 },
        );
      }

      const audioBuffer = await response.arrayBuffer();
      return new Response(audioBuffer, {
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    return Response.json(
      { error: "不支持的 TTS provider", fallback: true, text },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: "TTS 参数不合法", issues: error.issues },
        { status: 400 },
      );
    }

    return Response.json(
      { error: "TTS 服务暂时不可用" },
      { status: 500 },
    );
  }
}