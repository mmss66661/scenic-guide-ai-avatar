import { getSupabaseServerClient, isSupabaseEnabled } from "@/lib/db/supabase";

import type { ChatMessage, RoutePlan, UserContext } from "@/lib/types";

export async function persistConversation(params: {
  sessionId: string;
  input: string;
  reply: string;
  citations: Array<{ id: string; title: string }>;
  updatedContext: UserContext;
  routePlan?: RoutePlan;
}) {
  if (!isSupabaseEnabled()) {
    return { persisted: false };
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return { persisted: false };
  }

  const { sessionId, input, reply, citations, updatedContext, routePlan } = params;

  await supabase.from("user_sessions").upsert(
    {
      session_token: sessionId,
      language: updatedContext.language ?? "zh",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "session_token" },
  );

  await supabase.from("user_memories").upsert(
    {
      session_token: sessionId,
      current_location: updatedContext.currentLocation ?? null,
      visited_spots: updatedContext.visitedSpots ?? [],
      interests: updatedContext.interests ?? [],
      time_budget_minutes: updatedContext.timeBudgetMinutes ?? 120,
      companions: updatedContext.companions ?? "solo",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "session_token" },
  );

  const chatRows: Array<Pick<ChatMessage, "role" | "content"> & { session_token: string; citations?: unknown }> = [
    {
      session_token: sessionId,
      role: "user",
      content: input,
    },
    {
      session_token: sessionId,
      role: "assistant",
      content: reply,
      citations,
    },
  ];

  await supabase.from("chat_messages").insert(chatRows);

  if (routePlan) {
    await supabase.from("route_plans").insert({
      session_token: sessionId,
      title: routePlan.title,
      estimated_minutes: routePlan.estimatedMinutes,
      intensity: routePlan.intensity,
      stops: routePlan.stops,
      reason: routePlan.reason,
      tips: routePlan.tips,
    });
  }

  return { persisted: true };
}

export async function persistConversationStream(
  sessionId: string,
  input: string,
  reply: string,
  citations: Array<{ id: string; title: string }>,
  context: UserContext,
  routePlan: RoutePlan | null,
) {
  await persistConversation({
    sessionId,
    input,
    reply,
    citations,
    updatedContext: context,
    routePlan: routePlan ?? undefined,
  });
}
