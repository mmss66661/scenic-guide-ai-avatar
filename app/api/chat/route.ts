import { z } from "zod";

import { orchestrateChat } from "@/lib/chat/orchestrator";
import { persistConversation } from "@/lib/db/chat-memory";

const chatRequestSchema = z.object({
  sessionId: z.string().min(1),
  input: z.string().min(1),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant", "system"]),
      content: z.string(),
      timestamp: z.string().optional(),
    }),
  ),
  userContext: z
    .object({
      scenicName: z.string().optional(),
      language: z.enum(["zh", "en", "ja"]).optional(),
      currentLocation: z.string().optional(),
      visitedSpots: z.array(z.string()).optional(),
      interests: z.array(z.string()).optional(),
      timeBudgetMinutes: z.number().optional(),
      companions: z
        .enum(["solo", "couple", "family", "elderly", "group"])
        .optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const payload = chatRequestSchema.parse(await request.json());
    const response = await orchestrateChat(payload);
    await persistConversation({
      sessionId: payload.sessionId,
      input: payload.input,
      reply: response.reply,
      citations: response.citations.map((item) => ({
        id: item.id,
        title: item.title,
      })),
      updatedContext: response.updatedContext,
      routePlan: response.routePlan,
    });

    return Response.json(response);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        {
          error: "请求参数不合法",
          issues: error.issues,
        },
        { status: 400 },
      );
    }

    return Response.json(
      {
        error: "对话服务暂时不可用",
      },
      { status: 500 },
    );
  }
}
