import { describe, expect, it } from "vitest";
import { isVerbatimGuarded, looksLikeCode, looksLikeStructuredData } from "../src/guards.js";
import { DEFAULT_POLICY } from "../src/types.js";

describe("guards", () => {
  it("flags fenced code blocks as code", () => {
    expect(looksLikeCode("here's a snippet:\n```js\nconst x = 1;\n```")).toBe(true);
  });

  it("flags dense code-like text without fences", () => {
    const codeLike = "import fs from 'fs';\nconst x = 1;\nfunction go() {\nreturn x;\n}\n";
    expect(looksLikeCode(codeLike)).toBe(true);
  });

  it("does not flag normal prose as code", () => {
    expect(looksLikeCode("Please summarize the quarterly report for the board.")).toBe(false);
  });

  it("detects JSON structured data", () => {
    expect(looksLikeStructuredData('{"a": 1, "b": [1,2,3]}')).toBe(true);
    expect(looksLikeStructuredData("not json at all")).toBe(false);
  });

  it("guards tool_use/tool_result blocks unconditionally", () => {
    expect(isVerbatimGuarded({ type: "tool_use", raw: {} }, DEFAULT_POLICY)).toBe(true);
    expect(isVerbatimGuarded({ type: "tool_result", raw: {} }, DEFAULT_POLICY)).toBe(true);
  });

  it("guards text matching a user deny pattern", () => {
    const policy = { ...DEFAULT_POLICY, denyPatterns: [/SECRET-\d+/] };
    expect(isVerbatimGuarded({ type: "text", text: "token SECRET-123" }, policy)).toBe(true);
    expect(isVerbatimGuarded({ type: "text", text: "plain text" }, policy)).toBe(false);
  });
});
