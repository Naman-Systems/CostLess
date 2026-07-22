import type { ContentBlock, Policy } from "./types.js";

const CODE_FENCE_RE = /```[\s\S]*?```/g;

/** Spans (in string indices) of fenced code blocks, so transforms can leave them untouched. */
export function codeFenceSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const m of text.matchAll(CODE_FENCE_RE)) {
    spans.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  return spans;
}

export function looksLikeCode(text: string): boolean {
  if (CODE_FENCE_RE.test(text)) return true;
  const codeSignals = /(function\s|const\s|import\s|class\s|def\s|=>|;\n|{\n)/;
  const lines = text.split("\n");
  const codeLines = lines.filter((l) => codeSignals.test(l)).length;
  return lines.length > 3 && codeLines / lines.length > 0.4;
}

export function looksLikeStructuredData(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      JSON.parse(trimmed);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function matchesDenyPattern(text: string, policy: Policy): boolean {
  return (policy.denyPatterns ?? []).some((re) => re.test(text));
}

/**
 * True if this block must be left byte-for-byte as-is by every transform:
 * tool calls/results, images, or anything already flagged non-text, plus
 * code/structured-data/deny-pattern text.
 */
export function isVerbatimGuarded(block: ContentBlock, policy: Policy): boolean {
  if (block.type !== "text") return true;
  const text = block.text ?? "";
  if (looksLikeCode(text)) return true;
  if (looksLikeStructuredData(text)) return true;
  if (matchesDenyPattern(text, policy)) return true;
  return false;
}
