import { describe, expect, it } from "vitest";
import { parseAnthropicRequest } from "../src/anthropic/parse.js";
import { serializeAnthropicRequest } from "../src/anthropic/serialize.js";
import type { AnthropicRequest } from "../src/anthropic/types.js";

describe("anthropic adapter", () => {
  it("round-trips system + messages", () => {
    const body: AnthropicRequest = {
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      system: "You are helpful.",
      messages: [{ role: "user", content: "hi there" }],
    };
    const normalized = parseAnthropicRequest(body, "req_1");
    expect(normalized.messages[0].role).toBe("system");
    const out = serializeAnthropicRequest(normalized);
    expect(out.system).toEqual([{ type: "text", text: "You are helpful." }]);
    // plain-string content is reconstructed as block form — still valid Anthropic wire format
    expect(out.messages).toEqual([{ role: "user", content: [{ type: "text", text: "hi there" }] }]);
  });

  it("preserves tool_use / tool_result blocks byte-for-byte", () => {
    const body: AnthropicRequest = {
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      messages: [
        { role: "user", content: "what's the weather?" },
        {
          role: "assistant",
          content: [{ type: "tool_use", id: "toolu_1", name: "get_weather", input: { city: "sf" } }],
        },
        {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "72F and sunny" }],
        },
      ],
    };
    const normalized = parseAnthropicRequest(body, "req_2");
    const out = serializeAnthropicRequest(normalized);
    expect(out.messages[1]).toEqual(body.messages[1]);
    expect(out.messages[2]).toEqual(body.messages[2]);
  });

  it("preserves tool schemas byte-for-byte", () => {
    const body: AnthropicRequest = {
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      messages: [{ role: "user", content: "hi" }],
      tools: [{ name: "lookup", description: "look things up", input_schema: { type: "object" } }],
    };
    const normalized = parseAnthropicRequest(body, "req_3");
    const out = serializeAnthropicRequest(normalized);
    expect(out.tools).toEqual(body.tools);
  });

  it("handles requests with no system prompt", () => {
    const body: AnthropicRequest = {
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      messages: [{ role: "user", content: "hi" }],
    };
    const normalized = parseAnthropicRequest(body, "req_4");
    expect(normalized.messages.some((m) => m.role === "system")).toBe(false);
    const out = serializeAnthropicRequest(normalized);
    expect(out.system).toBeUndefined();
  });
});
