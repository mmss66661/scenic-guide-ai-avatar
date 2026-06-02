type AvatarProvider = "heygen" | "minimax" | "mock";

type AvatarSessionPayload = {
  provider: AvatarProvider;
  ready: boolean;
  mode: "platform" | "local-demo";
  message: string;
  capabilities: string[];
  sessionId?: string | null;
  iframeUrl?: string | null;
  config: {
    avatarId: string | null;
    voiceId: string | null;
    sessionEndpoint: string | null;
  };
};

export function getAvatarProvider(): AvatarProvider {
  if (process.env.HEYGEN_API_KEY && process.env.HEYGEN_AVATAR_ID) {
    return "heygen";
  }

  if (process.env.MINIMAX_API_KEY) {
    return "minimax";
  }

  return "mock";
}

export function getAvatarSessionPayload(): AvatarSessionPayload {
  const provider = getAvatarProvider();

  if (provider === "heygen") {
    return {
      provider,
      ready: true,
      mode: "platform",
      message: "HeyGen 数字人能力已就绪，可继续创建流式会话。",
      capabilities: [
        "streaming-avatar",
        "lip-sync",
        "tts",
        "emotion-ready",
        "real-time-iframe",
      ],
      sessionId: null,
      iframeUrl: null,
      config: {
        avatarId: process.env.HEYGEN_AVATAR_ID ?? null,
        voiceId: process.env.HEYGEN_VOICE_ID ?? null,
        sessionEndpoint: "/api/avatar/heygen/stream?action=create",
      },
    };
  }

  if (provider === "minimax") {
    return {
      provider,
      ready: true,
      mode: "platform",
      message: "MiniMax 数字人能力已就绪，可继续创建数字人口播任务。",
      capabilities: ["avatar-video", "tts", "emotion-ready"],
      sessionId: null,
      iframeUrl: null,
      config: {
        avatarId: process.env.MINIMAX_AVATAR_ID ?? null,
        voiceId: process.env.MINIMAX_VOICE_ID ?? null,
        sessionEndpoint: "https://api.minimax.chat/v1",
      },
    };
  }

  return {
    provider: "mock",
    ready: false,
    mode: "local-demo",
    message: "当前未配置真实数字人平台，已自动回退到本地演示模式。",
    capabilities: ["local-avatar-stage", "tts", "status-visualization"],
    sessionId: null,
    iframeUrl: null,
    config: {
      avatarId: null,
      voiceId: null,
      sessionEndpoint: null,
    },
  };
}