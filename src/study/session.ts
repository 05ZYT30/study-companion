import { recordOutcome, type LearningOutcome } from "./learning-state";

interface Turn {
  id: number | string;
  role: string;
  content: string;
  cancelled?: boolean;
}

export function markLearning(
  sessionId: number | string, messages: Turn[], outcome: LearningOutcome,
  endpoint?: number | string | null,
) {
  const turn = endpoint == null ? messages.at(-1) : messages.find(item => item.id === endpoint);
  if (!turn || turn.cancelled || !turn.content?.trim()) return null;
  if (outcome === "understood" && turn.role !== "assistant") return null;
  return { ...recordOutcome(outcome), sessionId, messageId: turn.id, markedAt: Date.now() };
}
