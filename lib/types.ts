export type MessageRole = "user" | "assistant" | "system";

export type ChatMessage = {
  role: MessageRole;
  content: string;
  timestamp?: string;
};

export type CompanionType =
  | "solo"
  | "couple"
  | "family"
  | "elderly"
  | "group";

export type UserContext = {
  scenicName?: string;
  language?: "zh" | "en" | "ja";
  currentLocation?: string;
  visitedSpots?: string[];
  interests?: string[];
  timeBudgetMinutes?: number;
  companions?: CompanionType;
};

export type RetrievedChunk = {
  id: string;
  title: string;
  content: string;
  score: number;
  source: string;
  category: "spot" | "history" | "story" | "practical" | "route";
};

export type RouteStop = {
  name: string;
  highlight: string;
  stayMinutes: number;
};

export type RoutePlan = {
  title: string;
  estimatedMinutes: number;
  intensity: "low" | "medium" | "high";
  stops: RouteStop[];
  reason: string;
  tips: string[];
};

export type AvatarDirective = {
  provider: "heygen" | "minimax" | "mock";
  status:
    | "welcome"
    | "explain"
    | "recommend"
    | "route"
    | "remind"
    | "story"
    | "answer"
    | "closing";
  emotion:
    | "warm"
    | "lively"
    | "professional"
    | "amazed"
    | "mysterious"
    | "caring";
  voice?: string;
  speakMode?: "tts" | "platform";
  text?: string;
};

export type LlmRuntimeMeta = {
  provider:
    | "deepseek"
    | "qwen"
    | "kimi"
    | "mimo"
    | "claude"
    | "openai"
    | "mock";
  model: string;
  mode: "llm" | "fallback";
};

export type AvatarRuntimeMeta = {
  provider: "heygen" | "minimax" | "mock";
  ready: boolean;
  mode: "platform" | "local-demo";
  sessionId?: string;
  iframeUrl?: string;
};

export type ChatResponse = {
  reply: string;
  locale: "zh" | "en" | "ja";
  summary?: string;
  suggestions: string[];
  routePlan?: RoutePlan;
  citations: RetrievedChunk[];
  updatedContext: UserContext;
  avatarDirective: AvatarDirective;
  runtimeMeta: {
    llm: LlmRuntimeMeta;
    avatar: AvatarRuntimeMeta;
  };
};

export type ScenicKnowledgeEntry = {
  id: string;
  title: string;
  category: RetrievedChunk["category"];
  spotName?: string;
  content: string;
  tags: string[];
  source: string;
};
