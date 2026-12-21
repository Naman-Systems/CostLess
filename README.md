# CostLess

**A safety-first, fail-open TypeScript engine for cutting LLM token usage and API costs.**

![Status](https://img.shields.io/badge/status-experimental-orange)
![Node](https://img.shields.io/badge/node-%3E%3D18-339933)
![pnpm](https://img.shields.io/badge/pnpm-9.15.9-F69220)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6)

CostLess takes an OpenAI or Anthropic style request, runs it through a pipeline of guarded optimizers, and returns a leaner request with a step-by-step record of what changed.

[Quick start](#quick-start) · [How it works](#how-it-works) · [Configuration](#configuration) · [Roadmap](#roadmap)

> [!WARNING]
> CostLess is experimental. It is a library, not a proxy: it does not call provider APIs for you. History pruning, compression and model routing can change model output, so test them on your own workload.

## Highlights

- **Guarded.** Code, JSON, tool calls, images, pinned messages and your own `denyPatterns` are protected from modification.
- **Fail-open.** If an optimizer throws, the error is recorded and the pipeline continues with the last valid request. The original payload stays in `NormalizedRequest.raw`.
- **Bring your own tokenizer and summarizer.** No provider lock-in and no bundled WASM binaries.
- **Observable.** Every run reports `tokensBefore`, `tokensAfter` and an audit trail for each step.

## How it works

```mermaid
flowchart TD
    A[NormalizedRequest] --> B[1. Normalize]
    B --> C[2. Dedupe]
    C --> D[3. Prune history]
    D --> E[4. Compress context]
    E --> F[5. Route model]
    F --> G[PipelineResult]
```

| Stage | What it does |
| :--- | :--- |
| Normalize | Collapses whitespace and removes duplicate system messages |
| Dedupe | Replaces repeated long text blocks with back-references |
| Prune history | Drops old conversation turns and keeps recent context |
| Compress context | Summarizes oversized text blocks using your summarizer |
| Route model | Sends trivial requests to a configured cheaper model |

### Aggressiveness presets

| Level | Optimizers | Best for |
| :--- | :--- | :--- |
| `off` | None (pass-through) | Dry runs and baseline logging |
| `conservative` | Normalize | Low-risk cleanup |
| `balanced` | Normalize, Dedupe, Prune history | Chat and RAG apps |
| `aggressive` | Balanced, Compress context, optional Route model | Long contexts where savings matter most |

### Content protection

The rules in `packages/optimize/src/guards.ts` exclude these from modification:

- Pinned messages
- Fenced code blocks and code-like text
- JSON objects and arrays
- Tool calls and tool results
- Images and unknown content types
- Text matching your `denyPatterns`

## Quick start

**Prerequisites:** Node.js 18 or later, and Corepack enabled (it provides pnpm 9.15.9).

From a clone of this repository:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm build
```

Then run the pipeline:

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
    { role: "system", content: [{ type: "text", text: "Answer concisely." }] },
    { role: "user", content: [{ type: "text", text: "Hello   there!" }] },
  ],
  stream: false,
  raw: {},
  meta: { requestId: "example-1" },
};

const context: OptCtx = {
  policy: { ...DEFAULT_POLICY, aggressiveness: "balanced" },
  // Rough estimate. Use a real tokenizer (e.g. js-tiktoken) in production.
  countTokens: (text) => Math.ceil(text.length / 4),
};

const result = await runPipeline(request, context);

console.log(`Tokens: ${result.tokensBefore} -> ${result.tokensAfter}`);
console.log("Optimized request:", result.request);
console.log("Steps:", result.steps);
```

## Configuration

Override any field on `DEFAULT_POLICY`:

```ts
const policy = {
  ...DEFAULT_POLICY,
  aggressiveness: "aggressive",
  historyKeepTurns: 4,
  compressMinTokens: 800,
  denyPatterns: [/SECRET-[A-Z0-9]+/],
  allowModelRouting: true,
  cheapModel: "gpt-4o-mini",
};
```

| Option | Purpose |
| :--- | :--- |
| `aggressiveness` | Preset that controls which stages run: `off`, `conservative`, `balanced` or `aggressive` |
| `enabledOptimizers` | Explicit allow-list of optimizer IDs, such as `["normalize", "dedupe"]` |
| `denyPatterns` | Regular expressions for text that must never be transformed |
| `historyKeepTurns` | Number of recent user/assistant turn pairs kept during pruning |
| `compressMinTokens` | Minimum size of a text block before it can be compressed |
| `neverCompressModels` | Models excluded from context compression |
| `allowModelRouting` | Enables routing of trivial requests to `cheapModel` |
| `cheapModel` | Model ID used for routed requests |
| `qualityTolerance` | Reserved for future policy decisions |

> [!NOTE]
> Context compression needs a `summarize` function supplied by you.

## Result

`runPipeline()` resolves to:

```ts
interface PipelineResult {
  request: NormalizedRequest;
  steps: PipelineStepRecord[];
  tokensBefore: number;
  tokensAfter: number;
}
```

Each step record holds the optimizer ID, whether it changed the request, token counts before and after, and an optional diff description or error message.

## Packages

| Package | Description | Status |
| :--- | :--- | :--- |
| `@costless/optimize` | Optimization pipeline, content guards and policy runner | Available |
| `@costless/proxy` | HTTP proxy server | Planned |

## Development

```bash
corepack pnpm test                                # all workspace tests
corepack pnpm build                               # all workspace packages
corepack pnpm --filter @costless/optimize test    # optimizer tests only
corepack pnpm --filter @costless/optimize build   # optimizer build only
```

Unit tests cover normalization, dedupe, history pruning, context compression, model routing, guards and fail-open behaviour.

## Roadmap

- [x] Ordered optimization pipeline
- [x] Content guards and custom `denyPatterns`
- [x] Policy presets and optimizer allow-lists
- [x] Fail-open error isolation and step-level audit records
- [x] Token-counting hook and unit tests
- [ ] HTTP proxy server for OpenAI and Anthropic APIs
- [ ] Provider API adapters and authentication
- [ ] Built-in token counter
- [ ] Production-ready summarizer
- [ ] Persistent request logging, metrics and dashboard