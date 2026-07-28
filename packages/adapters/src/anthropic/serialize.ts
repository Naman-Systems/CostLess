import type { NormalizedRequest, NormMessage, ToolSchema } from "@costless/optimize";
import type { AnthropicBlock, AnthropicMessage, AnthropicRequest, AnthropicTool } from "./types.js";

function serializeBlock(c: NormMessage["content"][number]): AnthropicBlock {
  if (c.type === "text") return { type: "text", text: c.text ?? "" };
  return c.raw as AnthropicBlock;
}

function serializeMessage(m: NormMessage): AnthropicMessage {
  return {
    role: m.role as AnthropicMessage["role"],
    content: m.content.map(serializeBlock),
  };
}

function serializeTool(t: ToolSchema): AnthropicTool {
  if (t.raw) return t.raw as AnthropicTool;
  return { name: t.name, description: t.description, input_schema: t.parameters };
}

export function serializeAnthropicRequest(req: NormalizedRequest): AnthropicRequest {
  const base = (req.raw as AnthropicRequest) ?? { model: req.model, max_tokens: req.maxTokens ?? 1024, messages: [] };
  const systemMessage = req.messages.find((m) => m.role === "system");
  const rest = req.messages.filter((m) => m.role !== "system");

  return {
    ...base,
    model: req.model,
    system: systemMessage
      ? systemMessage.content.filter((c) => c.type === "text").map((c) => ({ type: "text" as const, text: c.text ?? "" }))
      : undefined,
    messages: rest.map(serializeMessage),
    tools: req.tools?.map(serializeTool),
    stream: req.stream,
    temperature: req.temperature,
    max_tokens: req.maxTokens ?? base.max_tokens,
  };
}
