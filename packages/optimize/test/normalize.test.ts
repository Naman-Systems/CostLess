import { describe, expect, it } from "vitest";
import { normalizeOptimizer } from "../src/transforms/normalize.js";
import { ctx, msg, req } from "./helpers.js";

describe("normalize", () => {
  it("collapses excess whitespace in plain text", async () => {
    const r = req([msg("user", "hello    there\n\n\n\nfriend")]);
    const c = ctx();
    expect(normalizeOptimizer.canApply(r, c.policy)).toBe(true);
    const result = await normalizeOptimizer.apply(r, c);
    expect(result.applied).toBe(true);
    expect(result.request.messages[0].content[0].text).toBe("hello there\n\nfriend");
    expect(result.tokensAfter).toBeLessThan(result.tokensBefore);
  });

  it("removes duplicate system messages, keeping the first", async () => {
    const r = req([
      msg("system", "You are a helpful assistant."),
      msg("system", "You are a helpful assistant."),
      msg("user", "hi"),
    ]);
    const c = ctx();
    const result = await normalizeOptimizer.apply(r, c);
    const systemMsgs = result.request.messages.filter((m) => m.role === "system");
    expect(systemMsgs).toHaveLength(1);
  });

  it("never touches fenced code content", async () => {
    const code = "```js\nconst   x   =   1;\n```";
    const r = req([msg("user", code)]);
    const c = ctx();
    const result = await normalizeOptimizer.apply(r, c);
    expect(result.request.messages[0].content[0].text).toBe(code);
  });

  it("does not apply when nothing needs normalizing", () => {
    const r = req([msg("user", "clean text already")]);
    expect(normalizeOptimizer.canApply(r, ctx().policy)).toBe(false);
  });
});
