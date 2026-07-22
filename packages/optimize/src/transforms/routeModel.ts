import type { NormalizedRequest, OptCtx, OptResult, Optimizer } from "../types.js";

const TRIVIAL_TOKEN_CEILING = 200;

function looksTrivial(req: NormalizedRequest, ctx: OptCtx): boolean {
  if (req.tools && req.tools.length > 0) return false;
  const totalTokens = req.messages
    .flatMap((m) => m.content)
    .filter((c) => c.type === "text" && c.text)
    .reduce((sum, c) => sum + ctx.countTokens(c.text ?? "", req.model), 0);
  return totalTokens <= TRIVIAL_TOKEN_CEILING;
}

export const routeModelOptimizer: Optimizer = {
  id: "route-model",
  level: "aggressive",

  // Off by default per PRD 6.2 — premium models untouched unless the policy opts in.
  canApply(req, policy) {
    if (!policy.allowModelRouting || !policy.cheapModel) return false;
    return req.model !== policy.cheapModel;
  },

  async apply(req: NormalizedRequest, ctx: OptCtx): Promise<OptResult> {
    const before = ctx.countTokens(
      req.messages.flatMap((m) => m.content.map((c) => c.text ?? "")).join(""),
      req.model
    );

    if (!looksTrivial(req, ctx) || !ctx.policy.cheapModel) {
      return { applied: false, request: req, tokensBefore: before, tokensAfter: before };
    }

    const request: NormalizedRequest = { ...req, model: ctx.policy.cheapModel };

    return {
      applied: true,
      request,
      diff: `routed trivial request from ${req.model} to ${ctx.policy.cheapModel}`,
      tokensBefore: before,
      tokensAfter: before, // routing changes cost per token, not token count
    };
  },
};
