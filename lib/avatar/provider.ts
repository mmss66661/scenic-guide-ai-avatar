import type { AvatarDirective } from "@/lib/types";

function detectStatus(input: string): AvatarDirective["status"] {
  if (/路线|怎么玩|安排|推荐顺序/.test(input)) {
    return "route";
  }

  if (/传说|故事|为什么|由来/.test(input)) {
    return "story";
  }

  if (/欢迎|你好|hello|hi/i.test(input)) {
    return "welcome";
  }

  if (/注意|提醒|门票|开放|时间/.test(input)) {
    return "remind";
  }

  if (/推荐|适合|哪里/.test(input)) {
    return "recommend";
  }

  return "explain";
}

function detectEmotion(input: string): AvatarDirective["emotion"] {
  if (/传说|故事|神秘/.test(input)) {
    return "mysterious";
  }

  if (/推荐|拍照|打卡|好玩/.test(input)) {
    return "lively";
  }

  if (/老人|孩子|休息|注意/.test(input)) {
    return "caring";
  }

  if (/历史|文化|建筑|佛教/.test(input)) {
    return "professional";
  }

  return "warm";
}

export function createAvatarDirective(input: string, text: string): AvatarDirective {
  const provider =
    process.env.HEYGEN_API_KEY && process.env.HEYGEN_AVATAR_ID
      ? "heygen"
      : process.env.MINIMAX_API_KEY
        ? "minimax"
        : "mock";

  return {
    provider,
    status: detectStatus(input),
    emotion: detectEmotion(input),
    voice: process.env.TTS_PROVIDER ?? "cosyvoice",
    speakMode: provider === "mock" ? "tts" : "platform",
    text,
  };
}