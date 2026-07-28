import type { ContentBlock, NormalizedRequest, NormMessage } from "@costless/optimize";
import type { AnthropicBlock, AnthropicMessage, AnthropicRequest } from "./types.js";

function parseBlock(block: AnthropicBlock): ContentBlock {
  if (block.type === "text") return { type: "text", text: (block.text as string) ?? "" };
  if (block.type === "tool_use") return { type: "tool_use", raw: block };
  if (block.type === "tool_result") return { type: "tool_result", raw: block };
  if (block.type === "image") return { type: "image", raw: block };
  return { type: "other", raw: block };
}

function parseMessage(message: AnthropicMessage): NormMessage {
  const content: ContentBlock[] =
    typeof message.content === "string"
      ? [{ type: "text", text: message.content }]
      : message.content.map(parseBlock);
  return { role: message.role, content };
}

function parseSystem(system: AnthropicRequest["system"]): NormMessage | undefined {
  if (!system) return undefined;
  if (typeof system === "string") {
    return { role: "system", content: [{ type: "text", text: system }] };
  }
  return { role: "system", content: system.map((b) => ({ type: "text", text: b.text })) };
}

export function parseAnthropicRequest(body: AnthropicRequest, requestId: string): NormalizedRequest {
  const systemMessage = parseSystem(body.system);
  const messages = [...(systemMessage ? [systemMessage] : []), ...body.messages.map(parseMessage)];

  return {
    provider: "anthropic",
    model: body.model,
    messages,
    tools: body.tools?.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.input_schema,
      raw: t,
    })),
    stream: body.stream ?? false,
    temperature: body.temperature,
    maxTokens: body.max_tokens,
    raw: body,
    meta: { requestId },
  };
}
