export type LearningOutcome = "understood" | "pending";

export function recordOutcome(outcome: LearningOutcome) {
  switch (outcome) {
    case "understood":
      return { status: outcome, verification: "self-reported" } as const;
    case "pending":
      return { status: outcome, verification: "unverified" } as const;
    default:
      throw new Error("An explicit learning outcome is required");
  }
}
