import { describe, expect, it } from "vitest";
import { parseOpenAIRequest } from "../src/openai/parse.js";
import { serializeOpenAIRequest } from "../src/openai/serialize.js";
import type { OpenAIChatRequest } from "../src/openai/types.js";

describe("openai adapter", () => {
  it("round-trips a plain text conversation unchanged", () => {
    const body: OpenAIChatRequest = {
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are helpful." },
        { role: "user", content: "hi there" },
      ],
      temperature: 0.7,
    };
    const normalized = parseOpenAIRequest(body, "req_1");
    const out = serializeOpenAIRequest(normalized);
    expect(out.messages).toEqual(body.messages);
    expect(out.model).toBe("gpt-4o");
    expect(out.temperature).toBe(0.7);
  });

  it("preserves tool_calls messages byte-for-byte", () => {
    const body: OpenAIChatRequest = {
      model: "gpt-4o",
      messages: [
        { role: "user", content: "what's the weather in sf?" },
        {
          role: "assistant",
          content: null,
          tool_calls: [
            { id: "call_1", type: "function", function: { name: "get_weather", arguments: '{"city":"sf"}' } },
          ],
        },
        { role: "tool", tool_call_id: "call_1", content: "72F and sunny" },
      ],
    };
    const normalized = parseOpenAIRequest(body, "req_2");
    const out = serializeOpenAIRequest(normalized);
    expect(out.messages[1]).toEqual(body.messages[1]);
    expect(out.messages[2]).toEqual(body.messages[2]);
  });

  it("preserves tool schemas byte-for-byte", () => {
    const body: OpenAIChatRequest = {
      model: "gpt-4o",
      messages: [{ role: "user", content: "hi" }],
      tools: [
        { type: "function", function: { name: "lookup", description: "look things up", parameters: { type: "object" } } },
      ],
    };
    const normalized = parseOpenAIRequest(body, "req_3");
    const out = serializeOpenAIRequest(normalized);
    expect(out.tools).toEqual(body.tools);
  });

  it("preserves unrelated top-level fields like top_p", () => {
    const body: OpenAIChatRequest = {
      model: "gpt-4o",
      messages: [{ role: "user", content: "hi" }],
      top_p: 0.9,
      user: "abc123",
    };
    const normalized = parseOpenAIRequest(body, "req_4");
    const out = serializeOpenAIRequest(normalized);
    expect(out.top_p).toBe(0.9);
    expect(out.user).toBe("abc123");
  });
});
