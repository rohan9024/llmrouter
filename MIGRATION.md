# Migration guide

## From 1.x

The 2.x release keeps the OpenAI-compatible entry point:

```ts
router.chat.completions.create({ messages })
```

The main changes are the `Router` configuration and the richer routing metadata. Review `router.explain(request)` before changing a production policy, then use `router.stats()` to verify latency, fallback, and cost behavior after deployment.

## Metadata

Responses include `_routerMeta` with the selected provider/model, attempts, fallback state, latency, routing reason, and cost fields. Provider response fields remain in the normal OpenAI-compatible shape; applications should read `_routerMeta` only for router observability.

## Node.js

LLMRouter 2.x requires Node.js 22 or newer. Keep the runtime requirement aligned across local development, CI, and deployment images.

## Reliability ownership

LLMRouter owns model selection and model-level failover. If your application also uses a provider-specific retry or credential-pool package, configure one layer as the source of truth for retry policy so a single failure is not retried twice.
