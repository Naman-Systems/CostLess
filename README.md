# CostLess

A prompt optimization proxy for LLM APIs. Point your OpenAI or Anthropic client at CostLess instead of the provider, and it quietly trims token cost out of every request before forwarding it upstream — same output quality, smaller bill, zero code changes.

## Why

Agents and IDE assistants send bloated prompts: repeated system instructions, full files pasted where a snippet would do, entire conversation histories replayed on every turn. You pay per token for all of it. CostLess sits in the request path, rewrites what it safely can, and forwards the rest untouched.

Two rules govern everything it does:

- **Fail-open.** If anything in the optimization step goes wrong, the original request goes out unchanged. CostLess is never the reason a call fails.
- **Schema fidelity.** What you get back — streamed or not, tool calls included — is byte-identical to what the provider would have sent you directly.

## How it works

```
your client → CostLess → optimize (guarded, pre-flight) → provider → stream back unchanged
```

1. The incoming request is parsed into a provider-agnostic internal model.
2. A policy resolves how aggressive to be (`off` → `conservative` → `balanced` → `aggressive`).
3. A guarded pipeline runs: normalize whitespace/boilerplate, dedupe repeated context, prune stale history, compress oversized pasted blobs, optionally route trivial requests to a cheaper model.
4. The optimized request goes to the real provider; the response streams straight back, verbatim.
5. Token savings are recorded asynchronously — never on the response's critical path.

Tool/function schemas, fenced code, and structured JSON are never touched by any step. Every optimizer declares its own guard and is checked before it's allowed to run.

## Stack

| Layer | Choice |
|---|---|
| Proxy | Node.js + Fastify + TypeScript |
| Optimization engine | Pure TypeScript (`packages/optimize`) |
| Tokenization | tiktoken / provider tokenizers |
| Dashboard | React + Vite + Tailwind |
| Database | PostgreSQL + pgvector (Neon) via Drizzle |
| Cache | Upstash Redis (exact) + pgvector (semantic) |
| Summarizer | cheap model via OpenRouter |

## Repo layout

```
apps/
  proxy      Fastify proxy — endpoints, streaming, fail-open wrapper
  web        React dashboard
packages/
  optimize   pure-TS optimization engine (the core)
  adapters   provider adapters (OpenAI / Anthropic / OpenRouter)
  db         Drizzle schema + migrations
  eval       quality + token-reduction eval harness
```

## Getting started

```bash
pnpm install
pnpm test          # runs every package's test suite
pnpm dev:proxy      # starts the proxy locally
```

Point your client's base URL at the running proxy instead of the provider's API — everything else stays the same.

## Status

Early and under active development. The optimization engine and proxy core are functional and tested; dashboard, caching, and the eval harness are being built out.
