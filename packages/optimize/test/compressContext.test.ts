import { describe, expect, it, vi } from "vitest";
import { compressContextOptimizer } from "../src/transforms/compressContext.js";
import { ctx, msg, req } from "./helpers.js";

const bigText = "word ".repeat(1000); // ~5000 chars, well over the token floor

describe("compress-context", () => {
  it("skips (fails open) when no summarizer is wired up", async () => {
    const r = req([msg("user", bigText)]);
    const c = ctx({ aggressiveness: "aggressive" });
    const result = await compressContextOptimizer.apply(r, c);
    expect(result.applied).toBe(false);
    expect(result.request).toBe(r);
  });

  it("summarizes large blocks and keeps the result only if it nets savings", async () => {
    const r = req([msg("user", bigText)]);
    const c = ctx({ aggressiveness: "aggressive" });
    c.summarize = vi.fn().mockResolvedValue("a short summary");
    const result = await compressContextOptimizer.apply(r, c);
    expect(result.applied).toBe(true);
    expect(result.request.messages[0].content[0].text).toBe("a short summary");
    expect(result.tokensAfter).toBeLessThan(result.tokensBefore);
  });

  it("discards a summary that doesn't actually save tokens", async () => {
    const r = req([msg("user", bigText)]);
    const c = ctx({ aggressiveness: "aggressive" });
    c.summarize = vi.fn().mockResolvedValue(bigText + bigText); // pathological, bigger than input
    const result = await compressContextOptimizer.apply(r, c);
    expect(result.applied).toBe(false);
    expect(result.request.messages[0].content[0].text).toBe(bigText);
  });

  it("is not enabled below the aggressive level", () => {
    const r = req([msg("user", bigText)]);
    expect(compressContextOptimizer.canApply(r, ctx({ aggressiveness: "balanced" }).policy)).toBe(false);
  });

  it("never sends code blocks to the summarizer", async () => {
    const code = "```js\n" + "const x = 1;\n".repeat(200) + "```";
    const r = req([msg("user", code)]);
    const c = ctx({ aggressiveness: "aggressive" });
    c.summarize = vi.fn().mockResolvedValue("summary");
    const result = await compressContextOptimizer.apply(r, c);
    expect(result.applied).toBe(false);
    expect(c.summarize).not.toHaveBeenCalled();
  });
});
