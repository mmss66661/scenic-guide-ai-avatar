import { getSupabaseServerClient, isSupabaseEnabled } from "@/lib/db/supabase";
import { lingShanKnowledge, scenicName } from "@/text/ling-shan-knowledge";

import type { RetrievedChunk, ScenicKnowledgeEntry } from "@/lib/types";
import { normalizeText } from "@/lib/utils";

type SearchKnowledgeRow = {
  id: string;
  scenic_spot_name: string | null;
  title: string;
  category: RetrievedChunk["category"];
  content: string;
  source: string;
  score: number;
};

function scoreEntry(query: string, entry: ScenicKnowledgeEntry) {
  const normalizedQuery = normalizeText(query);
  const candidate = normalizeText(
    `${entry.title} ${entry.content} ${entry.tags.join(" ")}`,
  );

  if (!normalizedQuery) {
    return 0;
  }

  let score = 0;

  for (const token of entry.tags) {
    if (candidate.includes(normalizeText(token)) && normalizedQuery.includes(normalizeText(token))) {
      score += 3;
    }
  }

  if (candidate.includes(normalizedQuery)) {
    score += 5;
  }

  for (const char of normalizedQuery) {
    if (candidate.includes(char)) {
      score += 0.2;
    }
  }

  return Number(score.toFixed(2));
}

export async function retrieveKnowledge(query: string, topK = 4) {
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseServerClient();

    if (supabase) {
      const { data, error } = await supabase.rpc("search_knowledge_chunks", {
        query_text: query,
        limit_count: topK,
      });

      if (!error && data?.length) {
        const rows = data as SearchKnowledgeRow[];
        return {
          scenicName,
          chunks: rows.map((item) => ({
            id: item.id,
            title: item.title,
            content: item.content,
            category: item.category,
            source: item.source,
            score: item.score,
          })) satisfies RetrievedChunk[],
          mode: "supabase",
        };
      }
    }
  }

  const results = lingShanKnowledge
    .map((entry) => ({
      id: entry.id,
      title: entry.title,
      content: entry.content,
      category: entry.category,
      source: entry.source,
      score: scoreEntry(query, entry),
    }))
    .filter((entry) => entry.score > 0.8)
    .sort((left, right) => right.score - left.score)
    .slice(0, topK) satisfies RetrievedChunk[];

  return {
    scenicName,
    chunks: results,
    mode: "local-demo",
  };
}
