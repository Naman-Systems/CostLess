import type { NormalizedRequest, NormMessage, OptCtx, OptResult, Optimizer, Policy } from "../types.js";
import { isVerbatimGuarded } from "../guards.js";
import { countReqTokens } from "../tokenUtil.js";

/** Index of the turn (contiguous user+assistant exchange) each message belongs to. */
function turnIndices(messages: NormMessage[]): number[] {
  let turn = -1;
  return messages.map((m) => {
    if (m.role === "user") turn += 1;
    return Math.max(turn, 0);
  });
}

function keepWindow(policy: Policy): number {
  return policy.historyKeepTurns ?? 4;
}

function droppableCount(req: NormalizedRequest, policy: Policy): number {
  const turns = turnIndices(req.messages);
  const maxTurn = turns.length ? Math.max(...turns) : 0;
  const cutoff = maxTurn - keepWindow(policy) + 1;
  let count = 0;
  req.messages.forEach((m, i) => {
    if (m.role === "system" || m.pinned) return;
    if (turns[i] >= cutoff) return;
    // Never drop a message carrying verbatim-guarded (tool/code) content.
    if (m.content.some((c) => isVerbatimGuarded(c, policy))) return;
    count += 1;
  });
  return count;
}

export const pruneHistoryOptimizer: Optimizer = {
  id: "prune-history",
  level: "balanced",

  canApply(req, policy) {
    return droppableCount(req, policy) > 0;
  },

  async apply(req: NormalizedRequest, ctx: OptCtx): Promise<OptResult> {
    const before = countReqTokens(req, ctx);
    const turns = turnIndices(req.messages);
    const maxTurn = turns.length ? Math.max(...turns) : 0;
    const cutoff = maxTurn - keepWindow(ctx.policy) + 1;

    let dropped = 0;
    const messages = req.messages.filter((m, i) => {
      if (m.role === "system" || m.pinned) return true;
      if (turns[i] >= cutoff) return true;
      if (m.content.some((c) => isVerbatimGuarded(c, ctx.policy))) return true;
      dropped += 1;
      return false;
    });

    const request: NormalizedRequest = { ...req, messages };
    const after = countReqTokens(request, ctx);

    return {
      applied: dropped > 0,
      request,
      diff: `dropped ${dropped} older turn message(s) beyond the last ${keepWindow(ctx.policy)} turns`,
      tokensBefore: before,
      tokensAfter: after,
    };
  },
};
