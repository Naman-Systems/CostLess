import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, runPipeline } from "@costless/optimize";
import { parseOpenAIRequest } from "../src/openai/parse.js";
import { serializeOpenAIRequest } from "../src/openai/serialize.js";
import type { OpenAIChatRequest } from "../src/openai/types.js";

// A rough stand-in tokenizer good enough to prove the pipeline runs end to end
// through a real adapter — actual tiktoken counting lives in the proxy.
const countTokens = (t: string) => Math.ceil(t.length / 4);

describe("optimize engine through the openai adapter", () => {
  it("optimizes chatty prose but leaves tool calls exactly as sent", async () => {
    const body: OpenAIChatRequest = {
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are helpful.   " },
        { role: "system", content: "You are helpful.   " }, // accidental dup
        { role: "user", content: "what's the weather in sf?" },
        {
          role: "assistant",
          content: null,
          tool_calls: [
            { id: "call_1", type: "function", function: { name: "get_weather", arguments: '{"city":"sf"}' } },
          ],
        },
        { role: "tool", tool_call_id: "call_1", content: "72F and sunny" },
        { role: "user", content: "thanks,   what about tomorrow?" },
      ],
    };

    const normalized = parseOpenAIRequest(body, "req_1");
    const result = await runPipeline(normalized, {
      policy: { ...DEFAULT_POLICY, aggressiveness: "balanced" },
      countTokens,
    });

    const out = serializeOpenAIRequest(result.request);

    // duplicate system message collapsed
    expect(out.messages.filter((m) => m.role === "system")).toHaveLength(1);
    // tool call round-trips untouched
    expect(out.messages.find((m) => m.role === "assistant" && m.tool_calls)).toEqual(body.messages[3]);
    expect(out.messages.find((m) => m.role === "tool")).toEqual(body.messages[4]);
  });
});
