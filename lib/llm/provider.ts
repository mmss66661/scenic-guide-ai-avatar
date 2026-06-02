import type {
  LlmRuntimeMeta,
  RetrievedChunk,
  RoutePlan,
  UserContext,
} from "@/lib/types";

type GenerateGuideReplyOptions = {
  input: string;
  context: UserContext;
  prompt: string;
  citations: RetrievedChunk[];
  routePlan?: RoutePlan;
  fallbackReply: string;
  fallbackSuggestions: string[];
};

type LlmResult = {
  reply: string;
  suggestions: string[];
  meta: LlmRuntimeMeta;
};

type ProviderConfig = {
  provider: LlmRuntimeMeta["provider"];
  model: string;
  mode: LlmRuntimeMeta["mode"];
};

function getOpenAiCompatibleConfig() {
  const provider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();

  switch (provider) {
    case "deepseek":
      return {
        provider: "deepseek" as const,
        baseUrl: "https://openrouter.ai/api/v1",
        model:
          process.env.OPENROUTER_DEEPSEEK_MODEL ?? "deepseek/deepseek-r1",
        apiKey: process.env.OPEN_ROUTER_API_KEY,
      };
    case "qwen":
      return {
        provider: "qwen" as const,
        baseUrl: "https://openrouter.ai/api/v1",
        model:
          process.env.OPENROUTER_QWEN_MODEL ?? "qwen/qwen-2.5-72b-instruct",
        apiKey: process.env.OPEN_ROUTER_API_KEY,
      };
    case "kimi":
      return {
        provider: "kimi" as const,
        baseUrl: process.env.KIMI_BASE_URL ?? "https://api.moonshot.cn/v1",
        model: process.env.KIMI_MODEL ?? "moonshot-v1-8k",
        apiKey: process.env.KIMI_API_KEY ?? process.env.OPENAI_API_KEY,
      };
    case "mimo":
      return {
        provider: "mimo" as const,
        baseUrl: process.env.MIMO_BASE_URL ?? "https://api.xiaomimimo.com/v1",
        model: process.env.MIMO_MODEL ?? "mimo-v2.5-pro",
        apiKey: process.env.MIMO_API_KEY ?? process.env.OPENAI_API_KEY,
      };
    case "openai":
      return {
        provider: "openai" as const,
        baseUrl: "https://api.openai.com/v1",
        model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
        apiKey: process.env.OPENAI_API_KEY,
      };
    default:
      return null;
  }
}

function getClaudeConfig() {
  if ((process.env.LLM_PROVIDER ?? "").toLowerCase() !== "claude") {
    return null;
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return null;
  }

  return {
    provider: "claude" as const,
    model: process.env.ANTHROPIC_MODEL ?? "claude-3-5-sonnet-latest",
    apiKey: process.env.ANTHROPIC_API_KEY,
  };
}

function sanitizeJson(raw: string) {
  const match = raw.match(/\{[\s\S]*\}/);
  return match ? match[0] : raw;
}

function normalizeSuggestions(input: unknown, fallback: string[]) {
  if (!Array.isArray(input)) {
    return fallback;
  }

  const values = input
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);

  return values.length ? values : fallback;
}

async function requestOpenAiCompatible(
  options: GenerateGuideReplyOptions,
): Promise<LlmResult | null> {
  const config = getOpenAiCompatibleConfig();
  if (!config?.apiKey) {
    return null;
  }

  const isMiMo = config.baseUrl.includes("xiaomimimo.com");

  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(isMiMo
        ? { "api-key": config.apiKey }
        : { Authorization: `Bearer ${config.apiKey}` }),
      ...(config.baseUrl.includes("openrouter.ai")
        ? {
            "HTTP-Referer": "https://trae.ai",
            "X-Title": "scenic-guide-ai-avatar",
          }
        : {}),
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.4,
      response_format: {
        type: "json_object",
      },
      messages: [
        {
          role: "system",
          content: options.prompt,
        },
        {
          role: "user",
          content: [
            `用户问题：${options.input}`,
            `当前位置：${options.context.currentLocation ?? "未知"}`,
            `偏好：${options.context.interests?.join("、") || "暂无"}`,
            options.routePlan
              ? `推荐路线：${options.routePlan.stops.map((item) => item.name).join(" -> ")}`
              : "当前未生成路线",
            `请输出 JSON：{"reply":"...","suggestions":["...","...","..."]}`,
          ].join("\n"),
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };

  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    return null;
  }

  const parsed = JSON.parse(sanitizeJson(content)) as {
    reply?: string;
    suggestions?: unknown;
  };

  if (!parsed.reply?.trim()) {
    return null;
  }

  return {
    reply: parsed.reply.trim(),
    suggestions: normalizeSuggestions(
      parsed.suggestions,
      options.fallbackSuggestions,
    ),
    meta: {
      provider: config.provider,
      model: config.model,
      mode: "llm",
    },
  };
}

async function requestClaude(
  options: GenerateGuideReplyOptions,
): Promise<LlmResult | null> {
  const config = getClaudeConfig();
  if (!config) {
    return null;
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 800,
      temperature: 0.4,
      system: options.prompt,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: [
                `用户问题：${options.input}`,
                `当前位置：${options.context.currentLocation ?? "未知"}`,
                `偏好：${options.context.interests?.join("、") || "暂无"}`,
                options.routePlan
                  ? `推荐路线：${options.routePlan.stops.map((item) => item.name).join(" -> ")}`
                  : "当前未生成路线",
                `请输出 JSON：{"reply":"...","suggestions":["...","...","..."]}`,
              ].join("\n"),
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  };

  const content = payload.content?.find((item) => item.type === "text")?.text;
  if (!content) {
    return null;
  }

  const parsed = JSON.parse(sanitizeJson(content)) as {
    reply?: string;
    suggestions?: unknown;
  };

  if (!parsed.reply?.trim()) {
    return null;
  }

  return {
    reply: parsed.reply.trim(),
    suggestions: normalizeSuggestions(
      parsed.suggestions,
      options.fallbackSuggestions,
    ),
    meta: {
      provider: "claude",
      model: config.model,
      mode: "llm",
    },
  };
}

export function getLlmFallbackMeta(): LlmRuntimeMeta {
  return {
    provider: "mock",
    model: "local-grounded-planner",
    mode: "fallback",
  };
}

export function getConfiguredLlmSummary(): ProviderConfig {
  const anthropic = getClaudeConfig();
  if (anthropic) {
    return {
      provider: anthropic.provider,
      model: anthropic.model,
      mode: "llm",
    };
  }

  const compatible = getOpenAiCompatibleConfig();
  if (compatible?.apiKey) {
    return {
      provider: compatible.provider,
      model: compatible.model,
      mode: "llm",
    };
  }

  return getLlmFallbackMeta();
}

export async function generateGuideReply(
  options: GenerateGuideReplyOptions,
): Promise<LlmResult> {
  try {
    const claudeResult = await requestClaude(options);
    if (claudeResult) {
      return claudeResult;
    }

    const compatibleResult = await requestOpenAiCompatible(options);
    if (compatibleResult) {
      return compatibleResult;
    }
  } catch {
    // If the upstream provider is misconfigured or temporarily unavailable,
    // the application continues with the deterministic fallback path.
  }

  return {
    reply: options.fallbackReply,
    suggestions: options.fallbackSuggestions,
    meta: getLlmFallbackMeta(),
  };
}

export async function* generateGuideReplyStream(
  options: GenerateGuideReplyOptions,
): AsyncGenerator<{ content: string; done: boolean; meta?: LlmRuntimeMeta }> {
  const config = getOpenAiCompatibleConfig();
  if (!config?.apiKey) {
    for (const char of options.fallbackReply) {
      yield { content: char, done: false };
    }
    yield { content: "", done: true, meta: getLlmFallbackMeta() };
    return;
  }

  const isMiMo = config.baseUrl.includes("xiaomimimo.com");

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(isMiMo
          ? { "api-key": config.apiKey }
          : { Authorization: `Bearer ${config.apiKey}` }),
        ...(config.baseUrl.includes("openrouter.ai")
          ? {
              "HTTP-Referer": "https://trae.ai",
              "X-Title": "scenic-guide-ai-avatar",
            }
          : {}),
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.4,
        stream: true,
        messages: [
          {
            role: "system",
            content: options.prompt,
          },
          {
            role: "user",
            content: [
              `用户问题：${options.input}`,
              `当前位置：${options.context.currentLocation ?? "未知"}`,
              `偏好：${options.context.interests?.join("、") || "暂无"}`,
              options.routePlan
                ? `推荐路线：${options.routePlan.stops.map((item) => item.name).join(" -> ")}`
                : "当前未生成路线",
              `请用自然口语化语言回答，不要输出JSON格式。`,
            ].join("\n"),
          },
        ],
      }),
    });

    if (!response.ok || !response.body) {
      for (const char of options.fallbackReply) {
        yield { content: char, done: false };
      }
      yield {
        content: "",
        done: true,
        meta: getLlmFallbackMeta(),
      };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data: ")) continue;
        const data = trimmed.slice(6);
        if (data === "[DONE]") continue;

        try {
          const parsed = JSON.parse(data) as {
            choices?: Array<{
              delta?: { content?: string };
            }>;
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield { content, done: false };
          }
        } catch {
          // skip unparseable chunks
        }
      }
    }

    yield {
      content: "",
      done: true,
      meta: {
        provider: config.provider,
        model: config.model,
        mode: "llm",
      },
    };
  } catch {
    for (const char of options.fallbackReply) {
      yield { content: char, done: false };
    }
    yield { content: "", done: true, meta: getLlmFallbackMeta() };
  }
}
