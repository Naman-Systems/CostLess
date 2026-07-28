import type { ContentBlock, NormalizedRequest, NormMessage } from "@costless/optimize";
import type { OpenAIChatRequest, OpenAIMessage } from "./types.js";

function parseMessage(message: OpenAIMessage): NormMessage {
  // Tool calls / tool results are correctness-critical — keep the whole
  // message verbatim behind a single non-text block rather than risk a
  // transform touching part of it.
  if (message.role === "tool" || (message.role === "assistant" && message.tool_calls?.length)) {
    const type = message.role === "tool" ? "tool_result" : "tool_use";
    return {
      role: message.role,
      content: [{ type, raw: message }],
      name: message.name,
      toolCallId: message.tool_call_id,
      raw: message,
    };
  }

  const content: ContentBlock[] = [];
  if (typeof message.content === "string") {
    content.push({ type: "text", text: message.content });
  } else if (Array.isArray(message.content)) {
    for (const part of message.content) {
      if (part.type === "text") {
        content.push({ type: "text", text: part.text ?? "" });
      } else {
        content.push({ type: "image", raw: part });
      }
    }
  }

  return { role: message.role, content, name: message.name };
}

export function parseOpenAIRequest(body: OpenAIChatRequest, requestId: string): NormalizedRequest {
  return {
    provider: "openai",
    model: body.model,
    messages: body.messages.map(parseMessage),
    tools: body.tools?.map((t) => ({
      name: t.function.name,
      description: t.function.description,
      parameters: t.function.parameters,
      raw: t,
    })),
    stream: body.stream ?? false,
    temperature: body.temperature,
    maxTokens: body.max_tokens,
    raw: body,
    meta: { requestId },
  };
}
