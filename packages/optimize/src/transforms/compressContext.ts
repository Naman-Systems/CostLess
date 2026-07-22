import type { NormalizedRequest, OptCtx, OptResult, Optimizer } from "../types.js";
import { isVerbatimGuarded } from "../guards.js";
import { countReqTokens } from "../tokenUtil.js";

function compressibleBlocks(req: NormalizedRequest, ctx: OptCtx) {
  const minTokens = ctx.policy.compressMinTokens ?? 800;
  const targets: Array<{ mi: number; ci: number; text: string; tokens: number }> = [];
  req.messages.forEach((m, mi) => {
    if (m.pinned) return;
    m.content.forEach((c, ci) => {
      if (isVerbatimGuarded(c, ctx.policy) || c.type !== "text" || !c.text) return;
      const tokens = ctx.countTokens(c.text, req.model);
      if (tokens >= minTokens) targets.push({ mi, ci, text: c.text, tokens });
    });
  });
  return targets;
}

export const compressContextOptimizer: Optimizer = {
  id: "compress-context",
  level: "aggressive",

  canApply(req, policy) {
    if (policy.aggressiveness !== "aggressive") return false;
    if ((policy.neverCompressModels ?? []).includes(req.model)) return false;
    return true; // full check (summarizer presence, real targets) happens in apply — skip is fail-open safe there too
  },

  async apply(req: NormalizedRequest, ctx: OptCtx): Promise<OptResult> {
    const before = countReqTokens(req, ctx);

    if (!ctx.summarize) {
      // No summarizer wired up (circuit-broken or not configured) — skip, don't fail.
      return { applied: false, request: req, tokensBefore: before, tokensAfter: before };
    }

    const targets = compressibleBlocks(req, ctx);
    if (targets.length === 0) {
      return { applied: false, request: req, tokensBefore: before, tokensAfter: before };
    }

    const messages = req.messages.map((m) => ({ ...m, content: [...m.content] }));

    let compressedCount = 0;
    for (const t of targets) {
      const maxTokens = Math.max(64, Math.floor(t.tokens * 0.35));
      const summary = await ctx.summarize(t.text, { maxTokens });
      const summaryTokens = ctx.countTokens(summary, req.model);
      // Only keep the compression if it actually nets tokens saved.
      if (summaryTokens < t.tokens) {
        messages[t.mi].content[t.ci] = { type: "text", text: summary };
        compressedCount += 1;
      }
    }

    const request: NormalizedRequest = { ...req, messages };
    const after = countReqTokens(request, ctx);

    return {
      applied: compressedCount > 0,
      request,
      diff: `summarized ${compressedCount} large text block(s) via cheap model`,
      tokensBefore: before,
      tokensAfter: after,
    };
  },
};
