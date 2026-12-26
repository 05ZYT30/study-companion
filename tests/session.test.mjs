import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";
const { markLearning } = await createJiti(import.meta.url).import("../src/study/session.ts");
test("bind the learning decision to the selected branch and session", () => {
  const messages = [
    { id: 1, role: "user", content: "Why?" },
    { id: 2, role: "assistant", content: "Explanation" },
    { id: 3, role: "assistant", content: "Other", cancelled: true },
  ];
  assert.equal(markLearning(7, messages, "understood", 2).messageId, 2);
  assert.equal(markLearning(8, messages, "pending", 1).sessionId, 8);
  assert.equal(markLearning(7, messages, "understood", 1), null);
  assert.equal(markLearning(7, messages, "understood", 3), null);
  assert.equal(markLearning(7, messages, "pending", 9), null);
});
