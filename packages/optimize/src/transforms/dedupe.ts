import type { NormalizedRequest, OptCtx, OptResult, Optimizer } from "../types.js";
import { isVerbatimGuarded } from "../guards.js";
import { countReqTokens } from "../tokenUtil.js";

const MIN_DEDUPE_LEN = 200;

function isLatestUserMessage(req: NormalizedRequest, index: number): boolean {
  for (let i = req.messages.length - 1; i >= 0; i--) {
    if (req.messages[i].role === "user") return i === index;
  }
  return false;
}

function findDuplicateBlocks(req: NormalizedRequest): Set<string> {
  const seen = new Map<string, number>();
  const dupTexts = new Set<string>();
  req.messages.forEach((m) => {
    m.content.forEach((c) => {
      if (c.type !== "text" || !c.text || c.text.length < MIN_DEDUPE_LEN) return;
      const count = (seen.get(c.text) ?? 0) + 1;
      seen.set(c.text, count);
      if (count > 1) dupTexts.add(c.text);
    });
  });
  return dupTexts;
}

export const dedupeOptimizer: Optimizer = {
  id: "dedupe",
  level: "balanced",

  canApply(req) {
    return findDuplicateBlocks(req).size > 0;
  },

  async apply(req: NormalizedRequest, ctx: OptCtx): Promise<OptResult> {
    const before = countReqTokens(req, ctx);
    const dupTexts = findDuplicateBlocks(req);
    const seenOnce = new Set<string>();

    const messages = req.messages.map((m, mi) => {
      if (m.pinned || isLatestUserMessage(req, mi)) return m;
      return {
        ...m,
        content: m.content.map((block) => {
          if (isVerbatimGuarded(block, ctx.policy)) return block;
          if (block.type !== "text" || !block.text) return block;
          if (!dupTexts.has(block.text)) return block;
          if (!seenOnce.has(block.text)) {
            seenOnce.add(block.text);
            return block;
          }
          return { ...block, text: "[duplicate content omitted — see earlier message]" };
        }),
      };
    });

    const request: NormalizedRequest = { ...req, messages };
    const after = countReqTokens(request, ctx);

    return {
      applied: true,
      request,
      diff: `collapsed ${dupTexts.size} repeated content block(s) to their first occurrence`,
      tokensBefore: before,
      tokensAfter: after,
    };
  },
};
