import type { NormalizedRequest, OptCtx, Optimizer, PipelineResult, PipelineStepRecord } from "./types.js";
import { normalizeOptimizer } from "./transforms/normalize.js";
import { dedupeOptimizer } from "./transforms/dedupe.js";
import { pruneHistoryOptimizer } from "./transforms/pruneHistory.js";
import { compressContextOptimizer } from "./transforms/compressContext.js";
import { routeModelOptimizer } from "./transforms/routeModel.js";
import { countReqTokens } from "./tokenUtil.js";

const LEVEL_RANK = { off: 0, conservative: 1, balanced: 2, aggressive: 3 } as const;

// Ordered per TRD §4: normalize → dedupe → prune history → compress → route.
export const DEFAULT_OPTIMIZERS: Optimizer[] = [
  normalizeOptimizer,
  dedupeOptimizer,
  pruneHistoryOptimizer,
  compressContextOptimizer,
  routeModelOptimizer,
];

function isEnabled(optimizer: Optimizer, ctx: OptCtx): boolean {
  if (ctx.policy.aggressiveness === "off") return false;
  if (LEVEL_RANK[optimizer.level] > LEVEL_RANK[ctx.policy.aggressiveness]) return false;
  if (ctx.policy.enabledOptimizers && !ctx.policy.enabledOptimizers.includes(optimizer.id)) {
    return false;
  }
  return true;
}

/**
 * Runs the guarded transform chain over a request. Each step is isolated:
 * if a transform throws, that step is skipped (not applied) and the
 * pipeline continues with the request as it stood before that step.
 * This function itself never throws — the caller (proxy) still wraps the
 * whole call for full fail-open, but the pipeline degrades gracefully on
 * its own first.
 */
export async function runPipeline(
  req: NormalizedRequest,
  ctx: OptCtx,
  optimizers: Optimizer[] = DEFAULT_OPTIMIZERS
): Promise<PipelineResult> {
  const tokensBefore = countReqTokens(req, ctx);
  let current = req;
  const steps: PipelineStepRecord[] = [];

  for (const optimizer of optimizers) {
    if (!isEnabled(optimizer, ctx)) continue;

    try {
      if (!optimizer.canApply(current, ctx.policy)) continue;

      const result = await optimizer.apply(current, ctx);
      steps.push({
        id: optimizer.id,
        applied: result.applied,
        tokensBefore: result.tokensBefore,
        tokensAfter: result.tokensAfter,
        diff: result.diff,
      });
      if (result.applied) current = result.request;
    } catch (err) {
      steps.push({
        id: optimizer.id,
        applied: false,
        tokensBefore: 0,
        tokensAfter: 0,
        error: err instanceof Error ? err.message : String(err),
      });
      // Skip this step only — the request as-of the previous step carries forward.
    }
  }

  return {
    request: current,
    steps,
    tokensBefore,
    tokensAfter: countReqTokens(current, ctx),
  };
}
