
# @rohan9024/llmrouter

**The in-process TypeScript router for resilient, explainable AI applications.**

Choose the best eligible model for each request, then keep production traffic moving with automatic failover, bounded retries, circuit breakers, capability and privacy filtering, cost budgets, and streaming support. No proxy, Docker service, or runtime dependency is required.

LLMRouter decides **where** a request should run. Use a dedicated resilience package when you need provider-specific credential rotation or SDK-level retry orchestration.

## Installation

```bash
npm install @rohan9024/llmrouter
```

## Setup

Initialize and verify directly in any Node.js project:

```bash
npx @rohan9024/llmrouter init --yes
npx @rohan9024/llmrouter doctor
```

## Quickstart

```typescript
import { Router } from '@rohan9024/llmrouter';

const router = new Router({
  models: [
    'openai/gpt-5-mini',
    'anthropic/claude-sonnet-5-5',
    'groq/openai/gpt-oss-120b',
  ],
  strategy: 'balanced',
  retry: {
    maxRetriesPerTarget: 1,
    maxTotalAttempts: 4,
  },
  circuitBreaker: {
    enabled: true,
    failureThreshold: 5,
    openDurationMs: 30_000,
  },
});

const response = await router.chat.completions.create({
  messages: [
    {
      role: 'system',
      content: 'You are a helpful assistant.',
    },
    {
      role: 'user',
      content: 'Explain circuit breakers concisely.',
    },
  ],
});

console.log(response.choices[0].message.content);
console.log(response._routerMeta);
```

`_routerMeta` is intentionally included in the OpenAI-compatible response so applications can inspect the selected model, fallback path, latency, and estimated or usage-derived cost. Treat it as router metadata rather than provider payload data.

## Key Features

### Local AI Gateway

Run a local OpenAI- and Anthropic-compatible gateway for coding agents and non-Node clients:

```bash
npx @rohan9024/llmrouter serve --port 4040 --redact
```

Point a client at `http://127.0.0.1:4040`. Configure targets with `LLMROUTER_MODELS`, or use the built-in OpenAI, Anthropic, and Ollama targets. The `--redact` option applies the bundled secret redactor to incoming JSON before routing. It is a safety layer, not a substitute for provider-side data controls.

### Zero Runtime Dependencies

- Native `fetch`.
- Node.js >=22, with the modern Web APIs used by the router.
- Dual ESM + CommonJS support.

### Separated Reliability Engine

- Bounded per-target retries.
- Retry-After quota cooldowns.
- Circuit breakers with half-open probing.
- Concurrency caps.
- AbortSignal propagation.

### Capability-Safe Routing

Automatically prevents sending vision, tool-calling, or JSON-schema requests to incompatible models.

### Explainable Decisions

Inspect routing decisions and operational metrics using:

- `router.explain(request)`
- `router.stats()`

When a request has a cost budget, candidates without catalog pricing are rejected fail-closed. Add explicit pricing metadata for custom models before enabling budget enforcement.

### Workload Benchmarking

Run benchmarks against your evaluation dataset to derive data-backed routing weights.

```bash
npx @rohan9024/llmrouter benchmark --dataset eval.jsonl --recommend-policy
```

## Why LLMRouter

| Need | LLMRouter | Hosted gateway |
| --- | --- | --- |
| Where routing runs | Inside your application | Through another service or proxy |
| Runtime dependencies | Zero | Service-specific |
| Provider failover | Automatic, with health and cooldown state | Depends on the gateway |
| Decision visibility | `router.explain()` and `router.stats()` | Vendor-specific |
| Data path | Your configured provider endpoints | Your app plus the gateway |

This is a deliberately focused alternative to a hosted gateway: keep the routing policy, credentials, and request path in your own application.

## Agent-friendly setup

For Cursor, Claude Code, Codex, Copilot, or Windsurf, the repository also ships an agent skill:

```bash
npx skills add rohan9024/llmrouter --skill llmrouter
```

## Documentation

- [API Reference](docs/API.md)
- [Providers & Capabilities](docs/PROVIDERS.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Migration Guide](MIGRATION.md)
- [Changelog](CHANGELOG.md)
