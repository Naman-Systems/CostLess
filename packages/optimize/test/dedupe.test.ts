import { describe, expect, it } from "vitest";
import { dedupeOptimizer } from "../src/transforms/dedupe.js";
import { ctx, msg, req } from "./helpers.js";

const bigBlob = "x".repeat(250);

describe("dedupe", () => {
  it("collapses an exact-duplicate block repeated across turns", async () => {
    const r = req([
      msg("system", "system prompt"),
      msg("user", bigBlob),
      msg("assistant", "ok noted"),
      msg("user", bigBlob), // repeated pasted context
      msg("assistant", "got it"),
      msg("user", "final unrelated question"),
    ]);
    const c = ctx();
    expect(dedupeOptimizer.canApply(r, c.policy)).toBe(true);
    const result = await dedupeOptimizer.apply(r, c);
    expect(result.applied).toBe(true);
    expect(result.request.messages[1].content[0].text).toBe(bigBlob);
    expect(result.request.messages[3].content[0].text).toContain("duplicate content omitted");
  });

  it("never touches the latest user turn even if it duplicates earlier content", async () => {
    const r = req([msg("user", bigBlob, {}), msg("assistant", "ok"), msg("user", bigBlob)]);
    const c = ctx();
    const result = await dedupeOptimizer.apply(r, c);
    // last message is the latest user turn — must stay intact
    expect(result.request.messages[2].content[0].text).toBe(bigBlob);
  });

  it("never touches pinned messages", async () => {
    const r = req([
      msg("user", bigBlob, { pinned: true }),
      msg("assistant", "ok"),
      msg("assistant", bigBlob),
      msg("user", "final question"),
    ]);
    const c = ctx();
    const result = await dedupeOptimizer.apply(r, c);
    expect(result.request.messages[0].content[0].text).toBe(bigBlob);
  });

  it("does not apply when there is nothing to dedupe", () => {
    const r = req([msg("user", "short"), msg("assistant", "also short")]);
    expect(dedupeOptimizer.canApply(r, ctx().policy)).toBe(false);
  });
});
