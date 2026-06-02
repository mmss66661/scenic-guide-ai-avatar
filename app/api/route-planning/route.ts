import { z } from "zod";

import { generateRouteOptions } from "@/lib/planning/route-planner";

const requestSchema = z.object({
  sessionId: z.string().min(1),
  currentLocation: z.string().optional(),
  interests: z.array(z.string()).optional(),
  timeBudgetMinutes: z.number().min(30).max(720),
  companions: z
    .enum(["solo", "couple", "family", "elderly", "group"])
    .optional(),
  visitedSpots: z.array(z.string()).optional(),
});

export async function POST(request: Request) {
  try {
    const payload = requestSchema.parse(await request.json());
    const result = generateRouteOptions(payload);

    return Response.json({
      options: result.options,
      defaultIndex: result.defaultIndex,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: "路线规划参数不合法", issues: error.issues },
        { status: 400 },
      );
    }

    return Response.json(
      { error: "路线规划服务暂时不可用" },
      { status: 500 },
    );
  }
}