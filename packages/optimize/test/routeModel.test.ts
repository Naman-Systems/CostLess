import { describe, expect, it } from "vitest";
import { routeModelOptimizer } from "../src/transforms/routeModel.js";
import { ctx, msg, req } from "./helpers.js";

describe("route-model", () => {
  it("is off by default even for trivial requests", () => {
    const r = req([msg("user", "hi")]);
    expect(routeModelOptimizer.canApply(r, ctx().policy)).toBe(false);
  });

  it("routes a trivial request to the cheap model when explicitly enabled", async () => {
    const r = req([msg("user", "hi")]);
    const c = ctx({ allowModelRouting: true, cheapModel: "gpt-4o-mini" });
    expect(routeModelOptimizer.canApply(r, c.policy)).toBe(true);
    const result = await routeModelOptimizer.apply(r, c);
    expect(result.applied).toBe(true);
    expect(result.request.model).toBe("gpt-4o-mini");
  });

  it("does not route requests carrying tool schemas", () => {
    const r = req([msg("user", "hi")], { tools: [{ name: "lookup", parameters: {} }] });
    const c = ctx({ allowModelRouting: true, cheapModel: "gpt-4o-mini" });
    // canApply still true (gated at the trivial-check inside apply), so verify apply no-ops instead
    return routeModelOptimizer.apply(r, c).then((result) => {
      expect(result.applied).toBe(false);
    });
  });

  it("does not route large/non-trivial requests", async () => {
    const r = req([msg("user", "word ".repeat(500))]);
    const c = ctx({ allowModelRouting: true, cheapModel: "gpt-4o-mini" });
    const result = await routeModelOptimizer.apply(r, c);
    expect(result.applied).toBe(false);
  });
});
