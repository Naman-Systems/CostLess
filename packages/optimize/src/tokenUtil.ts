import type { NormalizedRequest, OptCtx } from "./types.js";

export function countReqTokens(req: NormalizedRequest, ctx: OptCtx): number {
  let total = 0;
  for (const m of req.messages) {
    for (const c of m.content) {
      if (c.type === "text" && c.text) total += ctx.countTokens(c.text, req.model);
    }
  }
  return total;
}
