import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const { recordOutcome } = await createJiti(import.meta.url).import("../src/study/learning-state.ts");

test("understanding is self-reported, not independently tested", () => {
  assert.deepEqual(recordOutcome("understood"), { status: "understood", verification: "self-reported" });
});
test("pending questions remain unverified", () => {
  assert.deepEqual(recordOutcome("pending"), { status: "pending", verification: "unverified" });
});
test("closing a conversation cannot imply an outcome", () => {
  assert.throws(() => recordOutcome("closed"), /explicit/);
});
