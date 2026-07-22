import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIMIZERS, runPipeline } from "../src/pipeline.js";
import type { Optimizer } from "../src/types.js";
import { ctx, msg, req } from "./helpers.js";

describe("pipeline", () => {
  it("runs nothing when aggressiveness is off", async () => {
    const r = req([msg("user", "hello   there")]);
    const c = ctx({ aggressiveness: "off" });
    const result = await runPipeline(r, c);
    expect(result.steps).toHaveLength(0);
    expect(result.request).toBe(r);
  });

  it("only runs optimizers at or below the configured level", async () => {
    const r = req([msg("user", "word ".repeat(1000))]);
    const c = ctx({ aggressiveness: "conservative" });
    const result = await runPipeline(r, c);
    const ranIds = result.steps.map((s) => s.id);
    expect(ranIds).not.toContain("compress-context");
    expect(ranIds).not.toContain("route-model");
  });

  it("skips a throwing optimizer and keeps going (per-step fail-open)", async () => {
    const r = req([msg("user", "hello   there")]);
    const c = ctx({ aggressiveness: "aggressive" });

    const boom: Optimizer = {
      id: "boom",
      level: "conservative",
      canApply: () => true,
      apply: async () => {
        throw new Error("kaboom");
      },
    };

    const result = await runPipeline(r, c, [boom, ...DEFAULT_OPTIMIZERS]);
    const boomStep = result.steps.find((s) => s.id === "boom");
    expect(boomStep?.applied).toBe(false);
    expect(boomStep?.error).toBe("kaboom");
    // normalize still ran afterwards
    expect(result.steps.some((s) => s.id === "normalize" && s.applied)).toBe(true);
  });

  it("never drops the request itself even if every optimizer throws", async () => {
    const r = req([msg("user", "hello")]);
    const c = ctx({ aggressiveness: "aggressive" });
    const boom: Optimizer = {
      id: "boom",
      level: "conservative",
      canApply: () => true,
      apply: async () => {
        throw new Error("nope");
      },
    };
    const result = await runPipeline(r, c, [boom]);
    expect(result.request).toBe(r);
  });

  it("respects an explicit enabledOptimizers allow-list", async () => {
    const r = req([msg("user", "hello   there")]);
    const c = ctx({ aggressiveness: "aggressive", enabledOptimizers: ["normalize"] });
    const result = await runPipeline(r, c);
    expect(result.steps.map((s) => s.id)).toEqual(["normalize"]);
  });

  it("respects verbatim guards end to end for a code+tool conversation", async () => {
    const code = "```py\n" + "def f(x):\n    return x\n".repeat(100) + "```";
    const r = req([
      msg("system", "system prompt"),
      msg("user", code),
      { role: "assistant", content: [{ type: "tool_use", raw: { name: "run" } }] },
      msg("user", "what did that return?"),
    ]);
    const c = ctx({ aggressiveness: "aggressive" });
    const result = await runPipeline(r, c);
    const codeMsg = result.request.messages.find((m) => m.content.some((b) => b.text === code));
    expect(codeMsg).toBeDefined();
    const toolMsg = result.request.messages.find((m) => m.content.some((b) => b.type === "tool_use"));
    expect(toolMsg).toBeDefined();
  });
});
