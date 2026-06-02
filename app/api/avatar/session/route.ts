import { z } from "zod";

import { getAvatarSessionPayload } from "@/lib/avatar/session";

const requestSchema = z.object({
  scene: z.string().optional(),
  language: z.enum(["zh", "en", "ja"]).optional(),
});

export async function GET() {
  return Response.json(getAvatarSessionPayload());
}

export async function POST(request: Request) {
  try {
    const payload = requestSchema.parse(await request.json());
    const session = getAvatarSessionPayload();

    return Response.json({
      ...session,
      requestedScene: payload.scene ?? "default-guide",
      language: payload.language ?? "zh",
    });
  } catch {
    return Response.json(
      {
        error: "数字人会话参数不合法",
      },
      { status: 400 },
    );
  }
}
