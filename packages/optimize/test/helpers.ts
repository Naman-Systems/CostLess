import type { ContentBlock, NormalizedRequest, NormMessage, OptCtx, Policy } from "../src/types.js";
import { DEFAULT_POLICY } from "../src/types.js";

export function text(t: string): ContentBlock {
  return { type: "text", text: t };
}

export function msg(role: NormMessage["role"], t: string, extra: Partial<NormMessage> = {}): NormMessage {
  return { role, content: [text(t)], ...extra };
}

export function req(messages: NormMessage[], overrides: Partial<NormalizedRequest> = {}): NormalizedRequest {
  return {
    provider: "openai",
    model: "gpt-4o",
    messages,
    stream: false,
    raw: {},
    meta: { requestId: "test-req" },
    ...overrides,
  };
}

// Cheap deterministic "tokenizer" for tests: ~1 token per 4 chars.
export function fakeCountTokens(t: string): number {
  return Math.ceil(t.length / 4);
}

export function ctx(policyOverrides: Partial<Policy> = {}): OptCtx {
  return {
    policy: { ...DEFAULT_POLICY, ...policyOverrides },
    countTokens: (t) => fakeCountTokens(t),
  };
}
