# CostLess

**Cut LLM token usage and API costs without breaking your prompts.**

> **Status: Experimental** — CostLess is a lightweight, fail-open TypeScript optimization engine for normalizing, deduplicating, pruning, compressing, and routing OpenAI and Anthropic requests.

---

## Why CostLess?

Most prompt-optimization hacks risk corrupting code blocks, breaking JSON schemas, or silently failing in production. CostLess takes a **safety-first, fail-open** approach:

- **Deterministic & Guarded** — Never touches code, JSON, tool calls, images, pinned messages, or custom `denyPatterns`.
- **Fail-Open by Design** — If any optimizer throws, CostLess logs the error on that step and seamlessly continues with the previous valid request. The untouched original payload is always retained in `NormalizedRequest.raw`.
- **Bring Your Own Tokenizer & Summarizer** — Zero hidden provider lock-in or heavy WASM binaries. Plug in `tiktoken`, Anthropic's tokenizer, or a simple heuristic.
- **Full Observability** — Every call returns token totals (`tokensBefore` → `tokensAfter`) and a step-by-step audit trail.

## Packages

| Package | Description | Status |
| :--- | :--- | :--- |
| **`@costless/optimize`** | Core optimization pipeline, content guards, and policy runner. | Available |
| `@costless/proxy` | HTTP proxy server *(referenced in root workspace scripts)*. | Planned |

## Architecture & Pipeline

Every request flows sequentially through `packages/optimize/src/pipeline.ts`:

```text
NormalizedRequest
       │
       ▼
[ 1. Normalize ]        Collapse whitespace & remove duplicate system messages
       │
       ▼
[ 2. Dedupe ]           Replace repeated long text blocks with back-references
       │
       ▼
[ 3. Prune History ]    Drop old conversation turns; keep recent context
       │
       ▼
[ 4. Compress Context ] Summarize oversized text blocks via a cheaper model
       │
       ▼
[ 5. Route Model ]      Redirect trivial requests to a configured cheaper model
       │
       ▼
PipelineResult { request, steps, tokensBefore, tokensAfter }
```

### Aggressiveness Presets

| Level | Optimizers Enabled | Best For |
| :--- | :--- | :--- |
| `off` | None (pass-through) | Dry runs & baseline logging |
| `conservative` | Normalize | Zero-risk whitespace cleanup |
| `balanced` | Normalize, Dedupe, Prune History | Production default for chat/RAG apps |
| `aggressive` | Balanced + Compress Context + optional Route Model | Maximum cost savings on long contexts |

### Content Protection Guards

Rules in `packages/optimize/src/guards.ts` strictly exclude the following from modification:

- Pinned messages
- Fenced code blocks and code-like text
- JSON objects and arrays
- Tool calls and tool results
- Images and unknown content types
- Any text matching your custom `denyPatterns`

---

## Getting Started

### Prerequisites

- **Node.js** `>= 18`
- **pnpm** `9` (pinned to `9.15.9` in `package.json`)
- **Corepack** enabled

### Installation

```bash
corepack pnpm install --frozen-lockfile
```

### Quick Start

```ts
import {
  DEFAULT_POLICY,
  runPipeline,
  type NormalizedRequest,
  type OptCtx,
} from "@costless/optimize";

const request: NormalizedRequest = {
  provider: "openai",
  model: "gpt-4o",
  messages: [
    {
      role: "system",
      content: [{ type: "text", text: "Answer concisely." }],
    },
    {
      role: "user",
      content: [{ type: "text", text: "Hello   there!" }],
    },
  ],
  stream: false,
  raw: {},
  meta: { requestId: "example-1" },
};

const context: OptCtx = {
  policy: {
    ...DEFAULT_POLICY,
    aggressiveness: "balanced",
  },
  // Replace with your production tokenizer (e.g., js-tiktoken)
  countTokens: (text) => Math.ceil(text.length / 4),
};

const result = await runPipeline(request, context);

console.log(`Tokens saved: ${result.tokensBefore} -> ${result.tokensAfter}`);
console.log("Optimized request:", result.request);
console.log("Execution trace:", result.steps);
```

---

## Configuration

Override any field on `DEFAULT_POLICY`:

```ts
const policy = {
  ...DEFAULT_POLICY,
  aggressiveness: "balanced",
  qualityTolerance: 0.9,
  historyKeepTurns: 4,
  compressMinTokens: 800,
  enabledOptimizers: ["normalize", "dedupe"],
  neverCompressModels: ["gpt-4o"],
  denyPatterns: [/SECRET-[A-Z0-9]+/],
  allowModelRouting: true,
  cheapModel: "gpt-4o-mini",
};
```

| Option | Purpose |
| :--- | :--- |
| `aggressiveness` | Preset level controlling which optimization stages run (`off`, `conservative`, `balanced`, `aggressive`). |
| `qualityTolerance` | Acceptable quality risk threshold *(reserved for future policy decisions)*. |
| `enabledOptimizers` | Explicit allow-list of optimizer IDs to execute. |
| `denyPatterns` | Array of `RegExp` patterns that must never be transformed. |
| `neverCompressModels` | Models explicitly excluded from context compression. |
| `historyKeepTurns` | Number of recent user/assistant turn pairs to retain during pruning. |
| `compressMinTokens` | Minimum token count required before a text block is eligible for compression. |
| `allowModelRouting` | Enables routing suitable trivial requests to `cheapModel`. |
| `cheapModel` | Target model ID for routed requests (e.g., `"gpt-4o-mini"`). |

---

## API Output (`PipelineResult`)

`runPipeline()` resolves to:

```ts
interface PipelineResult {
  request: NormalizedRequest;
  steps: PipelineStepRecord[];
  tokensBefore: number;
  tokensAfter: number;
}
```

Each record in `steps` includes:

- **Optimizer ID**
- **Applied flag** (whether the step modified the request)
- **Token counts** before and after the step
- **Optional diff description**
- **Optional error message** (if the step failed open)

---

## Development

```bash
# Run optimization unit tests
corepack pnpm --filter @costless/optimize test

# Build the optimization package
corepack pnpm --filter @costless/optimize build

# Run all workspace tests
corepack pnpm test

# Build all workspace packages
corepack pnpm build
```

The unit test suite covers normalization, dedupe, history pruning, context compression, model routing, guards, and pipeline fail-open behavior.

---

## Roadmap & Current Scope

**Implemented**
- [x] Core ordered optimization pipeline (`@costless/optimize`)
- [x] Content protection guards & custom `denyPatterns`
- [x] Policy presets & explicit optimizer allow-lists
- [x] Fail-open error isolation & step-level audit records
- [x] Token-counting integration hooks & full unit test coverage

**Not Yet Implemented**
- [ ] HTTP proxy server for OpenAI / Anthropic APIs (`@costless/proxy`)
- [ ] Built-in provider API adapters & authentication
- [ ] Built-in token counter (`countTokens` must be provided by the caller)
- [ ] Production-ready summarizer (`summarize` must be provided by the caller)
- [ ] Persistent request logging, metrics, and dashboard UI