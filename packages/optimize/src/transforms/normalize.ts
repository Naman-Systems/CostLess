import type { NormalizedRequest, OptCtx, OptResult, Optimizer } from "../types.js";
import { isVerbatimGuarded } from "../guards.js";
import { countReqTokens } from "../tokenUtil.js";

function collapseWhitespace(text: string): string {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function hasDuplicateSystemMessages(req: NormalizedRequest): boolean {
  const systemTexts = req.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content.map((c) => c.text ?? "").join(""));
  return new Set(systemTexts).size < systemTexts.length;
}

export const normalizeOptimizer: Optimizer = {
  id: "normalize",
  level: "conservative",

  canApply(req) {
    if (hasDuplicateSystemMessages(req)) return true;
    return req.messages.some((m) =>
      m.content.some(
        (c) => c.type === "text" && c.text && /[ \t]{2,}|\n{3,}/.test(c.text)
      )
    );
  },

  async apply(req: NormalizedRequest, ctx: OptCtx): Promise<OptResult> {
    const before = countReqTokens(req, ctx);

    let messages = req.messages;

    // Collapse whitespace in ungated text blocks.
    messages = messages.map((m) => ({
      ...m,
      content: m.content.map((block) => {
        if (isVerbatimGuarded(block, ctx.policy)) return block;
        if (block.type !== "text" || !block.text) return block;
        return { ...block, text: collapseWhitespace(block.text) };
      }),
    }));

    // Dedupe identical system messages, keep only the first.
    const seenSystem = new Set<string>();
    messages = messages.filter((m) => {
      if (m.role !== "system") return true;
      const key = m.content.map((c) => c.text ?? "").join("");
      if (seenSystem.has(key)) return false;
      seenSystem.add(key);
      return true;
    });

    const request: NormalizedRequest = { ...req, messages };
    const after = countReqTokens(request, ctx);

    return {
      applied: true,
      request,
      diff: "collapsed whitespace and removed duplicate system messages",
      tokensBefore: before,
      tokensAfter: after,
    };
  },
};
