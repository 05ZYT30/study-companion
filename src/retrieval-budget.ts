export const NOTE_TOOL = "RetrieveKnowledgeEvidence";
export type RetrievalMode = "quick" | "auto" | "deep";

export function noteBudget(mode: string, customCalls: unknown, mobile: boolean) {
  const depth: RetrievalMode = mode === "quick" || mode === "deep" ? mode : "auto";
  const [calls, rounds, characters] = {
    quick: [2, 3, mobile ? 8000 : 12000],
    auto: [12, 10, mobile ? 16000 : 28000],
    deep: [20, 16, mobile ? 32000 : 56000],
  }[depth];
  const override = Number(customCalls);
  const custom = Number.isInteger(override) && override >= 1 && override <= 24;
  return { depth, calls: custom ? override : calls,
    rounds: custom ? Math.max(3, override) : rounds, characters };
}

// The provider may not advertise the context window. Keep device defaults
// unless the user supplied a window for this model. Reserve output and schema space.
export function evidenceLimit(base: number, windowTokens: number, estimatedInput: number) {
  if (!Number.isSafeInteger(windowTokens) || windowTokens < 4096) return base;
  const reserve = Math.max(2048, Math.ceil(windowTokens / 4));
  const headroom = Math.max(0, windowTokens - estimatedInput - reserve);
  return Math.min(base * 2, headroom);
}
