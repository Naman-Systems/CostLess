export type Role = "system" | "user" | "assistant" | "tool";

export type ContentBlockType =
  | "text"
  | "code"
  | "tool_use"
  | "tool_result"
  | "image"
  | "other";

/**
 * A single piece of message content. Non-"text" blocks (tool calls, tool
 * results, images, anything we don't understand) carry their provider-native
 * payload in `raw` and are never touched by any transform.
 */
export interface ContentBlock {
  type: ContentBlockType;
  text?: string;
  raw?: unknown;
}

export interface NormMessage {
  role: Role;
  content: ContentBlock[];
  name?: string;
  toolCallId?: string;
  /** Never dropped or altered by pruning/compression. */
  pinned?: boolean;
  /** Original provider-native message, kept for byte-exact re-serialization of tool-bearing messages. */
  raw?: unknown;
}

export interface ToolSchema {
  name: string;
  description?: string;
  parameters: unknown;
  /** Original provider-native tool definition, for byte-exact re-serialization. */
  raw?: unknown;
}

export interface NormalizedRequest {
  provider: "openai" | "anthropic";
  model: string;
  messages: NormMessage[];
  tools?: ToolSchema[];
  stream: boolean;
  temperature?: number;
  maxTokens?: number;
  /** The original, unmodified provider request — the fail-open fallback. */
  raw: unknown;
  meta: {
    requestId: string;
  };
}

export type Aggressiveness = "off" | "conservative" | "balanced" | "aggressive";

export interface Policy {
  aggressiveness: Aggressiveness;
  /** 0-1, how much quality risk is acceptable. Higher = more optimization. */
  qualityTolerance: number;
  /** Explicit optimizer id allow-list; defaults to whatever the level enables. */
  enabledOptimizers?: string[];
  /** Content matching these patterns is never altered by any transform. */
  denyPatterns?: RegExp[];
  neverCompressModels?: string[];
  /** How many trailing user/assistant turn-pairs prune-history keeps. */
  historyKeepTurns?: number;
  /** Text blocks under this many tokens are never sent to compression. */
  compressMinTokens?: number;
  /** Off by default per PRD 6.2 — premium models untouched unless enabled. */
  allowModelRouting: boolean;
  cheapModel?: string;
}

export const DEFAULT_POLICY: Policy = {
  aggressiveness: "balanced",
  qualityTolerance: 0.9,
  historyKeepTurns: 4,
  compressMinTokens: 800,
  allowModelRouting: false,
};

export interface OptCtx {
  policy: Policy;
  /** Injected so the engine stays pure — no tokenizer dependency inside it. */
  countTokens: (text: string, model: string) => number;
  /**
   * Injected cheap-model call for context compression. Optional — if absent,
   * compress-context guards itself off rather than throwing.
   */
  summarize?: (text: string, opts: { maxTokens: number }) => Promise<string>;
}

export interface OptResult {
  applied: boolean;
  request: NormalizedRequest;
  diff?: string;
  tokensBefore: number;
  tokensAfter: number;
}

export interface Optimizer {
  id: string;
  level: Aggressiveness;
  canApply(req: NormalizedRequest, policy: Policy): boolean;
  apply(req: NormalizedRequest, ctx: OptCtx): Promise<OptResult>;
}

export interface PipelineStepRecord {
  id: string;
  applied: boolean;
  tokensBefore: number;
  tokensAfter: number;
  diff?: string;
  error?: string;
}

export interface PipelineResult {
  request: NormalizedRequest;
  steps: PipelineStepRecord[];
  tokensBefore: number;
  tokensAfter: number;
}
