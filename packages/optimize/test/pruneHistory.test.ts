import { describe, expect, it } from "vitest";
import { pruneHistoryOptimizer } from "../src/transforms/pruneHistory.js";
import { ctx, msg, req } from "./helpers.js";

function longConversation(turns: number) {
  const messages = [msg("system", "system prompt")];
  for (let i = 0; i < turns; i++) {
    messages.push(msg("user", `question ${i}`));
    messages.push(msg("assistant", `answer ${i}`));
  }
  return messages;
}

describe("prune-history", () => {
  it("drops turns older than the configured keep-window", async () => {
    const r = req(longConversation(10));
    const c = ctx({ historyKeepTurns: 3 });
    expect(pruneHistoryOptimizer.canApply(r, c.policy)).toBe(true);
    const result = await pruneHistoryOptimizer.apply(r, c);
    expect(result.applied).toBe(true);
    // system + 3 kept turns * 2 messages = 7
    expect(result.request.messages).toHaveLength(7);
  });

  it("never drops the system message", async () => {
    const r = req(longConversation(10));
    const c = ctx({ historyKeepTurns: 1 });
    const result = await pruneHistoryOptimizer.apply(r, c);
    expect(result.request.messages.some((m) => m.role === "system")).toBe(true);
  });

  it("never drops the latest user turn", async () => {
    const r = req(longConversation(10));
    const c = ctx({ historyKeepTurns: 1 });
    const result = await pruneHistoryOptimizer.apply(r, c);
    const last = result.request.messages[result.request.messages.length - 2];
    expect(last.role).toBe("user");
    expect(last.content[0].text).toBe("question 9");
  });

  it("never drops a message with tool_use content, even if old", async () => {
    const messages = longConversation(10);
    messages.splice(2, 0, {
      role: "assistant",
      content: [{ type: "tool_use", raw: { name: "lookup" } }],
    });
    const r = req(messages);
    const c = ctx({ historyKeepTurns: 1 });
    const result = await pruneHistoryOptimizer.apply(r, c);
    const hasToolUse = result.request.messages.some((m) =>
      m.content.some((c2) => c2.type === "tool_use")
    );
    expect(hasToolUse).toBe(true);
  });

  it("does not apply on short conversations", () => {
    const r = req(longConversation(2));
    expect(pruneHistoryOptimizer.canApply(r, ctx({ historyKeepTurns: 4 }).policy)).toBe(false);
  });
});
