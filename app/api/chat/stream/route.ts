import { z } from "zod";

import { orchestrateChatStream } from "@/lib/chat/orchestrator";
import { persistConversationStream } from "@/lib/db/chat-memory";
import { createAvatarDirective } from "@/lib/avatar/provider";

const chatStreamRequestSchema = z.object({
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
    const payload = chatStreamRequestSchema.parse(await request.json());
    const { stream, context, citations, routePlan } =
      await orchestrateChatStream(payload);

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        let fullText = "";

        try {
          for await (const chunk of stream) {
            if (chunk.done) {
              const meta = chunk.meta ?? {
                provider: "mock" as const,
                model: "local-grounded-planner",
                mode: "fallback" as const,
              };

              const avatarDirective = createAvatarDirective(
                payload.input,
                fullText,
              );

              const finalChunk = JSON.stringify({
                type: "done",
                meta,
                context,
                citations,
                routePlan,
                avatarDirective,
              });

              controller.enqueue(
                encoder.encode(`data: ${finalChunk}\n\n`),
              );
              controller.close();

              await persistConversationStream(
                payload.sessionId,
                payload.input,
                fullText,
                citations,
                context,
                routePlan ?? null,
              );
              return;
            }

            fullText += chunk.content;
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "text", content: chunk.content })}\n\n`,
              ),
            );
          }
        } catch {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", message: "流式传输中断" })}\n\n`,
            ),
          );
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: "请求参数不合法", issues: error.issues },
        { status: 400 },
      );
    }

    return Response.json(
      { error: "流式对话服务暂时不可用" },
      { status: 500 },
    );
  }
}