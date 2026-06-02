import type { RetrievedChunk } from "@/lib/types";
import { z } from "zod";

import { retrieveKnowledge } from "@/lib/rag/retriever";

const requestSchema = z.object({
  query: z.string().min(1),
  topK: z.number().min(1).max(8).optional(),
  language: z.enum(["zh", "en", "ja"]).optional(),
  categories: z.array(z.string()).optional(),
});

export async function POST(request: Request) {
  try {
    const payload = requestSchema.parse(await request.json());
    const result = await retrieveKnowledge(payload.query, payload.topK ?? 4);

    return Response.json({
      query: payload.query,
      scenicName: result.scenicName,
      mode: result.mode,
      chunks: payload.categories?.length
        ? result.chunks.filter((chunk: RetrievedChunk) =>
            payload.categories?.includes(chunk.category),
          )
        : result.chunks,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: "知识检索参数不合法", issues: error.issues },
        { status: 400 },
      );
    }

    return Response.json(
      { error: "知识检索服务暂时不可用" },
      { status: 500 },
    );
  }
}
