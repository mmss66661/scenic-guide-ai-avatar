import { createAvatarDirective } from "@/lib/avatar/provider";
import { generateGuideReply, generateGuideReplyStream } from "@/lib/llm/provider";
import { generateRoutePlan } from "@/lib/planning/route-planner";
import { buildGroundedContextPrompt } from "@/lib/prompts/system-prompt";
import { retrieveKnowledge } from "@/lib/rag/retriever";
import { scenicName } from "@/text/ling-shan-knowledge";

import type { ChatMessage, ChatResponse, UserContext } from "@/lib/types";

type ChatInput = {
  input: string;
  messages: ChatMessage[];
  userContext?: UserContext;
};

function mergeContext(input: string, context: UserContext | undefined) {
  const nextContext: UserContext = {
    scenicName,
    language: context?.language ?? "zh",
    currentLocation: context?.currentLocation,
    visitedSpots: context?.visitedSpots ?? [],
    interests: context?.interests ?? [],
    timeBudgetMinutes: context?.timeBudgetMinutes ?? 120,
    companions: context?.companions ?? "solo",
  };

  const currentLocationMatch = input.match(/我现在在(.+?)(?:[，。,.!！?？]|$)/);
  if (currentLocationMatch?.[1]) {
    nextContext.currentLocation = currentLocationMatch[1].trim();
  }

  if (/英文|英语|English/i.test(input)) {
    nextContext.language = "en";
  }

  if (/日文|日语|Japanese/i.test(input)) {
    nextContext.language = "ja";
  }

  if (/摄影|拍照|打卡/.test(input)) {
    nextContext.interests = Array.from(
      new Set([...(nextContext.interests ?? []), "摄影"]),
    );
  }

  if (/历史|文化|佛教|建筑/.test(input)) {
    nextContext.interests = Array.from(
      new Set([...(nextContext.interests ?? []), "历史"]),
    );
  }

  const budgetMatch = input.match(/(\d+)\s*(小时|分钟)/);
  if (budgetMatch) {
    nextContext.timeBudgetMinutes =
      budgetMatch[2] === "小时"
        ? Number(budgetMatch[1]) * 60
        : Number(budgetMatch[1]);
  }

  return nextContext;
}

function buildReply(
  input: string,
  context: UserContext,
  snippets: Awaited<ReturnType<typeof retrieveKnowledge>>["chunks"],
) {
  const direct = snippets[0];
  const wantsRoute = /路线|安排|怎么玩|顺路|推荐/.test(input);
  const routePlan = wantsRoute ? generateRoutePlan(context) : undefined;

  const intro = direct
    ? `如果你现在想快速了解，最值得先关注的是${direct.title}。${direct.content}`
    : "我暂时没有命中完全对应的资料，但可以先按景区精华和你的游览状态给你保守建议。";

  const nextStep = routePlan
    ? `你接下来可以按"${routePlan.stops.map((stop) => stop.name).join(" -> ")}"来走，节奏会比较顺。`
    : context.currentLocation
      ? `你现在在${context.currentLocation}，如果愿意，我可以直接帮你接着规划下一站。`
      : "如果你告诉我当前在哪个景点、还剩多少时间，我能把建议细化到下一站。";

  const reply = wantsRoute
    ? [
        `适合你的路线：${routePlan?.title}`,
        `推荐顺序：${routePlan?.stops.map((stop) => stop.name).join(" -> ")}`,
        `预计总时长：${routePlan?.estimatedMinutes} 分钟`,
        `这样安排的原因：${routePlan?.reason}`,
        `温馨提示：${routePlan?.tips[0]}`,
      ].join("\n")
    : `${intro}\n\n${nextStep}`;

  return {
    reply,
    routePlan,
    suggestions: [
      "我现在在九龙灌浴，下一站去哪",
      "帮我规划 2 小时路线",
      "请介绍灵山大佛的亮点",
    ],
  };
}

export async function orchestrateChat({
  input,
  messages,
  userContext,
}: ChatInput): Promise<ChatResponse> {
  const context = mergeContext(input, userContext);
  const retrieval = await retrieveKnowledge(
    `${input}\n${messages.slice(-3).map((item) => item.content).join("\n")}`,
    4,
  );

  const groundedPrompt = buildGroundedContextPrompt({
    scenicName,
    context,
    retrievedChunks: retrieval.chunks,
  });

  const fallback = buildReply(
    input,
    context,
    retrieval.chunks,
  );

  const llmResult = await generateGuideReply({
    input,
    context,
    prompt: groundedPrompt,
    citations: retrieval.chunks,
    routePlan: fallback.routePlan,
    fallbackReply: fallback.reply,
    fallbackSuggestions: fallback.suggestions,
  });

  return {
    reply: llmResult.reply,
    locale: context.language ?? "zh",
    summary: retrieval.chunks[0]?.title,
    suggestions: llmResult.suggestions,
    routePlan: fallback.routePlan,
    citations: retrieval.chunks,
    updatedContext: context,
    avatarDirective: createAvatarDirective(input, llmResult.reply),
    runtimeMeta: {
      llm: llmResult.meta,
      avatar: {
        provider: process.env.HEYGEN_API_KEY && process.env.HEYGEN_AVATAR_ID
          ? "heygen"
          : process.env.MINIMAX_API_KEY
            ? "minimax"
            : "mock",
        ready: Boolean(
          (process.env.HEYGEN_API_KEY && process.env.HEYGEN_AVATAR_ID) ||
            process.env.MINIMAX_API_KEY,
        ),
        mode:
          (process.env.HEYGEN_API_KEY && process.env.HEYGEN_AVATAR_ID) ||
          process.env.MINIMAX_API_KEY
            ? "platform"
            : "local-demo",
      },
    },
  };
}

export async function orchestrateChatStream({
  input,
  messages,
  userContext,
}: ChatInput) {
  const context = mergeContext(input, userContext);
  const retrieval = await retrieveKnowledge(
    `${input}\n${messages.slice(-3).map((item) => item.content).join("\n")}`,
    4,
  );

  const groundedPrompt = buildGroundedContextPrompt({
    scenicName,
    context,
    retrievedChunks: retrieval.chunks,
  });

  const fallback = buildReply(input, context, retrieval.chunks);

  const stream = generateGuideReplyStream({
    input,
    context,
    prompt: groundedPrompt,
    citations: retrieval.chunks,
    routePlan: fallback.routePlan,
    fallbackReply: fallback.reply,
    fallbackSuggestions: fallback.suggestions,
  });

  return {
    stream,
    context,
    citations: retrieval.chunks,
    routePlan: fallback.routePlan,
    fallbackSuggestions: fallback.suggestions,
  };
}