import type { NormalizedRequest, NormMessage, ToolSchema } from "@costless/optimize";
import type { OpenAIChatRequest, OpenAIMessage, OpenAITool } from "./types.js";

function serializeMessage(m: NormMessage): OpenAIMessage {
  // Tool calls/results were parsed with their original message preserved —
  // hand it straight back rather than trying to rebuild it.
  if (m.raw) return m.raw as OpenAIMessage;

  const hasNonText = m.content.some((c) => c.type !== "text");
  if (hasNonText) {
    return {
      role: m.role as OpenAIMessage["role"],
      content: m.content.map((c) =>
        c.type === "text" ? { type: "text" as const, text: c.text ?? "" } : (c.raw as never)
      ),
      name: m.name,
    };
  }

  return {
    role: m.role as OpenAIMessage["role"],
    content: m.content.map((c) => c.text ?? "").join(""),
    name: m.name,
  };
}

function serializeTool(t: ToolSchema): OpenAITool {
  if (t.raw) return t.raw as OpenAITool;
  return { type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } };
}

export function serializeOpenAIRequest(req: NormalizedRequest): OpenAIChatRequest {
  const base = (req.raw as OpenAIChatRequest) ?? { model: req.model, messages: [] };
  return {
    ...base,
    model: req.model,
    messages: req.messages.map(serializeMessage),
    tools: req.tools?.map(serializeTool),
    stream: req.stream,
    temperature: req.temperature,
    max_tokens: req.maxTokens,
  };
}
